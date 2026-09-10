-- Module 06 (Review) — Teacher decisions, per-exam analytics, lifecycle audit
--
-- Three gaps, all additive. Nothing here replaces existing behaviour:
--
--   1. A teacher's decision on an attempt had nowhere to live. The proctoring
--      system produces observations and a risk score; the ACADEMIC judgement is
--      the teacher's and was not being recorded at all.
--   2. Per-exam analytics existed only across every test a teacher owns
--      (/teacher/analytics). Opening one exam and seeing its own cohort needed
--      a query.
--   3. The audit log covered academic CRUD but not the exam lifecycle — nobody
--      could see who started, submitted, or judged an attempt.
--
-- No new audit_action values: CREATED and UPDATED with a specific entity_type
-- say everything needed, and adding enum labels would force another
-- run-this-alone migration for no gain.

-- ---------------------------------------------------------------------
-- 1. Teacher decisions
-- ---------------------------------------------------------------------

do $$
begin
  if not exists (select 1 from pg_type where typname = 'attempt_decision') then
    create type public.attempt_decision as enum ('ACCEPTED', 'REJECTED', 'FLAGGED');
  end if;
end $$;

create table if not exists public.attempt_reviews (
  -- One standing decision per attempt; changing it replaces the row and the
  -- audit log carries the history.
  attempt_id uuid primary key references public.test_attempts (id) on delete cascade,
  decision public.attempt_decision not null,
  comments text,
  reviewed_by uuid not null references public.profiles (id) on delete restrict,
  decided_at timestamptz not null default now(),

  constraint attempt_reviews_comments_length check (comments is null or length(comments) <= 4000)
);

comment on table public.attempt_reviews is
  'The teacher''s academic judgement on an attempt. Deliberately separate from '
  'the proctoring risk score: the system observes, a person decides.';

create index if not exists attempt_reviews_reviewer_idx
  on public.attempt_reviews (reviewed_by, decided_at desc);

alter table public.attempt_reviews enable row level security;

grant select on public.attempt_reviews to authenticated;
-- Written only through the RPC below, which checks ownership and audits.
revoke insert, update, delete on public.attempt_reviews from anon, authenticated;

-- Readable by the test's owner and admins. Not the student: a pending review
-- is staff deliberation, and exposing "FLAGGED" before a decision is final
-- would be unfair to them.
drop policy if exists attempt_reviews_select_staff on public.attempt_reviews;
create policy attempt_reviews_select_staff on public.attempt_reviews
  for select to authenticated
  using (exists (
    select 1 from public.test_attempts a
    where a.id = attempt_id
      and (public.is_test_owner(a.test_id) or public.is_admin())
  ));

/**
 * Record or change a decision.
 *
 * Ownership is re-derived from auth.uid() here, so a teacher cannot judge an
 * attempt on someone else's test by passing its id.
 */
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

  perform public.write_audit_log(
    'UPDATED', 'attempt_reviews', p_attempt_id,
    format('Marked %s as %s', coalesce(v_student, 'a student'), p_decision),
    -- Comments are the teacher's own words about a student; the summary above
    -- is enough for an audit trail without copying them into a second table.
    jsonb_build_object('decision', p_decision, 'has_comments', v_review.comments is not null)
  );

  return v_review;
end;
$$;

grant execute on function public.teacher_record_decision(
  uuid, public.attempt_decision, text
) to authenticated;

-- ---------------------------------------------------------------------
-- 2. Per-exam analytics
-- ---------------------------------------------------------------------

/**
 * The cohort for one test: who is eligible, who sat it, how they did, and how
 * much proctoring attention it attracted.
 *
 * "Not started" is derived from ELIGIBILITY, not from a roster snapshot — the
 * same section+subject enrolment rule the rest of the system uses — so the
 * totals cannot drift from who can actually sit the test.
 */
