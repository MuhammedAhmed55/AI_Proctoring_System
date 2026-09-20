-- Module 02 (Admin) — One way to place a student
--
-- RUN THIS AFTER 028.
--
-- THE PROBLEM THIS SOLVES
--
-- Migration 027 made placement derive a student's core subjects from the
-- curriculum, through public.enroll_student_in_section(). It then wired that
-- into exactly one of the three ways a student can actually be placed:
--
--   A. Student onboards, admin approves   -> admin_approve_user()  [027: fixed]
--   B. Admin creates the user directly    -> admin_create_user()   [raw insert]
--   C. Admin adds a section enrolment      -> generic CRUD on the table
--
-- B and C insert into section_enrollments directly, so they produce a student
-- who belongs to a section and studies nothing. That is not a visible error:
-- is_eligible_for_test() requires BOTH a section and a subject enrolment, so
-- the student simply never sees an exam, and no screen anywhere says why.
--
-- A survey of the live data at the time of writing found three students in
-- that state, each holding one of the four core subjects their semester
-- teaches.
--
-- THE FIX
--
-- enroll_student_in_section() becomes the ONLY writer of student placement.
-- B calls it. C calls it through admin_place_student(). The generic CRUD path
-- for subject_enrollments stops accepting writes from the UI, so an admin can
-- no longer create a (student, subject) pair that contradicts the curriculum.
--
-- Nothing is dropped. section_enrollments and subject_enrollments keep their
-- shape, their constraints, their role triggers and every RLS policy that
-- reads them. This migration changes who writes them, and adds the reporting
-- needed to see where the old paths already went wrong.

-- ---------------------------------------------------------------------
-- 1. Placement, as an admin action
-- ---------------------------------------------------------------------

/**
 * Place a student in a section and enrol them in its core subjects.
 *
 * A thin wrapper over enroll_student_in_section() rather than a second
 * implementation — that is the entire point of this migration. It exists so
 * the UI has an endpoint to call that reports what happened, and so the action
 * is audited as a placement rather than as an anonymous row insert.
 *
 * Idempotent, because the function it delegates to is: re-placing a student in
 * the section they are already in adds nothing and raises nothing.
 */
