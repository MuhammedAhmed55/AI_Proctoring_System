-- Module 04 (Student) — Answer-key lockdown, notifications, proctoring events
--
-- ============================================================
-- SECURITY FIX: the answer key was readable by students
-- ============================================================
-- Migration 016 let anyone who could read a test also read its
-- test_question_options rows, is_correct included, and justified it with:
--
--   "options never expose is_correct to students through the API layer —
--    the student-facing query selects explicit columns."
--
-- That is frontend reasoning applied to a database policy. RLS governs the
-- table, not our queries, and NEXT_PUBLIC_SUPABASE_ANON_KEY ships to the
-- browser — so an eligible student could open devtools and run
--
--   supabase.from('test_question_options').select('*')
--
-- to read the correct answer for every published test they were eligible for,
-- before sitting it.
--
-- The fix: questions, options and proctoring thresholds become readable only
-- by the test's owner and admins. Students receive the paper exclusively
-- through student_get_paper() (migration 019), which is SECURITY DEFINER and
-- never selects is_correct. Marking happens server-side, so the client has no
-- reason to hold the key at all.

drop policy if exists test_questions_select on public.test_questions;
create policy test_questions_select on public.test_questions
  for select to authenticated
  using (public.is_test_owner(test_id) or public.is_admin());

drop policy if exists test_question_options_select on public.test_question_options;
create policy test_question_options_select on public.test_question_options
  for select to authenticated
  using (exists (
    select 1 from public.test_questions q
    where q.id = question_id
      and (public.is_test_owner(q.test_id) or public.is_admin())
  ));

-- Thresholds are invigilation policy; a student knowing "flagged after 3 tab
-- switches" is an invitation to use two. The runtime receives only the
-- on/off flags it needs, via student_exam_config().
drop policy if exists test_proctoring_select on public.test_proctoring_settings;
create policy test_proctoring_select on public.test_proctoring_settings
  for select to authenticated
  using (public.is_test_owner(test_id) or public.is_admin());

-- ---------------------------------------------------------------------
-- Proctoring events
-- ---------------------------------------------------------------------
-- The running tallies already live on test_attempts (migration 015). This is
-- the event log behind those counters, not a second violation system: the
-- counters stay authoritative for thresholds and are incremented from the
-- same function that writes a row here.

do $$
begin
  if not exists (select 1 from pg_type where typname = 'proctoring_event_kind') then
    create type public.proctoring_event_kind as enum (
      'TAB_SWITCH',
      'FULLSCREEN_EXIT',
      'CAMERA_DISABLED',
      'PHONE_DETECTED',
      'BOOK_DETECTED',
      'MULTIPLE_FACE_DETECTED'
    );
  end if;
end $$;

create table if not exists public.proctoring_events (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null references public.test_attempts (id) on delete cascade,
  kind public.proctoring_event_kind not null,
  -- Server clock, not the browser's: a client that lies about the time should
  -- not be able to place an event outside the attempt window.
  occurred_at timestamptz not null default now(),
  metadata jsonb not null default '{}'::jsonb
);

comment on table public.proctoring_events is
  'Append-only log behind the counters on test_attempts. Written only by '
  'student_record_proctoring_event(); no client role holds INSERT.';

create index if not exists proctoring_events_attempt_idx
  on public.proctoring_events (attempt_id, occurred_at desc);

alter table public.proctoring_events enable row level security;

grant select on public.proctoring_events to authenticated;
-- Written exclusively by the SECURITY DEFINER recorder, so that the matching
-- counter on test_attempts can never drift from the log.
revoke insert, update, delete on public.proctoring_events from authenticated;

drop policy if exists proctoring_events_select on public.proctoring_events;
create policy proctoring_events_select on public.proctoring_events
  for select to authenticated
  using (exists (
    select 1 from public.test_attempts a
    where a.id = attempt_id
      and (a.student_id = auth.uid() or public.is_test_owner(a.test_id) or public.is_admin())
  ));

-- ---------------------------------------------------------------------
-- Notifications
-- ---------------------------------------------------------------------
-- No notification infrastructure existed, so this is the first of it rather
-- than a duplicate. Deliberately generic (recipient + kind + body + link) so
-- other modules can reuse it instead of adding their own.

