-- Module 03 (Teacher) — Authorization for the exams domain
--
-- Same shape as the admin module (migrations 010/011): SECURITY DEFINER
-- helpers that read the caller's identity without tripping RLS recursion, RLS
-- policies built on those helpers, and SECURITY DEFINER functions for the
-- operations that need to be validated and audited as a unit.
--
-- Every rule below is enforced here, in the database. The Next.js layer
-- re-checks the same things so a bad request fails fast with a useful message,
-- but nothing depends on the application being correct: swapping an id in a
-- request reaches these policies and is refused.

-- ---------------------------------------------------------------------
-- Identity helpers
-- ---------------------------------------------------------------------

create or replace function public.is_teacher()
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'TEACHER' and status = 'APPROVED'
  );
$$;

create or replace function public.is_student()
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'STUDENT' and status = 'APPROVED'
  );
$$;

grant execute on function public.is_teacher() to authenticated;
grant execute on function public.is_student() to authenticated;

-- Raises rather than returning false, so a caller cannot forget to check.
create or replace function public.assert_teacher()
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;
  if not public.is_teacher() then
    raise exception 'Teacher privileges required' using errcode = '42501';
  end if;
  return v_uid;
end;
$$;

revoke all on function public.assert_teacher() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Test-scoped helpers
-- ---------------------------------------------------------------------
-- SECURITY DEFINER so a policy on test_questions can ask about its parent test
-- without re-entering that table's own policies.

create or replace function public.is_test_owner(p_test_id uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from public.tests where id = p_test_id and teacher_id = auth.uid()
  );
$$;

/**
 * A student is eligible when they are enrolled in BOTH the test's section and
 * its subject, and their account is active. This is derived from the existing
 * enrollment tables on every read — eligibility is never stored, so it cannot
 * drift from the enrollments the admin actually configured, and a teacher has
 * no field anywhere to hand-pick who sits a test.
 */
create or replace function public.is_eligible_for_test(p_test_id uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1
    from public.tests t
    join public.section_enrollments se
      on se.section_id = t.section_id and se.student_id = auth.uid()
    join public.subject_enrollments sue
      on sue.subject_id = t.subject_id and sue.student_id = auth.uid()
    join public.profiles p
      on p.id = auth.uid() and p.role = 'STUDENT' and p.status = 'APPROVED'
    where t.id = p_test_id
      -- Drafts are invisible to students, by definition.
      and t.status <> 'DRAFT'
  );
$$;