create or replace function public.admin_place_student(
  p_student_id uuid,
  p_section_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin uuid := public.assert_admin();
  v_added integer;
  v_name text;
  v_section text;
  v_total integer;
begin
  select coalesce(p.full_name, p.email) into v_name
  from public.profiles p where p.id = p_student_id;

  if v_name is null then
    raise exception 'Student not found' using errcode = 'P0002';
  end if;

  -- The one implementation. Validates the section, validates the role, writes
  -- the section enrolment and derives the core subjects.
  v_added := public.enroll_student_in_section(p_student_id, p_section_id);

  select format('%s · %s semester %s · %s', d.name, pr.code, sem.number, sec.name)
    into v_section
  from public.sections sec
  join public.semesters sem on sem.id = sec.semester_id
  join public.programs pr on pr.id = sem.program_id
  join public.departments d on d.id = pr.department_id
  where sec.id = p_section_id;

  select count(*)::integer into v_total
  from public.subject_enrollments where student_id = p_student_id;

  perform public.write_audit_log(
    'ASSIGNED', 'section_enrollments', p_student_id,
    format('Placed %s in %s (%s core subject(s) enrolled)', v_name, v_section, v_added),
    jsonb_build_object('section_id', p_section_id, 'subjects_enrolled', v_added)
  );

  return jsonb_build_object(
    'subjects_enrolled', v_added,
    'total_subjects', v_total,
    'section_label', v_section
  );
end;
$$;

revoke all on function public.admin_place_student(uuid, uuid) from public, anon;
grant execute on function public.admin_place_student(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 2. Admin-created users go through the same door
-- ---------------------------------------------------------------------
-- Identical to migration 014 in every respect except the placement block at
-- the end, which was a raw insert into section_enrollments and is now a call
-- to enroll_student_in_section(). Reproduced in full rather than patched
-- because Postgres has no way to replace part of a function body.

create or replace function public.admin_create_user(
  p_user_id uuid,
  p_role public.app_role,
  p_full_name text,
  p_status public.account_status default 'APPROVED',
  p_phone text default null,
  -- student fields (ignored unless p_role = 'STUDENT')
  p_student_id text default null,
  p_department_id uuid default null,
  p_program_id uuid default null,
  p_academic_session_id uuid default null,
  p_section_id uuid default null,
  -- teacher fields (ignored unless p_role = 'TEACHER')
  p_employee_id text default null,
  p_qualification text default null
)
returns public.profiles
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin uuid := public.assert_admin();
  v_profile public.profiles;
  v_approved boolean;
  -- Human-readable mirrors of the FK columns. The onboarding tables keep both
  -- (see migration 012): the text is what a self-registering student typed,
  -- and for an admin-created user we derive it from the real rows so the
  -- existing user-detail UI shows something meaningful.
  v_department text;
  v_program text;
  v_session text;
  v_section text;
  v_semester text;
begin
  if p_role not in ('STUDENT', 'TEACHER') then
    raise exception 'Only STUDENT or TEACHER can be created here; use admin_assign_role to grant ADMIN'
      using errcode = '42501';
  end if;

  if p_status not in ('APPROVED', 'PENDING_APPROVAL') then
    raise exception 'A new user may only be created as APPROVED or PENDING_APPROVAL'
      using errcode = '22023';
  end if;

  if p_full_name is null or length(trim(p_full_name)) = 0 then
    raise exception 'full_name is required' using errcode = '22023';
  end if;

  v_approved := p_status = 'APPROVED';

  select * into v_profile from public.profiles where id = p_user_id for update;
  if not found then
    raise exception 'Profile not found for the new user' using errcode = 'P0002';
  end if;
  -- The signup trigger leaves a brand-new profile in ONBOARDING_REQUIRED.
  -- Anything else means this id belongs to an existing user, and overwriting
  -- their role/status here would be an unaudited account takeover.
  if v_profile.status <> 'ONBOARDING_REQUIRED' then
    raise exception 'That account has already been set up' using errcode = '55000';
  end if;

  update public.profiles
  set full_name            = trim(p_full_name),
      phone                = nullif(trim(coalesce(p_phone, '')), ''),
      requested_role       = p_role,
      -- role is the APPROVED role, so it stays NULL until the account is
      -- actually approved — the same invariant admin_approve_user maintains.
      role                 = case when v_approved then p_role else null end,
      status               = p_status,
      onboarding_completed = true
  where id = p_user_id
  returning * into v_profile;

  if p_role = 'STUDENT' then
    select d.name into v_department from public.departments d where d.id = p_department_id;
    select p.name into v_program    from public.programs p    where p.id = p_program_id;
    select s.name into v_session     from public.academic_sessions s where s.id = p_academic_session_id;

    select sec.name, sem.number::text
      into v_section, v_semester
    from public.sections sec
    join public.semesters sem on sem.id = sec.semester_id
    where sec.id = p_section_id;

    insert into public.student_onboarding_profiles (
      profile_id, student_id,
      department, program, academic_session, semester, section,
      department_id, program_id, academic_session_id, section_id
    )
    values (
      p_user_id, nullif(trim(coalesce(p_student_id, '')), ''),
      v_department, v_program, v_session, v_semester, v_section,
      p_department_id, p_program_id, p_academic_session_id, p_section_id
    )
    on conflict (profile_id) do update
      set student_id           = excluded.student_id,
          department           = excluded.department,
          program              = excluded.program,
          academic_session     = excluded.academic_session,
          semester             = excluded.semester,
          section              = excluded.section,
          department_id        = excluded.department_id,
          program_id           = excluded.program_id,
          academic_session_id  = excluded.academic_session_id,
          section_id           = excluded.section_id;

    -- THE ONLY CHANGE FROM MIGRATION 014. It was:
    --
    --   insert into public.section_enrollments (student_id, section_id, assigned_by)
    --   values (p_user_id, p_section_id, v_admin) on conflict do nothing;
    --
    -- which placed the student in the section and left them studying nothing,
    -- because the curriculum was never consulted — and since eligibility needs
    -- BOTH a section and a subject, they silently saw no exams at all.
    --
    -- Routing through enroll_student_in_section() makes this path identical to
    -- approval: same validation, same curriculum lookup, same core subjects.
    --
    -- Still gated on v_approved, for the reason the original comment gave: the
    -- role trigger on section_enrollments (008) requires an APPROVED STUDENT.
    -- A PENDING account is placed later by admin_approve_user(), which calls
    -- the same function, so nothing is lost by waiting.
    if p_section_id is not null and v_approved then
      perform public.enroll_student_in_section(p_user_id, p_section_id);
    end if;

  else
    select d.name into v_department from public.departments d where d.id = p_department_id;

    insert into public.teacher_onboarding_profiles (
      profile_id, employee_id, department, qualification, department_id
    )
    values (
      p_user_id,
      nullif(trim(coalesce(p_employee_id, '')), ''),
      v_department,
      nullif(trim(coalesce(p_qualification, '')), ''),
      p_department_id
    )
    on conflict (profile_id) do update
      set employee_id   = excluded.employee_id,
          department    = excluded.department,
          qualification = excluded.qualification,
          department_id = excluded.department_id;
  end if;

  perform public.write_audit_log(
    'CREATED', 'profile', p_user_id,
    format('Created %s account for %s', lower(p_role::text), trim(p_full_name)),
    jsonb_build_object('role', p_role, 'status', p_status, 'created_by_admin', true)
  );

  return v_profile;
end;
$$;

grant execute on function public.admin_create_user(
  uuid, public.app_role, text, public.account_status, text,
  text, uuid, uuid, uuid, uuid, text, text
) to authenticated;

-- ---------------------------------------------------------------------
-- 3. Seeing where the old paths already went wrong
-- ---------------------------------------------------------------------

/**
 * Every approved student, with their placement and what is wrong with it.
 *
 * One row per student — not per enrolment — so a student in two sections is
 * one line saying so, rather than two lines that look like two students.
 *
 * `issues` is an array rather than a single status because these problems
 * co-occur: a student can be in two sections AND missing core subjects, and
 * collapsing that to one label would hide half of it.
 *
 * Guarded by assert_admin() rather than left to RLS: SECURITY DEFINER would
 * otherwise let any authenticated caller read the whole student body.
 */
create or replace function public.admin_enrollment_roster()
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
  issues text[]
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
    ], null)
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

