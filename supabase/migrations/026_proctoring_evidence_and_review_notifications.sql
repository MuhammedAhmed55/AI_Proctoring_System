-- Module 07 (Evidence & Review) — evidence storage, and telling the student
--
-- RUN 025 FIRST, ON ITS OWN. This file uses the notification labels it adds.
--
-- Two additions, both filling real gaps:
--
--   1. A confirmed violation had no picture. A teacher was asked to judge
--      "phone detected, 87% confidence" with nothing to look at. Frames are
--      analysed in memory and discarded, so the only way to give them one is
--      to keep a single frame at the moment a violation is confirmed.
--
--   2. A teacher's decision reached the student nowhere. The decision was
--      recorded (migration 024) and then sat in the teacher's own console.
--
-- Images live in Supabase Storage, not in a table. A base64 column would put
-- hundreds of kilobytes into every row a report query touches, and Postgres
-- is not a blob store.

-- ---------------------------------------------------------------------
-- 1. The bucket
-- ---------------------------------------------------------------------
-- Private. A public bucket would make every URL a permanent, unauthenticated
-- link to a photograph of a named student sitting an exam.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'proctoring-evidence',
  'proctoring-evidence',
  false,
  5242880,                      -- 5 MB; a capture is typically 30-120 KB
  array['image/jpeg', 'image/png']
)
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- ---------------------------------------------------------------------
-- 2. The metadata table
-- ---------------------------------------------------------------------

create table if not exists public.proctoring_evidence (
  id uuid primary key default gen_random_uuid(),

  -- Every image is traceable to all four. attempt_id and event_id are the
  -- structural links; student_id and test_id are denormalised so a policy can
  -- authorise a read without walking three joins on every row, and so the
  -- record still says who and what it was about if an attempt is ever removed
  -- from a report query's scope.
  event_id uuid not null references public.proctoring_events (id) on delete cascade,
  attempt_id uuid not null references public.test_attempts (id) on delete cascade,
  student_id uuid not null references public.profiles (id) on delete cascade,
  test_id uuid not null references public.tests (id) on delete cascade,

  -- Object key inside the bucket: <attempt_id>/<KIND>/<uuid>.jpg. The storage
  -- policies below parse the first segment, which is why the attempt id leads.
  storage_path text not null,

  captured_at timestamptz not null default now(),
  width int,
  height int,
  byte_size int,
  confidence real,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),

  -- One row per object. Makes the writer safe to retry: a re-run of the same
  -- batch cannot double-count an image.
  constraint proctoring_evidence_path_unique unique (storage_path),
  constraint proctoring_evidence_path_not_blank check (length(trim(storage_path)) > 0),
  constraint proctoring_evidence_confidence_range
    check (confidence is null or (confidence >= 0 and confidence <= 1))
);

comment on table public.proctoring_evidence is
  'One frame kept at the moment a violation was confirmed. Never one per '
  'video frame: see EVIDENCE_* in the backend configuration.';

create index if not exists proctoring_evidence_event_idx
  on public.proctoring_evidence (event_id);
create index if not exists proctoring_evidence_attempt_idx
  on public.proctoring_evidence (attempt_id, captured_at);

alter table public.proctoring_evidence enable row level security;

grant select on public.proctoring_evidence to authenticated;
-- Written only by the backend's service role, through the RPC below.
revoke insert, update, delete on public.proctoring_evidence from anon, authenticated;

-- Readable by the owning teacher and admins. NOT by the student, deliberately
-- and for the same reason migration 022 hides the risk score from them: a
-- candidate who can see exactly which frames were flagged can learn precisely
-- how far they may turn before the system notices. The decision and the
-- teacher's comment do reach them — see section 4.
drop policy if exists proctoring_evidence_select_staff on public.proctoring_evidence;
create policy proctoring_evidence_select_staff on public.proctoring_evidence
  for select to authenticated
  using (public.is_test_owner(test_id) or public.is_admin());

-- ---------------------------------------------------------------------
-- 3. Storage policies
-- ---------------------------------------------------------------------
-- These govern the OBJECTS. Without them a teacher could read a row naming an
-- image and then be refused the image itself, which is the worst of both.
--
-- The first path segment is the attempt id, so authorisation is: does this
-- caller own the test that this attempt belongs to?

/**
 * Whether the caller may see evidence for the attempt a storage key names.
 *
 * SECURITY DEFINER so a storage policy can consult the exam tables without
 * re-entering their own policies - the same reason is_test_owner() exists.
 * Takes text because storage keys are text; a malformed key returns false
 * rather than raising, since a policy that throws would break every read.
 */
create or replace function public.can_read_evidence_for_attempt(p_attempt text)
returns boolean
language plpgsql
security definer
set search_path = public
stable
as $$
declare
  v_attempt uuid;
begin
  begin
    v_attempt := p_attempt::uuid;
  exception when others then
    return false;
  end;

  return exists (
    select 1
    from public.test_attempts a
    join public.tests t on t.id = a.test_id
    where a.id = v_attempt
      and (t.teacher_id = auth.uid() or public.is_admin())
  );
