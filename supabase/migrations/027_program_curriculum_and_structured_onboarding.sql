-- Module 02 (Admin) — Curriculum, and onboarding that produces real records
--
-- Renumbered from 025 to 027: two files claimed 025 (the other adds review
-- notification enum labels, and 026 depends on it). Run this AFTER 026.
--
-- THE PROBLEM THIS SOLVES
--
-- Two separate manual burdens, with the same root cause: nothing connected the
-- academic tables (007/008) to the people in them.
--
--   1. subject_enrollments treated "which subjects does this student take" as a
--      per-student fact, typed in by an admin. It almost never is. A BSCS
--      semester-3 student takes the BSCS semester-3 subject set, full stop.
--      One 40-student section across 6 subjects is 240 rows entered by hand,
--      per section, per term. Nobody does that correctly, and the failure is
--      silent: the student simply never sees the exam.
--
--   2. Onboarding stored the student's academic answers as free text ("CS",
--      "Computer Sci", "comp-sci") and migration 012 left the FK columns NULL
--      for an admin to reconcile, one student at a time, by eye.
--
-- THE FIX
--
--   Curriculum becomes a first-class record, so subject enrollment is DERIVED.
--   Onboarding stores a real section_id, so there is nothing left to reconcile.
--   Approving a student then does the placement in the same transaction.
--
-- Nothing is deleted. subject_enrollments keeps its shape, its constraints and
-- its role trigger — eligibility and every RLS policy that reads it are
-- untouched. The only change is who writes it: a function, not a person.

-- ---------------------------------------------------------------------
-- 1. The curriculum
-- ---------------------------------------------------------------------

create table if not exists public.program_curriculum (
  id uuid primary key default gen_random_uuid(),
  program_id uuid not null references public.programs (id) on delete cascade,

  -- The semester NUMBER, deliberately, not a semesters.id.
  --
  -- semesters is keyed (program_id, academic_session_id, number), so a
  -- semester row exists once per session. A curriculum keyed to it would have
  -- to be re-entered every term — which is the exact manual burden this table
  -- exists to remove. The curriculum is a property of the PROGRAMME: "BSCS
  -- semester 3 takes these subjects", true until the programme is revised.
  semester_number smallint not null,

  subject_id uuid not null references public.subjects (id) on delete cascade,

  -- Core subjects are enrolled automatically. Electives are the one genuine
  -- per-student choice, so they are listed here as available but never
  -- auto-enrolled — an admin or the student picks them.
  is_elective boolean not null default false,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint program_curriculum_semester_range check (semester_number between 1 and 12),
  constraint program_curriculum_unique unique (program_id, semester_number, subject_id)
);

-- Deliberately NO credit_hours column: subjects.credit_hours already holds it.
-- A second copy here could disagree with the first, and then neither is
-- trustworthy.
comment on table public.program_curriculum is
  'Which subjects a programme teaches in each semester. Keyed on semester '
  'NUMBER rather than a semesters row, so one entry serves every session. '
  'Core subjects are enrolled automatically on placement; electives are not.';

create index if not exists program_curriculum_program_idx
  on public.program_curriculum (program_id, semester_number);
create index if not exists program_curriculum_subject_idx
  on public.program_curriculum (subject_id);

drop trigger if exists set_program_curriculum_updated_at on public.program_curriculum;
create trigger set_program_curriculum_updated_at
  before update on public.program_curriculum
  for each row execute function public.set_updated_at();

-- Same RLS shape as every other academic table (011): readable by any signed-in
-- user, writable only by an admin.
alter table public.program_curriculum enable row level security;
grant select on public.program_curriculum to authenticated;
grant insert, update, delete on public.program_curriculum to authenticated;

drop policy if exists program_curriculum_select_all on public.program_curriculum;
create policy program_curriculum_select_all on public.program_curriculum
  for select to authenticated using (true);

drop policy if exists program_curriculum_write_admin on public.program_curriculum;
create policy program_curriculum_write_admin on public.program_curriculum
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop trigger if exists audit_program_curriculum on public.program_curriculum;
create trigger audit_program_curriculum
  after insert or update or delete on public.program_curriculum
  for each row execute function public.audit_row_change('program_curriculum');

-- ---------------------------------------------------------------------
-- 2. Deriving a section's subjects
-- ---------------------------------------------------------------------

