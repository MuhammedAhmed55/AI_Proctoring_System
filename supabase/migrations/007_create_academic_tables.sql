-- Module 02 (Admin) — Academic structure
-- Department → Program → (Academic Session) → Semester → Section
--
-- This is the module migration 003 anticipated: student_onboarding_profiles
-- kept department/program/academic_session/semester/section as free TEXT
-- because these tables did not exist yet. Migration 012 adds nullable FK
-- columns alongside that text — the text is NOT dropped, it stays as the
-- student's original submission for the admin to reconcile against.

create table if not exists public.departments (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  code text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint departments_code_key unique (code)
);

create table if not exists public.programs (
  id uuid primary key default gen_random_uuid(),
  department_id uuid not null references public.departments (id) on delete restrict,
  name text not null,
  code text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint programs_code_key unique (code)
);

create table if not exists public.academic_sessions (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  starts_on date,
  ends_on date,
  is_current boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint academic_sessions_name_key unique (name),
  constraint academic_sessions_date_order check (
    starts_on is null or ends_on is null or ends_on >= starts_on
  )
);

-- Only one session may be flagged current at a time.
create unique index if not exists academic_sessions_single_current_idx
  on public.academic_sessions (is_current)
  where is_current;

create table if not exists public.semesters (
  id uuid primary key default gen_random_uuid(),
  program_id uuid not null references public.programs (id) on delete cascade,
  academic_session_id uuid not null references public.academic_sessions (id) on delete restrict,
  number smallint not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint semesters_number_range check (number between 1 and 12),
  constraint semesters_unique_per_program_session unique (program_id, academic_session_id, number)
);

create table if not exists public.sections (
  id uuid primary key default gen_random_uuid(),
  semester_id uuid not null references public.semesters (id) on delete cascade,
  name text not null,
  capacity smallint,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint sections_capacity_positive check (capacity is null or capacity > 0),
  constraint sections_unique_per_semester unique (semester_id, name)
);

create index if not exists programs_department_idx on public.programs (department_id);
create index if not exists semesters_program_idx on public.semesters (program_id);
create index if not exists semesters_session_idx on public.semesters (academic_session_id);
create index if not exists sections_semester_idx on public.sections (semester_id);

-- Reuse the shared trigger function from 002.
do $$
declare
  t text;
begin
  foreach t in array array['departments', 'programs', 'academic_sessions', 'semesters', 'sections']
  loop
    execute format('drop trigger if exists set_%I_updated_at on public.%I', t, t);
    execute format(
      'create trigger set_%I_updated_at before update on public.%I
         for each row execute function public.set_updated_at()', t, t);
  end loop;
end $$;