end;
$$;

grant execute on function public.can_read_evidence_for_attempt(text) to authenticated;

drop policy if exists proctoring_evidence_read on storage.objects;
create policy proctoring_evidence_read on storage.objects
  for select to authenticated
  using (
    bucket_id = 'proctoring-evidence'
    and public.can_read_evidence_for_attempt((storage.foldername(name))[1])
  );

-- No insert, update or delete policy is created for authenticated on purpose.
-- Writes come only from the backend's service role, which bypasses RLS, so a
-- signed-in user cannot plant or remove an image that a decision might rest on.

-- ---------------------------------------------------------------------
-- 4. Recording evidence
-- ---------------------------------------------------------------------

/**
 * Attach uploaded images to an event.
 *
 * The attempt, student and test are re-derived from the EVENT rather than
 * trusted from the caller, so a row cannot be filed against an attempt it does
 * not belong to even if the backend asked for that. Returns the number of rows
 * written.
 *
 * `p_items` is an array of {storage_path, captured_at, width, height,
 * byte_size, confidence, metadata}.
 */
create or replace function public.proctoring_record_evidence(
  p_attempt_id uuid,
  p_event_id uuid,
  p_items jsonb
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_event public.proctoring_events;
  v_attempt public.test_attempts;
  v_written integer := 0;
begin
  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    return 0;
  end if;

  select * into v_event from public.proctoring_events where id = p_event_id;
  if not found then
    raise exception 'Proctoring event not found' using errcode = 'P0002';
  end if;
  if v_event.attempt_id <> p_attempt_id then
    -- The caller disagrees with the database about which attempt this event
    -- belongs to. Refuse rather than pick one: an image filed against the
    -- wrong student is worse than no image.
    raise exception 'Event does not belong to that attempt' using errcode = '42501';
  end if;

  select * into v_attempt from public.test_attempts where id = p_attempt_id;

  insert into public.proctoring_evidence (
    event_id, attempt_id, student_id, test_id,
    storage_path, captured_at, width, height, byte_size, confidence, metadata
  )
  select
    p_event_id,
    p_attempt_id,
    v_attempt.student_id,
    v_attempt.test_id,
    item ->> 'storage_path',
    coalesce((item ->> 'captured_at')::timestamptz, now()),
    nullif(item ->> 'width', '')::int,
    nullif(item ->> 'height', '')::int,
    nullif(item ->> 'byte_size', '')::int,
    nullif(item ->> 'confidence', '')::real,
    coalesce(item -> 'metadata', '{}'::jsonb)
  from jsonb_array_elements(p_items) as item
  where coalesce(item ->> 'storage_path', '') <> ''
  on conflict (storage_path) do nothing;

  get diagnostics v_written = row_count;
  return v_written;
end;
$$;

revoke all on function public.proctoring_record_evidence(uuid, uuid, jsonb)
  from public, anon, authenticated;

/**
 * One attempt's evidence, grouped by event, for the teacher's review screen.
 *
 * An RPC so the timeline arrives in one read already joined to its events,
 * instead of the UI issuing a query per event.
 */
create or replace function public.teacher_attempt_evidence(p_attempt_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
stable
as $$
declare
  v_attempt public.test_attempts;
begin
  select * into v_attempt from public.test_attempts where id = p_attempt_id;
  if not found or not (public.is_test_owner(v_attempt.test_id) or public.is_admin()) then
    raise exception 'Attempt not found' using errcode = '42501';
  end if;

  return coalesce((
    select jsonb_agg(row order by row ->> 'occurred_at')
    from (
      select jsonb_build_object(
        'event_id', e.id,
        'kind', e.kind,
        'occurred_at', e.occurred_at,
        'ended_at', e.ended_at,
        'duration_seconds', e.duration_seconds,
        'confidence', e.confidence,
        'severity', e.severity,
        'metadata', e.metadata,
        'evidence', coalesce((
          select jsonb_agg(jsonb_build_object(
            'id', ev.id,
            'storage_path', ev.storage_path,
            'captured_at', ev.captured_at,
            'width', ev.width,
            'height', ev.height,
            'confidence', ev.confidence
          ) order by ev.captured_at)
          from public.proctoring_evidence ev where ev.event_id = e.id
        ), '[]'::jsonb)
      ) as row
      from public.proctoring_events e
      where e.attempt_id = p_attempt_id
    ) as rows
  ), '[]'::jsonb);
end;
$$;

grant execute on function public.teacher_attempt_evidence(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 5. Telling the student
-- ---------------------------------------------------------------------
-- Re-creates teacher_record_decision() from migration 024, adding the
-- notification. Everything else about it is unchanged: it still re-derives the
-- teacher from auth.uid(), still refuses an attempt on another teacher's test,
-- still refuses one that has not been submitted, and still audits.
--
-- The notification is written in the SAME transaction as the decision, so a
-- decision can never exist that the student was not told about.

create or replace function public.teacher_record_decision(
  p_attempt_id uuid,
  p_decision public.attempt_decision,
  p_comments text default null
)
returns public.attempt_reviews
language plpgsql
security definer
set search_path = public
as $$
declare
  v_teacher uuid := public.assert_teacher();
  v_attempt public.test_attempts;
  v_review public.attempt_reviews;
  v_student text;
  v_title text;
  v_kind public.notification_kind;
  v_headline text;
  v_body text;
begin
  select * into v_attempt from public.test_attempts where id = p_attempt_id;
  if not found or not public.is_test_owner(v_attempt.test_id) then
    -- Same answer either way, so probing ids reveals nothing.
    raise exception 'Attempt not found' using errcode = '42501';
  end if;

  -- Judging an attempt still in progress would be judging an unfinished paper.
  if v_attempt.status not in ('SUBMITTED', 'AUTO_SUBMITTED') then
    raise exception 'This attempt has not been submitted yet' using errcode = '55000';
  end if;

  insert into public.attempt_reviews (attempt_id, decision, comments, reviewed_by)
  values (p_attempt_id, p_decision, nullif(trim(coalesce(p_comments, '')), ''), v_teacher)
  on conflict (attempt_id) do update
    set decision = excluded.decision,
        comments = excluded.comments,
        reviewed_by = excluded.reviewed_by,
        decided_at = now()
  returning * into v_review;

  select coalesce(p.full_name, p.email) into v_student
  from public.profiles p where p.id = v_attempt.student_id;

  select t.title into v_title from public.tests t where t.id = v_attempt.test_id;

  perform public.write_audit_log(
    'UPDATED', 'attempt_reviews', p_attempt_id,
    format('Marked %s as %s', coalesce(v_student, 'a student'), p_decision),
    -- Comments are the teacher's own words about a student; the summary above
    -- is enough for an audit trail without copying them into a second table.
    jsonb_build_object('decision', p_decision, 'has_comments', v_review.comments is not null)
  );

  -- --- the student's notification ---------------------------------
  if p_decision = 'ACCEPTED' then
    v_kind := 'TEST_ACCEPTED';
    v_headline := format('Result accepted: %s', coalesce(v_title, 'your test'));
    v_body := 'Your attempt has been reviewed and accepted.';
  elsif p_decision = 'REJECTED' then
    v_kind := 'TEST_REJECTED';
    v_headline := format('Result rejected: %s', coalesce(v_title, 'your test'));
    v_body := 'Your attempt has been reviewed and was not accepted.';
  else
    -- A flag is an open question, not a finding. The student is told their
    -- attempt is under review; they are NOT told which detections prompted it,
    -- because that is exactly the information that would let someone learn the
    -- detector's limits.
    v_kind := 'PROCTORING_REVIEW_COMPLETED';
    v_headline := format('Under review: %s', coalesce(v_title, 'your test'));
    v_body := 'Your attempt has been flagged for further review by your teacher.';
  end if;

  if v_review.comments is not null then
    v_body := v_body || chr(10) || chr(10) || 'Teacher comment: ' || v_review.comments;
  end if;

  -- The unique index is (recipient, kind, entity). A teacher who changes their
  -- mind produces a different kind and therefore a new notification, which is
  -- right - the student needs to know it changed. Re-saving the same decision
  -- updates the existing one in place rather than stacking duplicates.
  insert into public.notifications
    (recipient_id, kind, title, body, link, entity_type, entity_id)
  values (
    v_attempt.student_id,
    v_kind,
    v_headline,
    v_body,
    '/student/results',
    'attempt_reviews',
    p_attempt_id
  )
  on conflict (recipient_id, kind, entity_id) where entity_id is not null
  do update set title = excluded.title,
                body = excluded.body,
                created_at = now(),
                -- Re-raise it: a changed decision is new information.
                read_at = null;

  return v_review;
end;
$$;

grant execute on function public.teacher_record_decision(
  uuid, public.attempt_decision, text
) to authenticated;

-- ---------------------------------------------------------------------
-- Verification
-- ---------------------------------------------------------------------

select 'proctoring_evidence table' as object,
       (select count(*) from information_schema.tables
        where table_schema = 'public' and table_name = 'proctoring_evidence')::text as present
union all
select 'evidence bucket',
       (select count(*) from storage.buckets where id = 'proctoring-evidence')::text
union all
select 'bucket is private',
       (select (not public)::text from storage.buckets where id = 'proctoring-evidence')
union all
select 'storage read policy',
       (select count(*) from pg_policies
        where schemaname = 'storage' and policyname = 'proctoring_evidence_read')::text
union all
select 'proctoring_record_evidence',
       (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public' and p.proname = 'proctoring_record_evidence')::text
union all
select 'teacher_attempt_evidence',
       (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public' and p.proname = 'teacher_attempt_evidence')::text;
