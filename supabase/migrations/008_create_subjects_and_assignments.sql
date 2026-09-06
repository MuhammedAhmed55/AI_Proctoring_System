-- Module 02 (Admin) — Subjects and the four assignment relationships
--
--   Subjects → Teacher Assignment → Section
--
-- The brief lists "assign teacher → subject" and "assign teacher → section"
-- as two actions. They are ONE row here: a teacher teaches a given subject
-- to a given section. Splitting them into two tables would allow a teacher
-- assigned to a subject but no section (and vice versa) — an incomplete
-- assignment the timetable could not use.

create table if not exists public.subjects (
  id uuid primary key default gen_random_uuid(),
  department_id uuid not null references public.departments (id) on delete restrict,
  code text not null,
  title text not null,
  credit_hours smallint,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint subjects_code_key unique (code),
  constraint subjects_credit_hours_range check (credit_hours is null or credit_hours between 1 and 12)
);

-- teacher → subject → section
create table if not exists public.teacher_assignments (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.profiles (id) on delete cascade,
  subject_id uuid not null references public.subjects (id) on delete cascade,
  section_id uuid not null references public.sections (id) on delete cascade,
  assigned_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint teacher_assignments_unique unique (teacher_id, subject_id, section_id)
);

-- student → section
create table if not exists public.section_enrollments (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles (id) on delete cascade,
  section_id uuid not null references public.sections (id) on delete cascade,
  assigned_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint section_enrollments_unique unique (student_id, section_id)
);

-- student → subject
create table if not exists public.subject_enrollments (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles (id) on delete cascade,
  subject_id uuid not null references public.subjects (id) on delete cascade,
  assigned_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint subject_enrollments_unique unique (student_id, subject_id)
);

create index if not exists subjects_department_idx on public.subjects (department_id);
create index if not exists teacher_assignments_teacher_idx on public.teacher_assignments (teacher_id);
create index if not exists teacher_assignments_section_idx on public.teacher_assignments (section_id);
create index if not exists teacher_assignments_subject_idx on public.teacher_assignments (subject_id);
create index if not exists section_enrollments_student_idx on public.section_enrollments (student_id);
create index if not exists section_enrollments_section_idx on public.section_enrollments (section_id);
create index if not exists subject_enrollments_student_idx on public.subject_enrollments (student_id);
create index if not exists subject_enrollments_subject_idx on public.subject_enrollments (subject_id);

do $$
declare
  t text;
begin
  foreach t in array array['subjects', 'teacher_assignments', 'section_enrollments', 'subject_enrollments']
  loop
    execute format('drop trigger if exists set_%I_updated_at on public.%I', t, t);
    execute format(
      'create trigger set_%I_updated_at before update on public.%I
         for each row execute function public.set_updated_at()', t, t);
  end loop;
end $$;

-- Role integrity: these columns reference public.profiles generically, so a
-- constraint alone cannot assert "this profile is a TEACHER". Enforce it in a
-- trigger instead, checking the APPROVED role — never requested_role.
create or replace function public.assert_profile_role()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role public.app_role;
  v_id uuid;
  v_expected public.app_role := tg_argv[0]::public.app_role;
  v_column text := tg_argv[1];
begin
  execute format('select ($1).%I', v_column) into v_id using new;

  select role into v_role from public.profiles where id = v_id;

  if v_role is distinct from v_expected then
    raise exception '% must reference an approved % profile', v_column, v_expected
      using errcode = '23514';
  end if;

  return new;
end;
$$;

drop trigger if exists teacher_assignments_role_check on public.teacher_assignments;
create trigger teacher_assignments_role_check
  before insert or update on public.teacher_assignments
  for each row execute function public.assert_profile_role('TEACHER', 'teacher_id');

drop trigger if exists section_enrollments_role_check on public.section_enrollments;
create trigger section_enrollments_role_check
  before insert or update on public.section_enrollments
  for each row execute function public.assert_profile_role('STUDENT', 'student_id');

drop trigger if exists subject_enrollments_role_check on public.subject_enrollments;
create trigger subject_enrollments_role_check
  before insert or update on public.subject_enrollments
  for each row execute function public.assert_profile_role('STUDENT', 'student_id');