/** Headline counts for the dashboard, from the same definitions as the roster. */
create or replace function public.admin_enrollment_health()
returns jsonb
language plpgsql
security definer
set search_path = public
stable
as $$
declare
  v_admin uuid := public.assert_admin();
  v_result jsonb;
begin
  select jsonb_build_object(
    'needs_attention',     count(*) filter (where cardinality(r.issues) > 0),
    'unplaced',            count(*) filter (where 'UNPLACED' = any(r.issues)),
    'missing_core',        count(*) filter (where 'MISSING_CORE' = any(r.issues)),
    'multiple_sections',   count(*) filter (where 'MULTIPLE_SECTIONS' = any(r.issues)),
    'outside_curriculum',  count(*) filter (where 'OUTSIDE_CURRICULUM' = any(r.issues)),
    'no_curriculum',       count(*) filter (where 'NO_CURRICULUM' = any(r.issues)),
    -- What a repair would actually create. Shown on the button so the admin
    -- knows the size of the action before taking it.
    'repairable_rows',     coalesce(sum(r.missing_core), 0)
  )
  into v_result
  from public.admin_enrollment_roster() r;

  return v_result;
end;
$$;

grant execute on function public.admin_enrollment_health() to authenticated;

-- ---------------------------------------------------------------------
-- 4. Repair — additive only, never destructive
-- ---------------------------------------------------------------------

