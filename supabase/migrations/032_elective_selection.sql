-- Module 04 (Student) — Choosing electives (Phase 5b)
--
-- RUN THIS AFTER 031.
--
-- WHAT THIS ADDS
--
-- Migration 031 gave the curriculum a rule ("choose 1 of these 2") and the
-- admin a way to write it. This is the half that acts on it: the registration
-- window, and the one function a student calls to record their choice.
--
-- THE LOCK RULE, AS AGREED
--
--   A student may add or drop an elective while the registration window is
--   open, OR until the first test for that subject is published — whichever
--   happens first.
--
-- Both halves are enforced here, and the second is deliberately per-SUBJECT
-- rather than per-student: a published test locks that subject alone, so a
-- student whose Database Systems midterm is scheduled can still change an
-- unrelated elective. Locking everything on the first published test anywhere
-- would punish them for someone else's timetable.
--
-- A CLOSED WINDOW IS THE DEFAULT
--
-- A session with no elective_windows row is CLOSED, not open. Applying this
-- migration must not silently throw registration open for every student in the
-- system; an admin opens it deliberately, by creating a window. The read
-- function says so in words so the student UI can explain the state rather
-- than showing a dead button.
--
-- WHAT THIS DOES NOT DO
--
--   - No student UI. That is 5c.
--   - No capacity limits on an elective. That belongs with section allocation
--     (Phase 6) where capacity is modelled properly, not bolted on here.
--   - subject_enrollments keeps its shape. This function writes rows into it
--     exactly like enroll_student_in_section() does, and touches ONLY grouped
--     elective rows — a student's core enrolments are never read, moved or
--     deleted by anything below.

-- ---------------------------------------------------------------------
-- 1. The registration window
-- ---------------------------------------------------------------------

create table if not exists public.elective_windows (
  id uuid primary key default gen_random_uuid(),

  -- Per academic SESSION, because registration is a property of the term, not
  -- of a programme or a section. One window per session: a university opens
  -- registration once, for everyone.
  academic_session_id uuid not null references public.academic_sessions (id) on delete cascade,

  opens_at timestamptz not null,
  closes_at timestamptz not null,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint elective_windows_order check (closes_at > opens_at),
  constraint elective_windows_one_per_session unique (academic_session_id)
);

comment on table public.elective_windows is
  'When students may choose electives, per academic session. A session with no '
  'row here is CLOSED — registration is opened deliberately, never by default.';

create index if not exists elective_windows_session_idx
  on public.elective_windows (academic_session_id);

drop trigger if exists set_elective_windows_updated_at on public.elective_windows;
create trigger set_elective_windows_updated_at
  before update on public.elective_windows
  for each row execute function public.set_updated_at();

alter table public.elective_windows enable row level security;
grant select on public.elective_windows to authenticated;
grant insert, update, delete on public.elective_windows to authenticated;

-- Readable by everyone signed in: a student has to be able to see why
-- registration is shut, and when it opens.
drop policy if exists elective_windows_select_all on public.elective_windows;
create policy elective_windows_select_all on public.elective_windows
  for select to authenticated using (true);

drop policy if exists elective_windows_write_admin on public.elective_windows;
create policy elective_windows_write_admin on public.elective_windows
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop trigger if exists audit_elective_windows on public.elective_windows;
create trigger audit_elective_windows
  after insert or update or delete on public.elective_windows
  for each row execute function public.audit_row_change('elective_windows');

-- ---------------------------------------------------------------------
-- 2. Helpers
-- ---------------------------------------------------------------------

/**
 * Is elective registration open for this session, and what should be said
 * about it if not.
 *
 * Returns the state rather than a bare boolean so the caller can distinguish
 * "not opened yet" from "already finished" from "never configured" — three
 * different sentences for the student, and one of them is the admin's problem
 * rather than theirs.
 */
create or replace function public.elective_window_state(p_session_id uuid)
returns jsonb
language sql
security definer
set search_path = public
stable
as $$
  select coalesce(
    (
      select jsonb_build_object(
        'state', case
          when now() < w.opens_at then 'NOT_YET_OPEN'
          when now() > w.closes_at then 'CLOSED'
          else 'OPEN'
        end,
        'opens_at', w.opens_at,
        'closes_at', w.closes_at,
        'is_open', now() between w.opens_at and w.closes_at
      )
      from public.elective_windows w
      where w.academic_session_id = p_session_id
    ),
    -- No window configured. Closed, and honestly labelled as unset so the UI
    -- can say "your university has not opened registration" instead of
    -- inventing a deadline.
    jsonb_build_object('state', 'NOT_CONFIGURED', 'opens_at', null,
                       'closes_at', null, 'is_open', false)
  );