create or replace function public.teacher_exam_analytics(p_test_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
stable
as $$
declare
  v_teacher uuid := public.assert_teacher();
  v_test public.tests;
  v_eligible int;
  v_result jsonb;
begin
  select * into v_test from public.tests where id = p_test_id;
  if not found or not public.is_test_owner(p_test_id) then
    raise exception 'Test not found' using errcode = '42501';
  end if;

  select count(*)::int into v_eligible
  from public.section_enrollments se
  join public.subject_enrollments sue
    on sue.subject_id = v_test.subject_id and sue.student_id = se.student_id
  join public.profiles p on p.id = se.student_id
  where se.section_id = v_test.section_id
    and p.role = 'STUDENT' and p.status = 'APPROVED';

  select jsonb_build_object(
    'test', jsonb_build_object(
      'id', v_test.id,
      'title', v_test.title,
      'total_marks', v_test.total_marks,
      'scheduled_at', v_test.scheduled_at,
      'duration_minutes', v_test.duration_minutes
    ),
    'eligible', v_eligible,
    'completed', count(*) filter (where a.status in ('SUBMITTED', 'AUTO_SUBMITTED')),
    'in_progress', count(*) filter (where a.status = 'IN_PROGRESS'),
    -- Eligible students with no attempt row at all.
    'not_started', greatest(0, v_eligible - count(a.id)::int),
    'flagged', count(*) filter (where a.flagged),
    'reviewed', count(r.attempt_id),
    'average_score', round(avg(
      case when a.total_marks > 0 and a.score is not null
           then a.score::numeric * 100 / a.total_marks end
    )),
    'average_risk', round(avg(a.risk_score) filter (where a.risk_score is not null)),
    -- Null, not zero, when nothing has been marked — zero would read as "every
    -- student scored 0%".
    'highest_score', max(
      case when a.total_marks > 0 and a.score is not null
           then round(a.score::numeric * 100 / a.total_marks) end
    ),
    'lowest_score', min(
      case when a.total_marks > 0 and a.score is not null
           then round(a.score::numeric * 100 / a.total_marks) end
    ),
    'decisions', jsonb_build_object(
      'accepted', count(*) filter (where r.decision = 'ACCEPTED'),
      'rejected', count(*) filter (where r.decision = 'REJECTED'),
      'flagged', count(*) filter (where r.decision = 'FLAGGED')
    ),
    'violation_totals', jsonb_build_object(
      'tab_violations', coalesce(sum(a.tab_violations), 0),
      'phone_detections', coalesce(sum(a.phone_detections), 0),
      'book_detections', coalesce(sum(a.book_detections), 0),
      'multiple_face_detections', coalesce(sum(a.multiple_face_detections), 0),
      'looking_away_events', coalesce(sum(a.looking_away_events), 0),
      'face_absent_events', coalesce(sum(a.face_absent_events), 0)
    )
  ) into v_result
  from public.test_attempts a
  left join public.attempt_reviews r on r.attempt_id = a.id
  where a.test_id = p_test_id;

  return v_result;
end;
$$;

grant execute on function public.teacher_exam_analytics(uuid) to authenticated;

/**
 * One attempt's decision, with the reviewer's name resolved.
 *
 * An RPC rather than a table read plus a second lookup: the reviewer may be an
 * admin or another teacher, and no policy lets a teacher read those profiles.
 * Widening profiles far enough to name them would expose every staff record to
 * every teacher, which is a far worse trade than one function that returns a
 * single name.
 *
 * Returns NULL when no decision has been recorded, and refuses an attempt on
 * someone else's test.
 */
create or replace function public.teacher_attempt_review(p_attempt_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
stable
as $$
declare
  v_attempt public.test_attempts;
  v_review public.attempt_reviews;
  v_name text;
begin
  select * into v_attempt from public.test_attempts where id = p_attempt_id;
  if not found or not (public.is_test_owner(v_attempt.test_id) or public.is_admin()) then
    raise exception 'Attempt not found' using errcode = '42501';
  end if;

  select * into v_review from public.attempt_reviews where attempt_id = p_attempt_id;
  if not found then
    return null;
  end if;

  select coalesce(p.full_name, p.email) into v_name
  from public.profiles p where p.id = v_review.reviewed_by;

  return jsonb_build_object(
    'attempt_id', v_review.attempt_id,
    'decision', v_review.decision,
    'comments', v_review.comments,
    'decided_at', v_review.decided_at,
    'reviewed_by', v_review.reviewed_by,
    'reviewer_name', v_name
  );
end;
$$;

grant execute on function public.teacher_attempt_review(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 2b. Teachers can see the names of the students they teach
-- ---------------------------------------------------------------------
-- BUG, found while building the results review.
--
--   profiles has exactly two SELECT policies: your own row (006) and admins
--   (011). A teacher matches neither for a student, so the embedded
--   `student:profiles(...)` in the results query returned NULL and every row
--   in the results table showed an em dash where the candidate's name belongs.
--   The roster views were unaffected because they go through SECURITY DEFINER
--   RPCs, which is why this was not obvious.
--
--   A teacher plainly needs to know who sat their exam, so the fix is a
--   policy — narrowly scoped to students they actually teach, by the same
--   section+subject rule that decides eligibility. It does NOT expose other
--   teachers, admins, or students in classes they do not teach.

/**
 * Does the caller teach this student?
 *
 * SECURITY DEFINER so the policy below can consult the enrollment tables
 * without re-entering their own policies — the same reason is_test_owner()
 * exists.
 */
create or replace function public.teaches_student(p_student_id uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1
    from public.teacher_assignments ta
    join public.section_enrollments se
      on se.section_id = ta.section_id and se.student_id = p_student_id
    join public.subject_enrollments sue
      on sue.subject_id = ta.subject_id and sue.student_id = p_student_id
    where ta.teacher_id = auth.uid()
  );
$$;

grant execute on function public.teaches_student(uuid) to authenticated;

drop policy if exists profiles_select_taught_students on public.profiles;
create policy profiles_select_taught_students on public.profiles
  for select to authenticated
  using (
    role = 'STUDENT'
    and public.is_teacher()
    and public.teaches_student(id)
  );

-- ---------------------------------------------------------------------
-- 3. Exam lifecycle in the audit log
-- ---------------------------------------------------------------------
-- The log already covered academic CRUD and test edits. These add the two
-- moments that matter for an exam record: a student starting, and finishing.
-- Both run inside functions that execute as the student, so auth.uid() is
-- correct and the entry names the right actor.

create or replace function public.student_start_attempt(p_test_id uuid)
returns public.test_attempts
language plpgsql
security definer
set search_path = public
as $$
declare
  v_student uuid := public.assert_student();
  v_test public.tests;
  v_attempt public.test_attempts;
  v_ends timestamptz;
begin
  select * into v_test from public.tests where id = p_test_id;
  if not found then
    raise exception 'Test not found' using errcode = 'P0002';
  end if;
  if not public.is_eligible_for_test(p_test_id) then
    raise exception 'You are not eligible for this test' using errcode = '42501';
  end if;

  -- Resume rather than refuse: a refresh mid-exam must not lock the student
  -- out of their own attempt.
  select * into v_attempt
  from public.test_attempts
  where test_id = p_test_id and student_id = v_student;

  if found then
    if v_attempt.status in ('SUBMITTED', 'AUTO_SUBMITTED') then
      raise exception 'You have already submitted this test' using errcode = '55000';
    end if;
    return v_attempt;
  end if;

  if v_test.status = 'DRAFT' then
    raise exception 'This test is not available' using errcode = '55000';
  end if;
  if v_test.scheduled_at is null or v_test.duration_minutes is null then
    raise exception 'This test has not been scheduled' using errcode = '55000';
  end if;

  -- Server time decides the window, so changing the device clock achieves
  -- nothing.
  if now() < v_test.scheduled_at then
    raise exception 'This test has not started yet' using errcode = '55000';
  end if;
  v_ends := v_test.scheduled_at + make_interval(mins => v_test.duration_minutes);
  if now() >= v_ends then
    raise exception 'This test has already closed' using errcode = '55000';
  end if;

  insert into public.test_attempts (test_id, student_id, started_at, status, total_marks)
  values (p_test_id, v_student, now(), 'IN_PROGRESS', v_test.total_marks)
  returning * into v_attempt;

  perform public.write_audit_log(
    'CREATED', 'test_attempts', v_attempt.id,
    format('Started "%s"', v_test.title),
    jsonb_build_object('test_id', p_test_id)
  );

  return v_attempt;
end;
$$;

create or replace function public.grade_attempt(
  p_attempt_id uuid,
  p_status public.attempt_status
)
returns public.test_attempts
language plpgsql
security definer
set search_path = public
as $$
declare
  v_attempt public.test_attempts;
  v_score int;
  v_total int;
  v_title text;
begin
  -- Mark each answer against the key. Unanswered questions have no row and so
  -- score nothing, which is the intended behaviour.
  update public.test_answers a
  set is_correct = o.is_correct,
      marks_awarded = case when o.is_correct then q.marks else 0 end
  from public.test_question_options o
  join public.test_questions q on q.id = o.question_id
  where a.attempt_id = p_attempt_id
    and a.selected_option_id = o.id;

  -- An answer whose option was deleted scores zero rather than staying stale.
  update public.test_answers
  set is_correct = false, marks_awarded = 0
  where attempt_id = p_attempt_id and selected_option_id is null;

  select coalesce(sum(marks_awarded), 0) into v_score
  from public.test_answers where attempt_id = p_attempt_id;

  select t.total_marks, t.title into v_total, v_title
  from public.test_attempts a join public.tests t on t.id = a.test_id
  where a.id = p_attempt_id;

  update public.test_attempts
  set status = p_status,
      submitted_at = coalesce(submitted_at, now()),
      score = v_score,
      total_marks = v_total,
      -- The exam is over, so no further frames should be accepted.
      proctoring_active = false
  where id = p_attempt_id
  returning * into v_attempt;

  insert into public.notifications (recipient_id, kind, title, body, link, entity_type, entity_id)
  values (
    v_attempt.student_id,
    'RESULT_PUBLISHED',
    format('Result available: %s', v_title),
    format('You scored %s of %s.', v_score, v_total),
    '/student/results',
    'test_attempts',
    v_attempt.id
  )
  on conflict do nothing;

  perform public.write_audit_log(
    'UPDATED', 'test_attempts', p_attempt_id,
    format('%s "%s" (%s/%s)',
      case when p_status = 'AUTO_SUBMITTED' then 'Auto-submitted' else 'Submitted' end,
      v_title, v_score, v_total),
    jsonb_build_object('status', p_status, 'score', v_score, 'total_marks', v_total)
  );

  return v_attempt;
end;
$$;

revoke all on function public.grade_attempt(uuid, public.attempt_status)
  from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Verification
-- ---------------------------------------------------------------------
select 'attempt_reviews' as object,
       (select count(*) from information_schema.tables
        where table_schema = 'public' and table_name = 'attempt_reviews')::text as present
union all
select 'teacher_record_decision',
       (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public' and p.proname = 'teacher_record_decision')::text
union all
select 'teacher_attempt_review',
       (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public' and p.proname = 'teacher_attempt_review')::text
union all
select 'profiles_select_taught_students',
       (select count(*) from pg_policies
        where schemaname = 'public' and policyname = 'profiles_select_taught_students')::text
union all
select 'teacher_exam_analytics',
       (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public' and p.proname = 'teacher_exam_analytics')::text;