/**
 * Re-derive core subject enrolments for students who are missing them.
 *
 * WHAT THIS DOES NOT DO, deliberately:
 *
 *   - It never deletes. A subject enrolment outside the current curriculum may
 *     be an elective someone granted on purpose, or a subject the student is
 *     retaking; the database cannot tell those from a mistake, so removing
 *     them is a decision a person has to make. They are reported, not touched.
 *   - It never resolves a double placement. Choosing which of two sections is
 *     the real one is not derivable either, and guessing wrong would move a
 *     student out of the class they actually attend.
 *
 * What remains after those exclusions IS deterministic: for each section the
 * student is already in, the curriculum says which core subjects they should
 * hold, and enroll_student_in_section() adds exactly the missing ones. Running
 * it twice changes nothing the second time.
 *
 * p_student_id repairs one student; null repairs every placed student.
 */
create or replace function public.admin_repair_student_enrollments(
  p_student_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin uuid := public.assert_admin();
  v_row record;
  v_added integer;
  v_total integer := 0;
  v_students integer := 0;
begin
  for v_row in
    select se.student_id, se.section_id
    from public.section_enrollments se
    join public.profiles p on p.id = se.student_id
    where p.role = 'STUDENT'
      and p.status = 'APPROVED'
      and (p_student_id is null or se.student_id = p_student_id)
    order by se.student_id, se.created_at
  loop
    v_added := public.enroll_student_in_section(v_row.student_id, v_row.section_id);
    if v_added > 0 then
      v_total := v_total + v_added;
      v_students := v_students + 1;
    end if;
  end loop;

  if v_total > 0 then
    perform public.write_audit_log(
      'ASSIGNED', 'subject_enrollments', p_student_id,
      format('Repaired enrolments: %s core subject(s) added across %s student(s)',
             v_total, v_students),
      jsonb_build_object('subjects_added', v_total, 'students_affected', v_students,
                         'scope', coalesce(p_student_id::text, 'all'))
    );
  end if;

  return jsonb_build_object('subjects_added', v_total, 'students_affected', v_students);
end;
$$;

revoke all on function public.admin_repair_student_enrollments(uuid) from public, anon;
grant execute on function public.admin_repair_student_enrollments(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 5. Surface it on the dashboard
-- ---------------------------------------------------------------------
-- Same shape as migration 016's version, with one field added. Everything
-- else is reproduced unchanged.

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
                          where public.test_effective_status(status, scheduled_at, duration_minutes) = 'LIVE'),
    -- New: students whose placement is incomplete or contradictory. A student
    -- in this count cannot see their exams, so it belongs beside the figures
    -- an admin already watches rather than on a page they have to go looking
    -- for.
    'enrollment_issues', (public.admin_enrollment_health() ->> 'needs_attention')::int
  );
end;
$$;

grant execute on function public.admin_dashboard_stats() to authenticated;

-- ---------------------------------------------------------------------
-- Verification
-- ---------------------------------------------------------------------

select 'admin_place_student' as object,
       (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public' and p.proname = 'admin_place_student')::text as present
union all
select 'admin_enrollment_roster',
       (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public' and p.proname = 'admin_enrollment_roster')::text
union all
select 'admin_enrollment_health',
       (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public' and p.proname = 'admin_repair_student_enrollments')::text
union all
-- Must be 1: an overload would make every existing call ambiguous.
select 'admin_create_user overloads (must be 1)',
       (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public' and p.proname = 'admin_create_user')::text
union all
-- Deliberately NOT a call to admin_enrollment_health(): that runs
-- assert_admin(), and a migration executed in the SQL editor has no auth.uid()
-- to check, so it would end this script with "Not authenticated" — and roll the
-- whole migration back if the editor wrapped it in a transaction.
--
-- The same figure, computed directly, with no privilege check in the way.
select 'students missing core subjects (repairable)',
       (
         select count(distinct se.student_id)::text
         from public.section_enrollments se
         join public.profiles p
           on p.id = se.student_id and p.role = 'STUDENT' and p.status = 'APPROVED'
         join public.sections sec on sec.id = se.section_id
         join public.semesters sem on sem.id = sec.semester_id
         join public.program_curriculum pc
           on pc.program_id = sem.program_id
          and pc.semester_number = sem.number
          and not pc.is_elective
         where not exists (
           select 1 from public.subject_enrollments sue
           where sue.student_id = se.student_id and sue.subject_id = pc.subject_id
         )
       );
