-- Module 03 (Teacher) — Assessments
--
-- The Exams domain migrations 010/012 anticipated ("total_tests / active_exams
-- are deliberately NULL: the Exams module does not exist yet"). Nothing here
-- duplicates an existing concept: subjects, sections, teacher_assignments,
-- section_enrollments and subject_enrollments are reused as-is, and student
-- eligibility is derived from them rather than stored again.
--
-- THE CENTRAL INTEGRITY RULE
-- A test may only exist for a (teacher, subject, section) triple the admin has
-- actually assigned. teacher_assignments already carries
-- `unique (teacher_id, subject_id, section_id)`, so that rule is expressed as a
-- composite FOREIGN KEY rather than as a trigger or an application check — the
-- database itself refuses a test for an unassigned subject or section, no
-- matter which layer is calling.
--
-- ON DELETE RESTRICT on that key is deliberate. If an admin un-assigns a
-- teacher, the delete is refused while tests still exist rather than silently
-- destroying tests, questions, attempts and results. The admin UI surfaces
-- this as "This record is still in use and cannot be deleted."

-- ---------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------

do $$
begin
  if not exists (select 1 from pg_type where typname = 'test_status') then
    -- LIVE is NOT stored. It is a function of the clock and would otherwise
    -- need a scheduler to keep true; see public.test_effective_status().
    create type public.test_status as enum ('DRAFT', 'SCHEDULED', 'COMPLETED');
  end if;

  if not exists (select 1 from pg_type where typname = 'question_type') then
    create type public.question_type as enum ('MCQ_SINGLE', 'TRUE_FALSE');
  end if;

  if not exists (select 1 from pg_type where typname = 'attempt_status') then
    create type public.attempt_status as enum ('IN_PROGRESS', 'SUBMITTED', 'AUTO_SUBMITTED', 'ABANDONED');
  end if;
end $$;

-- ---------------------------------------------------------------------
-- tests
-- ---------------------------------------------------------------------

create table if not exists public.tests (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.profiles (id) on delete restrict,
  subject_id uuid not null references public.subjects (id) on delete restrict,
  section_id uuid not null references public.sections (id) on delete restrict,

  title text not null,
  description text,
  -- Null while the test is a draft; required to leave DRAFT (see the check).
  scheduled_at timestamptz,
  duration_minutes smallint,
  total_marks smallint not null default 0,
  status public.test_status not null default 'DRAFT',
  published_at timestamptz,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint tests_title_not_blank check (length(trim(title)) > 0),
  constraint tests_duration_range check (duration_minutes is null or duration_minutes between 1 and 600),
  constraint tests_total_marks_range check (total_marks between 0 and 1000),

  -- A published test must be fully specified. Drafts may be incomplete, which
  -- is the entire point of a draft.
  constraint tests_schedulable check (
    status = 'DRAFT'
    or (scheduled_at is not null and duration_minutes is not null and total_marks > 0)
  ),

  -- The rule that makes "teacher cannot create a test for an unassigned
  -- subject/section" structurally impossible rather than merely checked.
  constraint tests_requires_assignment
    foreign key (teacher_id, subject_id, section_id)
    references public.teacher_assignments (teacher_id, subject_id, section_id)
    on delete restrict
    deferrable initially immediate
);

comment on table public.tests is
  'Assessments authored by a teacher. The composite FK to teacher_assignments '
  'means a row can only exist for a subject+section the admin assigned to that '
  'teacher. LIVE is derived from the clock, not stored — see test_effective_status().';

create index if not exists tests_teacher_idx on public.tests (teacher_id);
create index if not exists tests_subject_idx on public.tests (subject_id);
create index if not exists tests_section_idx on public.tests (section_id);
create index if not exists tests_status_idx on public.tests (status);
create index if not exists tests_scheduled_idx on public.tests (scheduled_at);

-- ---------------------------------------------------------------------
-- test_questions / test_question_options
-- ---------------------------------------------------------------------

create table if not exists public.test_questions (
  id uuid primary key default gen_random_uuid(),
  test_id uuid not null references public.tests (id) on delete cascade,
  -- 1-based display order. Unique per test so reordering cannot produce ties.
  position smallint not null,
  prompt text not null,
  question_type public.question_type not null default 'MCQ_SINGLE',
  marks smallint not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint test_questions_prompt_not_blank check (length(trim(prompt)) > 0),
  constraint test_questions_marks_range check (marks between 1 and 100),
  constraint test_questions_position_positive check (position > 0),
  -- Deferrable: reordering swaps positions inside one transaction and would
  -- otherwise collide midway through.
  constraint test_questions_unique_position unique (test_id, position) deferrable initially deferred
);

create index if not exists test_questions_test_idx on public.test_questions (test_id, position);

create table if not exists public.test_question_options (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.test_questions (id) on delete cascade,
  position smallint not null,
  content text not null,
  is_correct boolean not null default false,
  created_at timestamptz not null default now(),

  constraint test_question_options_content_not_blank check (length(trim(content)) > 0),
  constraint test_question_options_position_range check (position between 1 and 8),
  constraint test_question_options_unique_position unique (question_id, position) deferrable initially deferred
);

create index if not exists test_question_options_question_idx
  on public.test_question_options (question_id, position);

-- Exactly one correct option per question. Enforced as a partial unique index
-- on the correct rows: a second `is_correct = true` for the same question is
-- rejected by the database, not just by the form.
create unique index if not exists test_question_options_single_correct_idx
  on public.test_question_options (question_id)
  where is_correct;

-- ---------------------------------------------------------------------
-- test_proctoring_settings
-- ---------------------------------------------------------------------
-- One row per test, created automatically. Storing the configuration per test
-- (rather than reading global settings at exam time) is what makes a live
-- session deterministic: changing defaults later cannot retroactively alter
-- how an already-scheduled test is invigilated.

create table if not exists public.test_proctoring_settings (
  test_id uuid primary key references public.tests (id) on delete cascade,

  camera_enabled boolean not null default true,
  fullscreen_enforced boolean not null default true,
  tab_monitoring boolean not null default true,
  phone_detection boolean not null default true,
  book_detection boolean not null default false,
  multiple_face_detection boolean not null default true,

  -- Violations tolerated before the attempt is flagged. 0 means "flag on the
  -- first occurrence", which is why the floor is 0 and not 1.
  tab_violation_threshold smallint not null default 3,
  phone_detection_threshold smallint not null default 2,
  book_detection_threshold smallint not null default 2,
  multiple_face_threshold smallint not null default 2,

  updated_at timestamptz not null default now(),

  constraint proctoring_tab_threshold_range check (tab_violation_threshold between 0 and 50),
  constraint proctoring_phone_threshold_range check (phone_detection_threshold between 0 and 50),
  constraint proctoring_book_threshold_range check (book_detection_threshold between 0 and 50),
  constraint proctoring_face_threshold_range check (multiple_face_threshold between 0 and 50)
);

comment on table public.test_proctoring_settings is
  'Per-test invigilation configuration. Deliberately not global: a live test '
  'must use the configuration it was published with.';

-- Every test gets a settings row immediately, so the teacher UI and the exam
-- runtime never have to cope with a missing configuration.
create or replace function public.create_default_proctoring_settings()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.test_proctoring_settings (test_id)
  values (new.id)
  on conflict (test_id) do nothing;
  return new;
end;
$$;

drop trigger if exists tests_create_proctoring_settings on public.tests;
create trigger tests_create_proctoring_settings
  after insert on public.tests
  for each row execute function public.create_default_proctoring_settings();

-- ---------------------------------------------------------------------
-- test_attempts / test_answers
-- ---------------------------------------------------------------------
-- Written by the Student module. Created here so the teacher-facing results,
-- reports and analytics read from real tables rather than a placeholder, and
-- so the foreign keys and scoring rules exist before anything writes them.

create table if not exists public.test_attempts (
  id uuid primary key default gen_random_uuid(),
  test_id uuid not null references public.tests (id) on delete cascade,
  student_id uuid not null references public.profiles (id) on delete cascade,

  started_at timestamptz not null default now(),
  submitted_at timestamptz,
  status public.attempt_status not null default 'IN_PROGRESS',

  -- Denormalised marks, written at submission. Kept alongside total_marks so a
  -- later edit to the test cannot silently rewrite history.
  score smallint,
  total_marks smallint,

  -- Running tallies fed by the proctoring runtime.
  tab_violations smallint not null default 0,
  phone_detections smallint not null default 0,
  book_detections smallint not null default 0,
  multiple_face_detections smallint not null default 0,
  flagged boolean not null default false,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint test_attempts_unique_per_student unique (test_id, student_id),
  constraint test_attempts_score_range check (score is null or score >= 0),
  constraint test_attempts_submitted_consistent check (
    (status in ('SUBMITTED', 'AUTO_SUBMITTED')) = (submitted_at is not null)
  )
);

create index if not exists test_attempts_test_idx on public.test_attempts (test_id);
create index if not exists test_attempts_student_idx on public.test_attempts (student_id);

create table if not exists public.test_answers (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null references public.test_attempts (id) on delete cascade,
  question_id uuid not null references public.test_questions (id) on delete cascade,
  selected_option_id uuid references public.test_question_options (id) on delete set null,
  is_correct boolean,
  marks_awarded smallint not null default 0,
  answered_at timestamptz not null default now(),

  constraint test_answers_unique_per_question unique (attempt_id, question_id),
  constraint test_answers_marks_non_negative check (marks_awarded >= 0)
);

create index if not exists test_answers_attempt_idx on public.test_answers (attempt_id);

-- ---------------------------------------------------------------------
-- updated_at triggers (reusing the shared function from migration 002)
-- ---------------------------------------------------------------------

do $$
declare
  t text;
begin
  foreach t in array array[
    'tests', 'test_questions', 'test_proctoring_settings', 'test_attempts'
  ]
  loop
    execute format('drop trigger if exists set_%I_updated_at on public.%I', t, t);
    execute format(
      'create trigger set_%I_updated_at before update on public.%I
         for each row execute function public.set_updated_at()', t, t);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- Derived status
-- ---------------------------------------------------------------------
-- LIVE is a window around scheduled_at, so deriving it keeps the database
-- truthful without a scheduler flipping rows on a timer. COMPLETED is returned
-- once the window has passed even if the stored status still says SCHEDULED.

create or replace function public.test_effective_status(
  p_status public.test_status,
  p_scheduled_at timestamptz,
  p_duration_minutes smallint
)
returns text
language sql
immutable
as $$
  select case
    when p_status = 'DRAFT' then 'DRAFT'
    when p_status = 'COMPLETED' then 'COMPLETED'
    when p_scheduled_at is null or p_duration_minutes is null then 'SCHEDULED'
    when now() < p_scheduled_at then 'SCHEDULED'
    when now() <= p_scheduled_at + make_interval(mins => p_duration_minutes) then 'LIVE'
    else 'COMPLETED'
  end;
$$;

grant execute on function public.test_effective_status(
  public.test_status, timestamptz, smallint
) to authenticated;