/**
 * The subjects a section studies, from its programme and semester number.
 *
 * A section knows its semester, a semester knows its programme and number, and
 * the curriculum knows the rest. This is the single hop that used to be a
 * human typing rows.
 */
create or replace function public.section_curriculum(p_section_id uuid)
returns table (
  subject_id uuid,
  code text,
  title text,
  credit_hours smallint,
  is_elective boolean
)
language sql
security definer
set search_path = public
stable
as $$
  select s.id, s.code, s.title, s.credit_hours, pc.is_elective
  from public.sections sec
  join public.semesters sem on sem.id = sec.semester_id
  join public.program_curriculum pc
    on pc.program_id = sem.program_id and pc.semester_number = sem.number
  join public.subjects s on s.id = pc.subject_id
  where sec.id = p_section_id
  order by pc.is_elective, s.code;
$$;

grant execute on function public.section_curriculum(uuid) to authenticated;

/**
 * Place a student in a section, and enrol them in that section's core subjects.
 *
 * Returns the number of subject enrolments created.
 *
 * Idempotent: re-running adds nothing, so a repeated approval or a corrected
 * placement is safe. Existing subject enrolments are never removed — a student
 * moved between sections keeps anything they were deliberately given, and
 * pruning is an admin decision rather than a side effect of this function.
 *
 * Electives are excluded on purpose. Enrolling a student in every elective a
 * programme offers would be wrong, and guessing which one they want would be
 * worse.
 */
