-- Module 02/03 (Admin + Teacher) — Teaching slots, and safe teacher handover
--
-- RUN THIS AFTER 033.
--
-- THE RULE
--
--     One subject + one section = one teaching SLOT, owned by one teacher.
--
-- Two teachers cannot hold the same slot at the same time, but the person
-- holding it must be replaceable.
--
-- WHY THAT WAS IMPOSSIBLE BEFORE
--
-- Migration 015 tied a test to the teacher:
--
--     tests (teacher_id, subject_id, section_id)
--       -> teacher_assignments (teacher_id, subject_id, section_id)
--
-- Correct at the time — it made "a teacher cannot write a test for a subject
-- they were not assigned" structurally impossible rather than merely checked.
-- But it also made the teacher part of the test's identity. Changing
-- teacher_assignments.teacher_id would orphan every test referencing the old
-- value, so Postgres refused it, and a teacher who left could never be
-- replaced on a subject they had already set work for.
--
-- THE FIX
--
-- A test belongs to the SLOT, not to the person filling it:
--
--     tests (subject_id, section_id)
--       -> teacher_assignments (subject_id, section_id)
--
-- The original guarantee is intact — a test still cannot exist for a
-- subject/section with no assignment — and teacher_id is now free to change.
--
-- tests.teacher_id is KEPT, as the author. It is who wrote the paper, which is
-- a fact about the past and should not be rewritten when staffing changes. It
-- still references profiles, so it cannot point at nobody.
--
-- WHAT THIS MEANS FOR ACCESS
--
-- is_test_owner() is widened to "the author, OR whoever currently holds the
-- slot". Without that, handing a subject to a new teacher would leave them
-- unable to open, mark or report on any of its existing tests — a handover in
-- name only. The previous teacher keeps access to papers they wrote; removing
-- that is a separate decision about staff offboarding, not part of this one.
--
-- NOTHING IS DELETED. Every assignment, test, enrolment and curriculum row
-- survives. Two assignments currently sit outside their section's curriculum
-- (that curriculum was never configured) and are deliberately left alone —
-- the admin grid surfaces them as mismatches rather than this migration
-- guessing what to do with them.

-- ---------------------------------------------------------------------
-- 1. One teacher per slot
-- ---------------------------------------------------------------------
-- ADDED alongside the original unique, not in place of it. The original is
-- what the old composite FK references, and dropping a constraint another
-- object depends on is exactly the kind of blind change to avoid. This one is
-- strictly stronger, so while it holds the original can never be the binding
-- rule anyway.

alter table public.teacher_assignments
  drop constraint if exists teacher_assignments_one_per_slot;
alter table public.teacher_assignments
  add constraint teacher_assignments_one_per_slot unique (subject_id, section_id);

comment on constraint teacher_assignments_one_per_slot on public.teacher_assignments is
  'A subject taught to a section has exactly one teacher. Replace them by '
  'updating teacher_id — tests reference the slot, not the person.';

-- ---------------------------------------------------------------------
-- 2. Tests follow the slot, not the teacher
-- ---------------------------------------------------------------------

alter table public.tests
  drop constraint if exists tests_requires_assignment;

alter table public.tests
  add constraint tests_requires_assignment
    foreign key (subject_id, section_id)
    references public.teacher_assignments (subject_id, section_id)
    on delete restrict
    on update cascade
    deferrable initially immediate;

comment on constraint tests_requires_assignment on public.tests is
  'A test can only exist for a subject/section an admin has staffed. Keyed on '
  'the slot rather than the teacher, so the teacher can be replaced while the '
  'test stands. ON DELETE RESTRICT still refuses to dissolve a slot that has '
  'tests.';

-- ---------------------------------------------------------------------
-- 3. Access follows the slot too
-- ---------------------------------------------------------------------

create or replace function public.is_test_owner(p_test_id uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1
    from public.tests t
    where t.id = p_test_id
      and (
        -- The author. Unchanged from migration 016.
        t.teacher_id = auth.uid()
        -- Or whoever currently holds the slot. This is what makes a handover
        -- real: the incoming teacher can open, mark and report on the work
        -- their predecessor set for the class they have taken over.
        or exists (
          select 1 from public.teacher_assignments ta
          where ta.subject_id = t.subject_id
            and ta.section_id = t.section_id
            and ta.teacher_id = auth.uid()
        )
      )
  );
$$;

grant execute on function public.is_test_owner(uuid) to authenticated;