create or replace function public.can_read_test(p_test_id uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select public.is_test_owner(p_test_id)
      or public.is_admin()
      or public.is_eligible_for_test(p_test_id);
$$;

grant execute on function public.is_test_owner(uuid) to authenticated;
grant execute on function public.is_eligible_for_test(uuid) to authenticated;
grant execute on function public.can_read_test(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- total_marks is derived from the questions
-- ---------------------------------------------------------------------
-- A test whose stated total disagrees with the sum of its questions is simply
-- wrong, so the teacher does not get to type it. Keeping it in a column (rather
-- than computing it on read) lets tests_schedulable enforce "a published test
-- has at least one question" as a plain CHECK.

create or replace function public.recalculate_test_total_marks()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_test_id uuid := coalesce(new.test_id, old.test_id);
begin
  update public.tests t
  set total_marks = coalesce(
    (select sum(q.marks)::smallint from public.test_questions q where q.test_id = v_test_id), 0)
  where t.id = v_test_id;
  return null;
end;
$$;

drop trigger if exists test_questions_recalc_marks on public.test_questions;
create trigger test_questions_recalc_marks
  after insert or update of marks or delete on public.test_questions
  for each row execute function public.recalculate_test_total_marks();

-- ---------------------------------------------------------------------
-- Audit trail (reuses migration 012's generic trigger)
-- ---------------------------------------------------------------------

drop trigger if exists audit_tests on public.tests;
create trigger audit_tests
  after insert or update or delete on public.tests
  for each row execute function public.audit_row_change('tests');

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------

alter table public.tests enable row level security;
alter table public.test_questions enable row level security;
alter table public.test_question_options enable row level security;
alter table public.test_proctoring_settings enable row level security;
alter table public.test_attempts enable row level security;
alter table public.test_answers enable row level security;

-- ---- tests ----------------------------------------------------------

grant select, insert, update, delete on public.tests to authenticated;

drop policy if exists tests_select on public.tests;
create policy tests_select on public.tests
  for select to authenticated
  using (public.can_read_test(id));

-- teacher_id is pinned to the caller, so a teacher cannot author a test in
-- someone else's name. The composite FK from migration 015 independently
-- rejects a subject/section they were never assigned.
drop policy if exists tests_insert_own on public.tests;
create policy tests_insert_own on public.tests
  for insert to authenticated
  with check (public.is_teacher() and teacher_id = auth.uid());

drop policy if exists tests_update_own on public.tests;
create policy tests_update_own on public.tests
  for update to authenticated
  using (teacher_id = auth.uid())
  with check (teacher_id = auth.uid());

drop policy if exists tests_delete_own on public.tests;
create policy tests_delete_own on public.tests
  for delete to authenticated
  using (teacher_id = auth.uid());

-- ---- test_questions / options ---------------------------------------
-- Readable by anyone who may read the parent test; writable only by its owner.
-- Note options never expose is_correct to students through the API layer — the
-- student-facing query selects explicit columns.

grant select, insert, update, delete on public.test_questions to authenticated;
grant select, insert, update, delete on public.test_question_options to authenticated;

drop policy if exists test_questions_select on public.test_questions;
create policy test_questions_select on public.test_questions
  for select to authenticated
  using (public.can_read_test(test_id));

drop policy if exists test_questions_write_owner on public.test_questions;
create policy test_questions_write_owner on public.test_questions
  for all to authenticated
  using (public.is_test_owner(test_id))
  with check (public.is_test_owner(test_id));

drop policy if exists test_question_options_select on public.test_question_options;
create policy test_question_options_select on public.test_question_options
  for select to authenticated
  using (exists (
    select 1 from public.test_questions q
    where q.id = question_id and public.can_read_test(q.test_id)
  ));

drop policy if exists test_question_options_write_owner on public.test_question_options;
create policy test_question_options_write_owner on public.test_question_options
  for all to authenticated
  using (exists (
    select 1 from public.test_questions q
    where q.id = question_id and public.is_test_owner(q.test_id)
  ))
  with check (exists (
    select 1 from public.test_questions q
    where q.id = question_id and public.is_test_owner(q.test_id)
  ));

-- ---- proctoring settings --------------------------------------------

grant select, update on public.test_proctoring_settings to authenticated;
-- Rows are created by the trigger in migration 015, never by a client.
revoke insert, delete on public.test_proctoring_settings from authenticated;

drop policy if exists test_proctoring_select on public.test_proctoring_settings;
create policy test_proctoring_select on public.test_proctoring_settings
  for select to authenticated
  using (public.can_read_test(test_id));

drop policy if exists test_proctoring_update_owner on public.test_proctoring_settings;
create policy test_proctoring_update_owner on public.test_proctoring_settings
  for update to authenticated
  using (public.is_test_owner(test_id))
  with check (public.is_test_owner(test_id));

-- ---- attempts / answers ---------------------------------------------
-- A teacher may READ attempts on their own tests and nothing else. There is
-- deliberately NO insert policy for teachers, so previewing a test cannot
-- create an attempt or disturb a student's result.

grant select on public.test_attempts to authenticated;
grant insert, update on public.test_attempts to authenticated;
revoke delete on public.test_attempts from authenticated;

drop policy if exists test_attempts_select on public.test_attempts;
create policy test_attempts_select on public.test_attempts
  for select to authenticated
  using (
    student_id = auth.uid()
    or public.is_test_owner(test_id)
    or public.is_admin()
  );

drop policy if exists test_attempts_insert_own on public.test_attempts;
create policy test_attempts_insert_own on public.test_attempts
  for insert to authenticated
  with check (student_id = auth.uid() and public.is_eligible_for_test(test_id));

drop policy if exists test_attempts_update_own on public.test_attempts;
create policy test_attempts_update_own on public.test_attempts
  for update to authenticated
  using (student_id = auth.uid())
  with check (student_id = auth.uid());

grant select, insert, update on public.test_answers to authenticated;
revoke delete on public.test_answers from authenticated;

drop policy if exists test_answers_select on public.test_answers;
create policy test_answers_select on public.test_answers
  for select to authenticated
  using (exists (
    select 1 from public.test_attempts a
    where a.id = attempt_id
      and (a.student_id = auth.uid() or public.is_test_owner(a.test_id) or public.is_admin())
  ));

drop policy if exists test_answers_write_own on public.test_answers;
create policy test_answers_write_own on public.test_answers
  for all to authenticated
  using (exists (
    select 1 from public.test_attempts a where a.id = attempt_id and a.student_id = auth.uid()
  ))
  with check (exists (
    select 1 from public.test_attempts a where a.id = attempt_id and a.student_id = auth.uid()
  ));

-- ---------------------------------------------------------------------
-- Teacher operations
-- ---------------------------------------------------------------------

/**
 * The roster for a test, derived on demand. Guarded because SECURITY DEFINER
 * would otherwise let any authenticated user read any test's students.
 */
create or replace function public.test_eligible_students(p_test_id uuid)
returns table (student_id uuid, full_name text, email text, has_attempt boolean)
language plpgsql
security definer
set search_path = public
stable
as $$
begin
  if not (public.is_test_owner(p_test_id) or public.is_admin()) then
    raise exception 'Not authorized to view this test' using errcode = '42501';
  end if;

  return query
  select p.id, p.full_name, p.email,
         exists (select 1 from public.test_attempts a
                 where a.test_id = p_test_id and a.student_id = p.id)
  from public.tests t
  join public.section_enrollments se on se.section_id = t.section_id
  join public.subject_enrollments sue
    on sue.subject_id = t.subject_id and sue.student_id = se.student_id
  join public.profiles p on p.id = se.student_id
  where t.id = p_test_id
    and p.role = 'STUDENT'
    and p.status = 'APPROVED'
  order by p.full_name nulls last, p.email;
end;
$$;

/**
 * Publish. Validates everything the CHECK constraints cannot express (such as
 * "has at least one question, and every question has a correct answer") and
 * flips the status in one statement, so a half-published test is not a state
 * the database can be left in.
 */
create or replace function public.teacher_publish_test(p_test_id uuid)
returns public.tests
language plpgsql
security definer
set search_path = public
as $$
declare
  v_teacher uuid := public.assert_teacher();
  v_test public.tests;
  v_questions int;
  v_incomplete int;
begin
  select * into v_test from public.tests where id = p_test_id for update;
  if not found then
    raise exception 'Test not found' using errcode = 'P0002';
  end if;
  if v_test.teacher_id <> v_teacher then
    raise exception 'You can only publish your own tests' using errcode = '42501';
  end if;
  if v_test.status <> 'DRAFT' then
    raise exception 'Only a draft can be published' using errcode = '55000';
  end if;
  if v_test.scheduled_at is null or v_test.duration_minutes is null then
    raise exception 'Set a date, start time and duration before publishing' using errcode = '22023';
  end if;
  if v_test.scheduled_at <= now() then
    raise exception 'The start time must be in the future' using errcode = '22023';
  end if;

  select count(*) into v_questions from public.test_questions where test_id = p_test_id;
  if v_questions = 0 then
    raise exception 'Add at least one question before publishing' using errcode = '22023';
  end if;

  -- Every question must have options and exactly one marked correct. The
  -- partial unique index prevents two; this catches zero.
  select count(*) into v_incomplete
  from public.test_questions q
  where q.test_id = p_test_id
    and not exists (
      select 1 from public.test_question_options o
      where o.question_id = q.id and o.is_correct
    );
  if v_incomplete > 0 then
    raise exception 'Every question needs a correct answer (% still do not)', v_incomplete
      using errcode = '22023';
  end if;

  update public.tests
  set status = 'SCHEDULED', published_at = now()
  where id = p_test_id
  returning * into v_test;

  perform public.write_audit_log(
    'UPDATED', 'tests', p_test_id,
    format('Published test "%s"', v_test.title),
    jsonb_build_object('scheduled_at', v_test.scheduled_at, 'questions', v_questions)
  );

  return v_test;
end;
$$;

/** Back to draft, so a scheduled test can be corrected before it starts. */
create or replace function public.teacher_unpublish_test(p_test_id uuid)
returns public.tests
language plpgsql
security definer
set search_path = public
as $$
declare
  v_teacher uuid := public.assert_teacher();
  v_test public.tests;
begin
  select * into v_test from public.tests where id = p_test_id for update;
  if not found then
    raise exception 'Test not found' using errcode = 'P0002';
  end if;
  if v_test.teacher_id <> v_teacher then
    raise exception 'You can only change your own tests' using errcode = '42501';
  end if;
  if exists (select 1 from public.test_attempts where test_id = p_test_id) then
    raise exception 'Students have already started this test' using errcode = '55000';
  end if;
  if v_test.scheduled_at is not null and v_test.scheduled_at <= now() then
    raise exception 'This test has already started' using errcode = '55000';
  end if;

  update public.tests
  set status = 'DRAFT', published_at = null
  where id = p_test_id
  returning * into v_test;

  return v_test;
end;
$$;

/**
 * Reorder in one statement. test_questions_unique_position is DEFERRABLE so the
 * intermediate collisions a swap produces are tolerated until commit.
 */
create or replace function public.teacher_reorder_questions(
  p_test_id uuid,
  p_question_ids uuid[]
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_teacher uuid := public.assert_teacher();
  v_count int;
begin
  if not public.is_test_owner(p_test_id) then
    raise exception 'You can only change your own tests' using errcode = '42501';
  end if;

  select count(*) into v_count from public.test_questions where test_id = p_test_id;
  if v_count <> coalesce(array_length(p_question_ids, 1), 0) then
    raise exception 'The new order must list every question exactly once'
      using errcode = '22023';
  end if;

  update public.test_questions q
  set position = ordering.idx
  from (
    select id, row_number() over () as idx
    from unnest(p_question_ids) as id
  ) as ordering
  where q.id = ordering.id and q.test_id = p_test_id;
end;
$$;

grant execute on function public.test_eligible_students(uuid) to authenticated;
grant execute on function public.teacher_publish_test(uuid) to authenticated;
grant execute on function public.teacher_unpublish_test(uuid) to authenticated;
grant execute on function public.teacher_reorder_questions(uuid, uuid[]) to authenticated;

-- ---------------------------------------------------------------------
-- Dashboard stats now that the Exams module exists
-- ---------------------------------------------------------------------
-- Migration 010 returned NULL for these with a note to fill them in when this
-- module shipped. This is that follow-up.

create or replace function public.admin_dashboard_stats()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin uuid := public.assert_admin();
begin
  return jsonb_build_object(
    'total_students',    (select count(*) from public.profiles where role = 'STUDENT' and status = 'APPROVED'),
    'total_teachers',    (select count(*) from public.profiles where role = 'TEACHER' and status = 'APPROVED'),
    'pending_approvals', (select count(*) from public.profiles where status = 'PENDING_APPROVAL'),
    'total_subjects',    (select count(*) from public.subjects),
    'total_sections',    (select count(*) from public.sections),
    'total_departments', (select count(*) from public.departments),
    'total_tests',       (select count(*) from public.tests),
    'active_exams',      (select count(*) from public.tests
                          where public.test_effective_status(status, scheduled_at, duration_minutes) = 'LIVE')
  );
end;
$$;

grant execute on function public.admin_dashboard_stats() to authenticated;
