-- Module 01 — Authentication & User Onboarding
-- Role-specific onboarding data, kept out of `profiles` to avoid a wide,
-- sparsely-populated table as more roles/fields are added later. 1:1 with
-- profiles via a shared primary key (profile_id).
--
-- ACADEMIC FIELDS NOTE (student_onboarding_profiles):
-- department/program/academic_session/semester/section are plain TEXT for
-- now because no Academic Management module exists yet in this repo, and
-- building one is explicitly out of scope for this phase. When that module
-- ships, migrate these to foreign keys (e.g. department_id references
-- departments.id) in a follow-up migration that backfills from these text
-- columns — do not silently redesign this table without a migration path.

create table if not exists public.student_onboarding_profiles (
  profile_id uuid primary key references public.profiles (id) on delete cascade,
  student_id text,
  department text,
  program text,
  academic_session text,
  semester text,
  section text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.student_onboarding_profiles is
  'Student-specific onboarding data submitted via public.submit_onboarding(). '
  'Academic fields are free text pending the future Academic Management '
  'module — see migration file header before changing this schema.';

create table if not exists public.teacher_onboarding_profiles (
  profile_id uuid primary key references public.profiles (id) on delete cascade,
  employee_id text,
  department text,
  qualification text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.teacher_onboarding_profiles is
  'Teacher-specific onboarding data submitted via public.submit_onboarding().';

drop trigger if exists set_student_onboarding_updated_at on public.student_onboarding_profiles;
create trigger set_student_onboarding_updated_at
  before update on public.student_onboarding_profiles
  for each row
  execute function public.set_updated_at();

drop trigger if exists set_teacher_onboarding_updated_at on public.teacher_onboarding_profiles;
create trigger set_teacher_onboarding_updated_at
  before update on public.teacher_onboarding_profiles
  for each row
  execute function public.set_updated_at();