-- publish/unpublish compared tests.teacher_id directly, which would lock an
-- incoming teacher out of a draft their predecessor left behind. Routed
-- through is_test_owner() so every path agrees on who may act on a test.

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
  if not public.is_test_owner(p_test_id) then
    raise exception 'You can only publish tests for a class you teach' using errcode = '42501';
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
  if not public.is_test_owner(p_test_id) then
    raise exception 'You can only change tests for a class you teach' using errcode = '42501';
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

grant execute on function public.teacher_publish_test(uuid) to authenticated;
grant execute on function public.teacher_unpublish_test(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 4. Staffing a slot
-- ---------------------------------------------------------------------

/**
 * Put a teacher in a slot, replace the one there, or vacate it.
 *
 * p_teacher_id null vacates. That is refused while the slot has tests, by the
 * foreign key above — a class with work set cannot be left with nobody
 * responsible for it. Replacing the teacher is always allowed.
 *
 * Idempotent: assigning the teacher already in the slot reports 'UNCHANGED'
 * and writes nothing, so a double-clicked dropdown cannot churn the audit log.
 */
create or replace function public.admin_assign_teacher(
  p_subject_id uuid,
  p_section_id uuid,
  p_teacher_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin uuid := public.assert_admin();
  v_current uuid;
  v_action text;
  v_subject text;
  v_section text;
  v_from text;
  v_to text;
begin
  select code into v_subject from public.subjects where id = p_subject_id;
  if v_subject is null then
    raise exception 'Subject not found' using errcode = 'P0002';
  end if;

  select format('%s sem %s · %s', pr.code, sem.number, sec.name) into v_section
  from public.sections sec
  join public.semesters sem on sem.id = sec.semester_id
  join public.programs pr on pr.id = sem.program_id
  where sec.id = p_section_id;
  if v_section is null then
    raise exception 'Section not found' using errcode = 'P0002';
  end if;

  -- Lock the slot so two admins cannot race each other into it.
  select ta.teacher_id into v_current
  from public.teacher_assignments ta
  where ta.subject_id = p_subject_id and ta.section_id = p_section_id
  for update;

  if p_teacher_id is not null then
    -- The role trigger on teacher_assignments enforces this too; checking here
    -- gives the admin a sentence instead of a constraint name.
    if not exists (
      select 1 from public.profiles
      where id = p_teacher_id and role = 'TEACHER' and status = 'APPROVED'
    ) then
      raise exception 'Only an approved teacher can be assigned' using errcode = '22023';
    end if;
  end if;

  if v_current is not distinct from p_teacher_id then
    v_action := 'UNCHANGED';
  elsif p_teacher_id is null then
    delete from public.teacher_assignments
    where subject_id = p_subject_id and section_id = p_section_id;
    v_action := 'VACATED';
  elsif v_current is null then
    insert into public.teacher_assignments (teacher_id, subject_id, section_id, assigned_by)
    values (p_teacher_id, p_subject_id, p_section_id, v_admin);
    v_action := 'ASSIGNED';
  else
    -- The handover. Possible only because tests key on the slot, not on this
    -- column (see the constraint at the top of this migration).
    update public.teacher_assignments
    set teacher_id = p_teacher_id, assigned_by = v_admin
    where subject_id = p_subject_id and section_id = p_section_id;
    v_action := 'REPLACED';
  end if;

  if v_action <> 'UNCHANGED' then
    select coalesce(full_name, email) into v_from from public.profiles where id = v_current;
    select coalesce(full_name, email) into v_to from public.profiles where id = p_teacher_id;

    perform public.write_audit_log(
      (case when v_action = 'VACATED' then 'UNASSIGNED' else 'ASSIGNED' end)::public.audit_action,
      'teacher_assignments', null::uuid,
      case v_action
        when 'ASSIGNED' then format('Assigned %s to %s (%s)', v_to, v_subject, v_section)
        when 'REPLACED' then format('Changed %s (%s) from %s to %s', v_subject, v_section, v_from, v_to)
        else format('Removed %s from %s (%s)', v_from, v_subject, v_section)
      end,
      jsonb_build_object('subject_id', p_subject_id, 'section_id', p_section_id,
                         'from', v_current, 'to', p_teacher_id, 'action', v_action)
    );
  end if;

  return jsonb_build_object(
    'action', v_action,
    'teacher_id', p_teacher_id,
    'previous_teacher_id', v_current
  );
end;
$$;

revoke all on function public.admin_assign_teacher(uuid, uuid, uuid) from public, anon;
grant execute on function public.admin_assign_teacher(uuid, uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 5. What the grid shows
-- ---------------------------------------------------------------------

/**
 * Every subject a section is meant to study, with whoever teaches it.
 *
 * Driven by the CURRICULUM, not by the assignment table, so a subject nobody
 * teaches yet still appears — the point of the screen is to find those.
 *
 * A row that exists as an assignment but not in the curriculum is included and
 * flagged `in_curriculum = false`. Those are real: two exist today, created
 * before their semester had a curriculum, and two carry tests. Hiding them
 * would leave an assignment nothing in the UI could reach.
 */
create or replace function public.admin_section_teaching(p_section_id uuid)
returns table (
  subject_id uuid,
  subject_code text,
  subject_title text,
  credit_hours smallint,
  teacher_id uuid,
  teacher_name text,
  in_curriculum boolean,
  test_count integer
)
language plpgsql
security definer
set search_path = public
stable
as $$
declare
  v_admin uuid := public.assert_admin();
  v_program uuid;
  v_semester smallint;
begin
  select sem.program_id, sem.number into v_program, v_semester
  from public.sections sec
  join public.semesters sem on sem.id = sec.semester_id
  where sec.id = p_section_id;

  if v_program is null then
    raise exception 'Section not found' using errcode = 'P0002';
  end if;

  return query
  with slot_subjects as (
    select pc.subject_id, true as in_curriculum
    from public.program_curriculum pc
    where pc.program_id = v_program and pc.semester_number = v_semester
    union
    select ta.subject_id, false
    from public.teacher_assignments ta
    where ta.section_id = p_section_id
      and not exists (
        select 1 from public.program_curriculum pc
        where pc.program_id = v_program
          and pc.semester_number = v_semester
          and pc.subject_id = ta.subject_id
      )
  )
  select
    s.id, s.code, s.title, s.credit_hours,
    ta.teacher_id,
    coalesce(tp.full_name, tp.email),
    bool_or(ss.in_curriculum),
    (select count(*)::integer from public.tests t
      where t.subject_id = s.id and t.section_id = p_section_id)
  from slot_subjects ss
  join public.subjects s on s.id = ss.subject_id
  left join public.teacher_assignments ta
    on ta.subject_id = s.id and ta.section_id = p_section_id
  left join public.profiles tp on tp.id = ta.teacher_id
  group by s.id, s.code, s.title, s.credit_hours, ta.teacher_id, tp.full_name, tp.email
  order by bool_or(ss.in_curriculum) desc, s.code;
end;
$$;

grant execute on function public.admin_section_teaching(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 6. Individual student override
-- ---------------------------------------------------------------------

/**
 * Add or remove one subject for one student, by hand.
 *
 * THE EXCEPTION, NOT THE WORKFLOW. Subject enrolments are derived from the
 * curriculum when a student is placed (migration 027); this exists for the
 * cases a rule cannot express — a transfer credit, a repeat, a documented
 * exemption — and it is audited precisely because it is a departure from the
 * rule.
 *
 * Idempotent in both directions: adding a subject the student already holds,
 * or removing one they do not, reports 'UNCHANGED' and writes nothing. That is
 * what stops this creating duplicate enrolments.
 */
create or replace function public.admin_set_student_subject(
  p_student_id uuid,
  p_subject_id uuid,
  p_enrolled boolean
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin uuid := public.assert_admin();
  v_student text;
  v_subject text;
  v_has boolean;
  v_action text;
begin
  select coalesce(full_name, email) into v_student
  from public.profiles
  where id = p_student_id and role = 'STUDENT';
  if v_student is null then
    raise exception 'Only an approved student can be enrolled in a subject'
      using errcode = '22023';
  end if;

  select code into v_subject from public.subjects where id = p_subject_id;
  if v_subject is null then
    raise exception 'Subject not found' using errcode = 'P0002';
  end if;

  select exists (
    select 1 from public.subject_enrollments
    where student_id = p_student_id and subject_id = p_subject_id
  ) into v_has;

  if v_has = p_enrolled then
    v_action := 'UNCHANGED';
  elsif p_enrolled then
    insert into public.subject_enrollments (student_id, subject_id, assigned_by)
    values (p_student_id, p_subject_id, v_admin)
    on conflict (student_id, subject_id) do nothing;
    v_action := 'ADDED';
  else
    delete from public.subject_enrollments
    where student_id = p_student_id and subject_id = p_subject_id;
    v_action := 'REMOVED';
  end if;

  if v_action <> 'UNCHANGED' then
    perform public.write_audit_log(
      (case when p_enrolled then 'ASSIGNED' else 'UNASSIGNED' end)::public.audit_action,
      'subject_enrollments', p_student_id,
      format('%s %s %s %s by hand',
             case when p_enrolled then 'Added' else 'Removed' end,
             v_subject,
             case when p_enrolled then 'to' else 'from' end,
             v_student),
      jsonb_build_object('student_id', p_student_id, 'subject_id', p_subject_id,
                         'manual_override', true)
    );
  end if;

  return jsonb_build_object('action', v_action);
end;
$$;

revoke all on function public.admin_set_student_subject(uuid, uuid, boolean) from public, anon;
grant execute on function public.admin_set_student_subject(uuid, uuid, boolean) to authenticated;

/**
 * One student's subjects, and what the curriculum says they should be.
 *
 * `from_curriculum` distinguishes a subject the rule produced from one added
 * by hand, so the override screen can show which rows are exceptions rather
 * than presenting every enrolment as equally deliberate.
 */
create or replace function public.admin_student_subjects(p_student_id uuid)
returns table (
  subject_id uuid,
  subject_code text,
  subject_title text,
  credit_hours smallint,
  enrolled boolean,
  from_curriculum boolean
)
language plpgsql
security definer
set search_path = public
stable
as $$
declare
  v_admin uuid := public.assert_admin();
begin
  return query
  with placement as (
    select sem.program_id, sem.number as semester_number
    from public.section_enrollments se
    join public.sections sec on sec.id = se.section_id
    join public.semesters sem on sem.id = sec.semester_id
    where se.student_id = p_student_id
    limit 1
  ),
  candidate as (
    select pc.subject_id from public.program_curriculum pc
    join placement p on p.program_id = pc.program_id
                    and p.semester_number = pc.semester_number
    union
    select sue.subject_id from public.subject_enrollments sue
    where sue.student_id = p_student_id
  )
  select
    s.id, s.code, s.title, s.credit_hours,
    exists (select 1 from public.subject_enrollments sue
            where sue.student_id = p_student_id and sue.subject_id = s.id),
    exists (select 1 from public.program_curriculum pc
            join placement p on p.program_id = pc.program_id
                            and p.semester_number = pc.semester_number
            where pc.subject_id = s.id)
  from candidate c
  join public.subjects s on s.id = c.subject_id
  order by s.code;
end;
$$;

grant execute on function public.admin_student_subjects(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 7. The roster can point at the curriculum that is missing
-- ---------------------------------------------------------------------
-- Identical to migration 029 apart from two extra output columns. A student
-- flagged NO_CURRICULUM is not an individual problem — their whole
-- programme-semester has no curriculum — so the roster needs to say WHICH one,
-- for the screen to link there.

-- Adding output columns changes the return type, which CREATE OR REPLACE
-- cannot do. admin_enrollment_health() calls this by name and plpgsql resolves
-- that at execution time, so dropping and recreating it here is safe.
drop function if exists public.admin_enrollment_roster();

create function public.admin_enrollment_roster()
returns table (
  student_id uuid,
  full_name text,
  email text,
  section_count integer,
  section_label text,
  subject_count integer,
  expected_core integer,
  missing_core integer,
  outside_curriculum integer,
  issues text[],
  -- Added in 034 so a NO_CURRICULUM row can link straight to the curriculum
  -- editor for the right programme-semester instead of making an admin hunt
  -- for it. Null when the student is unplaced.
  program_id uuid,
  semester_number smallint
)
language plpgsql
security definer
set search_path = public
stable
as $$
declare
  v_admin uuid := public.assert_admin();
begin
  return query
  with student as (
    select p.id, p.full_name, p.email
    from public.profiles p
    where p.role = 'STUDENT' and p.status = 'APPROVED'
  ),
  placement as (
    select s.id as sid,
           count(se.section_id)::integer as section_count,
           min(sem.program_id::text)::uuid as program_id,
           min(sem.number)::smallint as semester_number,
           -- The label lists every section, so a double placement reads as one.
           string_agg(
             format('%s sem %s · %s', pr.code, sem.number, sec.name),
             ' | ' order by pr.code, sem.number, sec.name
           ) as section_label
    from student s
    left join public.section_enrollments se on se.student_id = s.id
    left join public.sections sec on sec.id = se.section_id
    left join public.semesters sem on sem.id = sec.semester_id
    left join public.programs pr on pr.id = sem.program_id
    group by s.id
  ),
  -- The core subjects each student SHOULD hold: the union across every
  -- section they are in, read from the curriculum exactly as
  -- enroll_student_in_section() reads it.
  expected as (
    select distinct s.id as sid, pc.subject_id
    from student s
    join public.section_enrollments se on se.student_id = s.id
    join public.sections sec on sec.id = se.section_id
    join public.semesters sem on sem.id = sec.semester_id
    join public.program_curriculum pc
      on pc.program_id = sem.program_id
     and pc.semester_number = sem.number
     and not pc.is_elective
  ),
  held as (
    select sue.student_id as sid, sue.subject_id
    from public.subject_enrollments sue
    where sue.student_id in (select id from student)
  ),
  tally as (
    select s.id as sid,
      (select count(*)::integer from held h where h.sid = s.id) as subject_count,
      (select count(*)::integer from expected e where e.sid = s.id) as expected_core,
      (select count(*)::integer from expected e
        where e.sid = s.id
          and not exists (select 1 from held h where h.sid = s.id and h.subject_id = e.subject_id)
      ) as missing_core,
      -- Held but not in any of their sections' core curriculum. Could be a
      -- deliberate elective or a mistake — this counts it, and deliberately
      -- does not act on it.
      (select count(*)::integer from held h
        where h.sid = s.id
          and not exists (select 1 from expected e where e.sid = s.id and e.subject_id = h.subject_id)
      ) as outside_curriculum
    from student s
  )
  select
    s.id, s.full_name, s.email,
    pl.section_count,
    coalesce(pl.section_label, '—'),
    t.subject_count, t.expected_core, t.missing_core, t.outside_curriculum,
    -- Cast pins the array's element type to text; without it every branch is
    -- an untyped literal and the inferred type depends on context.
    array_remove(array[
      case when pl.section_count = 0 then 'UNPLACED'::text end,
      case when pl.section_count > 1 then 'MULTIPLE_SECTIONS' end,
      case when t.missing_core > 0 then 'MISSING_CORE' end,
      case when t.outside_curriculum > 0 then 'OUTSIDE_CURRICULUM' end,
      -- Placed into a section whose semester has no curriculum at all. Not the
      -- student's problem and not repairable by placement — the curriculum
      -- itself is what is missing, so it is named separately.
      case when pl.section_count > 0 and t.expected_core = 0 then 'NO_CURRICULUM' end
    ], null),
    pl.program_id,
    pl.semester_number
  from student s
  join placement pl on pl.sid = s.id
  join tally t on t.sid = s.id
  order by
    (case when pl.section_count = 0 then 0
          when t.missing_core > 0 then 1
          when pl.section_count > 1 then 2
          else 3 end),
    s.full_name nulls last, s.email;
end;
$$;

grant execute on function public.admin_enrollment_roster() to authenticated;

-- ---------------------------------------------------------------------
-- Verification
-- ---------------------------------------------------------------------

select 'one-teacher-per-slot constraint' as check,
       (select count(*) from pg_constraint
        where conname = 'teacher_assignments_one_per_slot')::text as value
union all
select 'tests FK now keyed on (subject, section)',
       (select count(*)::text from pg_constraint c
        where c.conname = 'tests_requires_assignment'
          and array_length(c.conkey, 1) = 2)
union all
select 'new admin functions (expect 4)',
       (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public'
          and p.proname in ('admin_assign_teacher','admin_section_teaching',
                            'admin_set_student_subject','admin_student_subjects'))::text
union all
select 'slots with more than one teacher (must be 0)',
       (select count(*)::text from (
          select subject_id, section_id from public.teacher_assignments
          group by subject_id, section_id having count(*) > 1) x)
union all
select 'assignments outside their curriculum (informational)',
       (select count(*)::text
        from public.teacher_assignments ta
        join public.sections sec on sec.id = ta.section_id
        join public.semesters sem on sem.id = sec.semester_id
        where not exists (
          select 1 from public.program_curriculum pc
          where pc.program_id = sem.program_id
            and pc.semester_number = sem.number
            and pc.subject_id = ta.subject_id));