$$;

grant execute on function public.elective_window_state(uuid) to authenticated;

/**
 * Has a test been published for this subject, to this section?
 *
 * The second half of the lock rule. DRAFT does not count — a teacher drafting
 * a paper has not committed to anything, and locking a student out of changing
 * their mind because of an unpublished draft they cannot see would be
 * unexplainable.
 */
create or replace function public.elective_subject_locked(
  p_subject_id uuid,
  p_section_id uuid
)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from public.tests t
    where t.subject_id = p_subject_id
      and t.section_id = p_section_id
      and t.status <> 'DRAFT'
  );
$$;

grant execute on function public.elective_subject_locked(uuid, uuid) to authenticated;

/**
 * The windows, each with its state already worked out.
 *
 * Exists so the admin UI never computes OPEN/CLOSED itself. That definition
 * lives in elective_window_state() and is what student_select_electives()
 * actually enforces; a second copy in TypeScript could drift from it and show
 * an admin "Open" for a window the database is refusing. Deriving it here is
 * the same argument test_effective_status() makes about LIVE.
 */
create or replace function public.admin_list_elective_windows()
returns table (
  id uuid,
  academic_session_id uuid,
  opens_at timestamptz,
  closes_at timestamptz,
  state text,
  created_at timestamptz,
  updated_at timestamptz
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
  select w.id, w.academic_session_id, w.opens_at, w.closes_at,
         public.elective_window_state(w.academic_session_id) ->> 'state',
         w.created_at, w.updated_at
  from public.elective_windows w
  order by w.opens_at desc;
end;
$$;

grant execute on function public.admin_list_elective_windows() to authenticated;

/**
 * The caller's single active section, or an exception explaining why there
 * isn't one.
 *
 * Shared by both student functions below so they cannot disagree about which
 * section a student belongs to. A student in two sections is refused rather
 * than guessed at: choosing the wrong one would file their electives against a
 * curriculum they do not study. section_enrollments has no status column until
 * Phase 3, so "active" cannot yet mean anything cleverer than "the only one".
 */
create or replace function public.student_current_section()
returns uuid
language plpgsql
security definer
set search_path = public
stable
as $$
declare
  v_student uuid := public.assert_student();
  v_count int;
  v_section uuid;
begin
  -- array_agg rather than min(): Postgres has no min() for uuid, and the
  -- count is needed in the same pass to tell "none" from "more than one".
  select count(*), (array_agg(se.section_id))[1] into v_count, v_section
  from public.section_enrollments se
  where se.student_id = v_student;

  if v_count = 0 then
    raise exception 'You have not been placed in a section yet'
      using errcode = '55000';
  end if;
  if v_count > 1 then
    raise exception 'You are enrolled in more than one section; ask an administrator to correct this'
      using errcode = '55000';
  end if;

  return v_section;
end;
$$;

grant execute on function public.student_current_section() to authenticated;

-- ---------------------------------------------------------------------
-- 3. What the student may choose from
-- ---------------------------------------------------------------------

/**
 * Every elective group in the caller's own curriculum, the subjects in each,
 * what they currently hold, and whether each one can still be changed.
 *
 * Scoped to auth.uid() throughout — no student id is accepted, so this cannot
 * be pointed at anyone else. SECURITY DEFINER because it reads tests and
 * subjects a student has no direct policy for; it returns only their own
 * curriculum, never another section's.
 *
 * Ungrouped electives are excluded on purpose. An elective with no group has
 * no rule attached, so there is nothing to validate a choice against — the
 * admin has to group it first. Offering it here would let a student take a
 * subject no rule governs.
 */
create or replace function public.student_elective_options()
returns jsonb
language plpgsql
security definer
set search_path = public
stable
as $$
declare
  v_student uuid := public.assert_student();
  v_section uuid := public.student_current_section();
  v_program uuid;
  v_semester smallint;
  v_session uuid;
  v_window jsonb;
  v_groups jsonb;
begin
  select sem.program_id, sem.number, sem.academic_session_id
    into v_program, v_semester, v_session
  from public.sections sec
  join public.semesters sem on sem.id = sec.semester_id
  where sec.id = v_section;

  v_window := public.elective_window_state(v_session);

  select coalesce(jsonb_agg(g order by g.name), '[]'::jsonb) into v_groups
  from (
    select
      eg.id,
      eg.name,
      eg.choose_min,
      eg.choose_max,
      (
        select coalesce(jsonb_agg(
          jsonb_build_object(
            'subject_id', s.id,
            'code', s.code,
            'title', s.title,
            'credit_hours', s.credit_hours,
            'selected', exists (
              select 1 from public.subject_enrollments sue
              where sue.student_id = v_student and sue.subject_id = s.id
            ),
            -- Per subject, not per student: a published test locks this one
            -- choice, and leaves every other elective changeable.
            'locked', public.elective_subject_locked(s.id, v_section)
          ) order by s.code
        ), '[]'::jsonb)
        from public.program_curriculum pc
        join public.subjects s on s.id = pc.subject_id
        where pc.elective_group_id = eg.id
      ) as subjects
    from public.elective_groups eg
    where eg.program_id = v_program
      and eg.semester_number = v_semester
  ) g;

  return jsonb_build_object(
    'section_id', v_section,
    'program_id', v_program,
    'semester_number', v_semester,
    'academic_session_id', v_session,
    'window', v_window,
    'groups', v_groups
  );
end;
$$;

grant execute on function public.student_elective_options() to authenticated;

-- ---------------------------------------------------------------------
-- 4. Recording the choice
-- ---------------------------------------------------------------------

/**
 * Set the caller's electives to exactly p_subject_ids.
 *
 * DESIRED STATE, not operations — the same contract as
 * admin_save_semester_curriculum(). The client sends the complete set it wants
 * to end up with, this function works out the difference, and re-submitting an
 * identical set changes nothing. A double-tapped Confirm button cannot
 * double-enrol or half-drop anyone.
 *
 * NO STUDENT ID ARGUMENT. Scoped to auth.uid() exactly like
 * submit_onboarding(), so there is no parameter through which one student
 * could register another. Everything else is validated server-side because
 * none of it can be trusted from a browser:
 *
 *   1. the caller is an APPROVED student with exactly one section
 *   2. the registration window for their session is open
 *   3. every subject is an elective IN THEIR OWN curriculum, and grouped
 *   4. every group's choose_min..choose_max is satisfied
 *   5. no subject being added or dropped is already locked by a published test
 *
 * Only grouped elective rows are ever written. Core enrolments are not read,
 * not counted, and not deletable through this path.
 */
create or replace function public.student_select_electives(p_subject_ids uuid[])
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_student uuid := public.assert_student();
  v_section uuid := public.student_current_section();
  v_program uuid;
  v_semester smallint;
  v_session uuid;
  v_window jsonb;
  v_desired uuid[] := coalesce(p_subject_ids, array[]::uuid[]);
  v_current uuid[];
  v_bad text;
  v_group record;
  v_chosen int;
  v_added int := 0;
  v_removed int := 0;
begin
  -- An empty array means "I choose nothing", which is valid only if every
  -- group allows it. NULL means the client forgot, and is normalised above
  -- rather than being treated as a request to drop everything.

  select sem.program_id, sem.number, sem.academic_session_id
    into v_program, v_semester, v_session
  from public.sections sec
  join public.semesters sem on sem.id = sec.semester_id
  where sec.id = v_section;

  -- ---- 2. window ----------------------------------------------------
  v_window := public.elective_window_state(v_session);
  if not (v_window ->> 'is_open')::boolean then
    raise exception 'Elective registration is not open (%)', v_window ->> 'state'
      using errcode = '55000';
  end if;

  -- ---- duplicates ---------------------------------------------------
  if (select count(*) from unnest(v_desired)) <>
     (select count(distinct x) from unnest(v_desired) as x) then
    raise exception 'The same subject was chosen more than once' using errcode = '22023';
  end if;

  -- ---- 3. every subject must be a GROUPED elective in THEIR curriculum
  select string_agg(x::text, ', ') into v_bad
  from unnest(v_desired) as x
  where not exists (
    select 1
    from public.program_curriculum pc
    join public.elective_groups eg on eg.id = pc.elective_group_id
    where pc.subject_id = x
      and pc.program_id = v_program
      and pc.semester_number = v_semester
      and pc.is_elective
      and eg.program_id = v_program
      and eg.semester_number = v_semester
  );

  if v_bad is not null then
    raise exception 'Not an elective you may choose: %', v_bad using errcode = '22023';
  end if;

  -- ---- 4. every group's rule must hold ------------------------------
  -- Checked across ALL the student's groups, not only the ones they picked
  -- from, so "choose 1 of 2" cannot be satisfied by choosing none.
  for v_group in
    select eg.id, eg.name, eg.choose_min, eg.choose_max
    from public.elective_groups eg
    where eg.program_id = v_program and eg.semester_number = v_semester
  loop
    select count(*)::int into v_chosen
    from unnest(v_desired) as x
    join public.program_curriculum pc
      on pc.subject_id = x and pc.elective_group_id = v_group.id;

    if v_chosen < v_group.choose_min then
      raise exception 'Choose at least % from "%" (you chose %)',
        v_group.choose_min, v_group.name, v_chosen using errcode = '22023';
    end if;
    if v_chosen > v_group.choose_max then
      raise exception 'Choose at most % from "%" (you chose %)',
        v_group.choose_max, v_group.name, v_chosen using errcode = '22023';
    end if;
  end loop;

  -- ---- 5. the lock rule ---------------------------------------------
  -- "What the student currently holds" means GROUPED electives of THIS
  -- curriculum, and nothing else. Core subjects never match this shape, so
  -- they are outside every statement below and cannot be dropped by this
  -- function however it is called.
  --
  -- Recomputed inline each time rather than staged in a temporary table: a
  -- temp table would survive a second call inside the same transaction and mix
  -- two students' worth of state together.
  v_current := array(
    select sue.subject_id
    from public.subject_enrollments sue
    join public.program_curriculum pc
      on pc.subject_id = sue.subject_id
     and pc.program_id = v_program
     and pc.semester_number = v_semester
     and pc.is_elective
     and pc.elective_group_id is not null
    where sue.student_id = v_student
  );

  select string_agg(s.code, ', ') into v_bad
  from public.subjects s
  where s.id in (
    -- being added
    select x from unnest(v_desired) as x where not (x = any(v_current))
    union
    -- being dropped
    select c from unnest(v_current) as c where not (c = any(v_desired))
  )
  and public.elective_subject_locked(s.id, v_section);

  if v_bad is not null then
    raise exception 'A test has already been published for %, so it can no longer be changed', v_bad
      using errcode = '55000';
  end if;

  -- ---- apply --------------------------------------------------------

  -- Bounded by v_current, so the only rows this can delete are grouped
  -- electives of the student's own curriculum.
  with dropped as (
    delete from public.subject_enrollments sue
    where sue.student_id = v_student
      and sue.subject_id = any(v_current)
      and not (sue.subject_id = any(v_desired))
    returning 1
  )
  select count(*)::int into v_removed from dropped;

  with gained as (
    insert into public.subject_enrollments (student_id, subject_id, assigned_by)
    select v_student, x, v_student
    from unnest(v_desired) as x
    where not (x = any(v_current))
    on conflict (student_id, subject_id) do nothing
    returning 1
  )
  select count(*)::int into v_added from gained;

  return jsonb_build_object(
    'added', v_added,
    'dropped', v_removed,
    'total_electives', (select count(*) from unnest(v_desired))
  );
end;
$$;

revoke all on function public.student_select_electives(uuid[]) from public, anon;
grant execute on function public.student_select_electives(uuid[]) to authenticated;

comment on function public.student_select_electives(uuid[]) is
  'Sets the caller''s electives to exactly the supplied set. Scoped to '
  'auth.uid() — no student id is accepted. Enforces the window, the group '
  'rules, and the per-subject lock once a test is published.';

-- ---------------------------------------------------------------------
-- Verification
-- ---------------------------------------------------------------------
-- Unguarded: a migration in the SQL editor has no auth.uid(), so calling any
-- assert_student() path here would end the script with "Not authenticated".

select 'elective_windows table' as check,
       (select count(*) from information_schema.tables
        where table_schema = 'public' and table_name = 'elective_windows')::text as value
union all
select 'student_select_electives',
       (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public' and p.proname = 'student_select_electives')::text
union all
select 'student_elective_options',
       (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public' and p.proname = 'student_elective_options')::text
union all
select 'sessions with registration open right now',
       (select count(*) from public.elective_windows
        where now() between opens_at and closes_at)::text
union all
select 'grouped electives students could choose from',
       (select count(*) from public.program_curriculum
        where is_elective and elective_group_id is not null)::text;