create or replace function public.enroll_student_in_section(
  p_student_id uuid,
  p_section_id uuid
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin uuid := public.assert_admin();
  v_added integer := 0;
begin
  if not exists (select 1 from public.sections where id = p_section_id) then
    raise exception 'Section not found' using errcode = 'P0002';
  end if;

  -- The role trigger on section_enrollments requires an APPROVED STUDENT, so a
  -- clearer message here beats a raw constraint violation.
  if not exists (
    select 1 from public.profiles where id = p_student_id and role = 'STUDENT'
  ) then
    raise exception 'Only an approved student can be placed in a section'
      using errcode = '22023';
  end if;

  insert into public.section_enrollments (student_id, section_id, assigned_by)
  values (p_student_id, p_section_id, v_admin)
  on conflict (student_id, section_id) do nothing;

  with core as (
    select c.subject_id
    from public.section_curriculum(p_section_id) c
    where not c.is_elective
  ),
  inserted as (
    insert into public.subject_enrollments (student_id, subject_id, assigned_by)
    select p_student_id, core.subject_id, v_admin
    from core
    on conflict (student_id, subject_id) do nothing
    returning 1
  )
  select count(*)::integer into v_added from inserted;

  return v_added;
end;
$$;

grant execute on function public.enroll_student_in_section(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 3. Approval places the student
-- ---------------------------------------------------------------------

/**
 * Unchanged in every respect except the last step: once the student is an
 * approved STUDENT, they are placed into the section they chose at onboarding.
 *
 * The ordering matters and is not incidental — section_enrollments has a
 * trigger asserting the profile is an approved STUDENT, so placement cannot
 * happen before the role is granted. That is also why onboarding records the
 * CHOICE and approval ACTS on it, rather than onboarding enrolling directly.
 *
 * A missing or stale section is not fatal. An approval that half-succeeded
 * would leave an approved account nobody realises is unplaced; instead the
 * approval stands and the admin can place them by hand.
 */
create or replace function public.admin_approve_user(
  p_user_id uuid,
  p_role public.app_role default null
)
returns public.profiles
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin uuid := public.assert_admin();
  v_target public.profiles;
  v_role public.app_role;
  v_section uuid;
  v_added integer;
begin
  select * into v_target from public.profiles where id = p_user_id for update;
  if not found then
    raise exception 'User not found' using errcode = 'P0002';
  end if;

  v_role := coalesce(p_role, v_target.requested_role);

  if v_role is null then
    raise exception 'No role to grant: user has not completed onboarding'
      using errcode = '22023';
  end if;
  if v_role = 'ADMIN' then
    raise exception 'Use admin_assign_role to grant ADMIN' using errcode = '42501';
  end if;
  if v_target.status not in ('PENDING_APPROVAL', 'REJECTED') then
    raise exception 'Only pending or rejected users can be approved'
      using errcode = '55000';
  end if;

  update public.profiles
  set role = v_role, status = 'APPROVED'
  where id = p_user_id
  returning * into v_target;

  perform public.write_audit_log(
    'USER_APPROVED', 'profile', p_user_id,
    format('Approved %s as %s', coalesce(v_target.full_name, v_target.email), v_role),
    jsonb_build_object('role', v_role, 'previous_status', 'PENDING_APPROVAL')
  );

  if v_role = 'STUDENT' then
    select section_id into v_section
    from public.student_onboarding_profiles where profile_id = p_user_id;

    if v_section is not null and exists (
      select 1 from public.sections where id = v_section
    ) then
      v_added := public.enroll_student_in_section(p_user_id, v_section);

      perform public.write_audit_log(
        'ASSIGNED', 'section_enrollments', p_user_id,
        format('Placed %s in their chosen section (%s core subjects enrolled)',
               coalesce(v_target.full_name, v_target.email), v_added),
        jsonb_build_object('section_id', v_section, 'subjects_enrolled', v_added)
      );
    end if;
  end if;

  return v_target;
end;
$$;

grant execute on function public.admin_approve_user(uuid, public.app_role) to authenticated;

-- ---------------------------------------------------------------------
-- 4. Onboarding that stores a real section
-- ---------------------------------------------------------------------
-- The old signature is dropped rather than left alongside. Adding the new
-- arguments with defaults would create an OVERLOAD, and a call using the
-- original eleven arguments would then be ambiguous and fail at runtime.

drop function if exists public.submit_onboarding(
  public.app_role, text, text, text, text, text, text, text, text, text, text
);

/**
 * Unchanged contract: still scoped to auth.uid(), still the only route from
 * ONBOARDING_REQUIRED to PENDING_APPROVAL, still refuses a second submission.
 *
 * What changed is that a student now picks a real section instead of typing
 * their academic details as prose.
 *
 * Only p_section_id is accepted from the client. Department, programme and
 * session are DERIVED from it here rather than being sent alongside — the
 * client choosing all four independently could submit a section that belongs
 * to a different programme than it claimed, and there would be no way to tell
 * which field was the lie. Derived, they cannot disagree.
 *
 * The free-text columns are still written, from the resolved names. Migration
 * 012 kept them as the student's own words; now they are the human-readable
 * label for the row that was actually chosen, so the admin views that read
 * them keep working unchanged.
 */
create or replace function public.submit_onboarding(
  p_requested_role public.app_role,
  p_full_name text,
  p_phone text default null,
  -- student
  p_student_id text default null,
  p_section_id uuid default null,
  -- teacher
  p_employee_id text default null,
  p_qualification text default null,
  p_department_id uuid default null,
  -- Free text, still accepted for a teacher who names a department that has
  -- not been created yet.
  p_department text default null
)
returns public.profiles
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.profiles;
  v_dept_id uuid;
  v_dept text;
  v_program_id uuid;
  v_program text;
  v_session_id uuid;
  v_session text;
  v_semester text;
  v_section text;
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;

  if p_requested_role not in ('STUDENT', 'TEACHER') then
    raise exception 'requested_role must be STUDENT or TEACHER' using errcode = '22023';
  end if;

  if p_full_name is null or length(trim(p_full_name)) = 0 then
    raise exception 'full_name is required' using errcode = '22023';
  end if;

  select * into v_profile from public.profiles where id = v_uid for update;

  if not found then
    raise exception 'Profile not found for current user' using errcode = 'P0002';
  end if;

  if v_profile.status <> 'ONBOARDING_REQUIRED' then
    raise exception 'Onboarding has already been submitted' using errcode = '55000';
  end if;

  update public.profiles
  set requested_role = p_requested_role,
      full_name = p_full_name,
      phone = p_phone,
      status = 'PENDING_APPROVAL',
      onboarding_completed = true
  where id = v_uid
  returning * into v_profile;

  if p_requested_role = 'STUDENT' then
    if p_section_id is not null then
      -- One join resolves the whole chain. A section id that does not exist
      -- leaves every label null rather than raising: the submission is still
      -- worth keeping, and an admin can place them by hand.
      select d.id, d.name, pr.id, pr.name, ses.id, ses.name,
             sem.number::text, sec.name
        into v_dept_id, v_dept, v_program_id, v_program, v_session_id, v_session,
             v_semester, v_section
      from public.sections sec
      join public.semesters sem on sem.id = sec.semester_id
      join public.programs pr on pr.id = sem.program_id
      join public.departments d on d.id = pr.department_id
      join public.academic_sessions ses on ses.id = sem.academic_session_id
      where sec.id = p_section_id;
    end if;

    insert into public.student_onboarding_profiles (
      profile_id, student_id,
      department, program, academic_session, semester, section,
      department_id, program_id, academic_session_id, section_id
    )
    values (
      v_uid, p_student_id,
      v_dept, v_program, v_session, v_semester, v_section,
      v_dept_id, v_program_id, v_session_id,
      case when v_section is null then null else p_section_id end
    )
    on conflict (profile_id) do update
      set student_id = excluded.student_id,
          department = excluded.department,
          program = excluded.program,
          academic_session = excluded.academic_session,
          semester = excluded.semester,
          section = excluded.section,
          department_id = excluded.department_id,
          program_id = excluded.program_id,
          academic_session_id = excluded.academic_session_id,
          section_id = excluded.section_id;
  else
    select name into v_dept from public.departments where id = p_department_id;

    insert into public.teacher_onboarding_profiles (
      profile_id, employee_id, department, qualification, department_id
    )
    values (
      v_uid, p_employee_id,
      coalesce(v_dept, p_department), p_qualification,
      case when v_dept is null then null else p_department_id end
    )
    on conflict (profile_id) do update
      set employee_id = excluded.employee_id,
          department = excluded.department,
          qualification = excluded.qualification,
          department_id = excluded.department_id;
  end if;

  return v_profile;
end;
$$;

revoke all on function public.submit_onboarding(
  public.app_role, text, text, text, uuid, text, text, uuid, text
) from public;
grant execute on function public.submit_onboarding(
  public.app_role, text, text, text, uuid, text, text, uuid, text
) to authenticated;

-- ---------------------------------------------------------------------
-- 5. What a student may choose from
-- ---------------------------------------------------------------------

/**
 * Sections open for onboarding, with their full academic path.
 *
 * Callable before approval — someone mid-onboarding has no role yet, so this
 * cannot sit behind is_student(). It exposes only the academic structure,
 * which every signed-in user can already read under the 011 policies; this
 * exists to shape it for a cascading picker, not to widen access.
 *
 * Restricted to the current session when one is flagged, so a student is not
 * offered a section from a term that has already finished.
 */
create or replace function public.onboarding_sections()
returns table (
  section_id uuid,
  section_name text,
  semester_number smallint,
  program_id uuid,
  program_name text,
  program_code text,
  department_id uuid,
  department_name text,
  academic_session_id uuid,
  academic_session_name text,
  subject_count integer
)
language sql
security definer
set search_path = public
stable
as $$
  select
    sec.id, sec.name, sem.number,
    pr.id, pr.name, pr.code,
    d.id, d.name,
    ses.id, ses.name,
    (select count(*)::integer
       from public.program_curriculum pc
      where pc.program_id = sem.program_id
        and pc.semester_number = sem.number
        and not pc.is_elective)
  from public.sections sec
  join public.semesters sem on sem.id = sec.semester_id
  join public.programs pr on pr.id = sem.program_id
  join public.departments d on d.id = pr.department_id
  join public.academic_sessions ses on ses.id = sem.academic_session_id
  where ses.is_current or not exists (
    select 1 from public.academic_sessions where is_current
  )
  order by d.name, pr.code, sem.number, sec.name;
$$;

grant execute on function public.onboarding_sections() to authenticated;

-- ---------------------------------------------------------------------
-- Verification
-- ---------------------------------------------------------------------

select 'program_curriculum table' as object,
       (select count(*) from information_schema.tables
        where table_schema = 'public' and table_name = 'program_curriculum')::text as present
union all
select 'section_curriculum',
       (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public' and p.proname = 'section_curriculum')::text
union all
select 'enroll_student_in_section',
       (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public' and p.proname = 'enroll_student_in_section')::text
union all
select 'onboarding_sections',
       (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public' and p.proname = 'onboarding_sections')::text
union all
-- Must be exactly 1: the old eleven-argument version has to be gone, or every
-- call becomes ambiguous.
select 'submit_onboarding overloads (must be 1)',
       (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public' and p.proname = 'submit_onboarding')::text;