do $$
begin
  if not exists (select 1 from pg_type where typname = 'notification_kind') then
    create type public.notification_kind as enum (
      'TEST_PUBLISHED',
      'TEST_STARTING_SOON',
      'TEST_SUBMITTED',
      'RESULT_PUBLISHED',
      'SYSTEM'
    );
  end if;
end $$;

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  kind public.notification_kind not null,
  title text not null,
  body text,
  /** Where clicking it should go, e.g. /student/tests/<id>. */
  link text,
  /** Optional subject of the notification, for de-duplication. */
  entity_type text,
  entity_id uuid,
  read_at timestamptz,
  created_at timestamptz not null default now(),

  constraint notifications_title_not_blank check (length(trim(title)) > 0)
);

create index if not exists notifications_recipient_idx
  on public.notifications (recipient_id, created_at desc);

-- One notification per recipient per event. Makes the publish trigger safe to
-- re-run (unpublish then publish again does not double-notify).
create unique index if not exists notifications_unique_per_entity
  on public.notifications (recipient_id, kind, entity_id)
  where entity_id is not null;

alter table public.notifications enable row level security;

grant select on public.notifications to authenticated;
-- A recipient may only ever mark their own as read; the column grant means an
-- UPDATE touching anything else is rejected by Postgres before RLS is reached,
-- the same technique migration 006 uses on profiles.
revoke insert, update, delete on public.notifications from authenticated;
grant update (read_at) on public.notifications to authenticated;

drop policy if exists notifications_select_own on public.notifications;
create policy notifications_select_own on public.notifications
  for select to authenticated
  using (recipient_id = auth.uid());

drop policy if exists notifications_update_own on public.notifications;
create policy notifications_update_own on public.notifications
  for update to authenticated
  using (recipient_id = auth.uid())
  with check (recipient_id = auth.uid());

-- ---------------------------------------------------------------------
-- Notify eligible students when a test is published
-- ---------------------------------------------------------------------
-- Reuses the same section+subject enrolment rule as eligibility, so the people
-- notified are exactly the people who can sit the test.

create or replace function public.notify_students_of_published_test()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_subject text;
begin
  -- Only on the draft -> scheduled transition.
  if new.status <> 'SCHEDULED' or old.status = 'SCHEDULED' then
    return null;
  end if;

  select s.code into v_subject from public.subjects s where s.id = new.subject_id;

  insert into public.notifications (recipient_id, kind, title, body, link, entity_type, entity_id)
  select
    p.id,
    'TEST_PUBLISHED',
    format('New test: %s', new.title),
    format('%s · starts %s',
           coalesce(v_subject, 'Your subject'),
           to_char(new.scheduled_at, 'DD Mon YYYY at HH24:MI')),
    '/student/tests/' || new.id,
    'tests',
    new.id
  from public.section_enrollments se
  join public.subject_enrollments sue
    on sue.subject_id = new.subject_id and sue.student_id = se.student_id
  join public.profiles p on p.id = se.student_id
  where se.section_id = new.section_id
    and p.role = 'STUDENT'
    and p.status = 'APPROVED'
  on conflict do nothing;

  return null;
end;
$$;

drop trigger if exists tests_notify_on_publish on public.tests;
create trigger tests_notify_on_publish
  after update of status on public.tests
  for each row execute function public.notify_students_of_published_test();

-- ---------------------------------------------------------------------
-- Attempts: tighten what a student may change
-- ---------------------------------------------------------------------
-- Migration 016 granted a blanket UPDATE on test_attempts to the row's owner,
-- which would let a student set their own score. Scoring, status and the
-- proctoring counters are all written by SECURITY DEFINER functions in
-- migration 019, so no client needs UPDATE on this table at all.

revoke update on public.test_attempts from authenticated;
drop policy if exists test_attempts_update_own on public.test_attempts;

-- Answers are likewise written only through student_save_answer(), which can
-- check the attempt is still open and inside its window.
revoke insert, update on public.test_answers from authenticated;
drop policy if exists test_answers_write_own on public.test_answers;

-- Creating the attempt also moves to a function, so start time is the server's.
revoke insert on public.test_attempts from authenticated;
drop policy if exists test_attempts_insert_own on public.test_attempts;
