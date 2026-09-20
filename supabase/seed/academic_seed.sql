-- ====================================================================
-- ProctorAI — Academic seed data
-- ====================================================================
-- Paste this whole file into Supabase → SQL Editor and run it.
--
-- PREREQUISITES
--   Migrations 001–014 have been applied.
--
-- WHAT THIS DOES
--   Creates a realistic academic structure — departments, programs,
--   sessions, semesters, sections and subjects — using the existing tables,
--   columns and constraints. Nothing here invents schema.
--
-- WHAT THIS DELIBERATELY DOES NOT DO
--   It does not create authentication users. profiles.id is a foreign key to
--   auth.users, and passwords are hashed by Supabase Auth — inserting into
--   auth.users by hand produces accounts that cannot sign in and can break
--   the Auth service. So:
--
--     * Section 1–5 below is pure structure and always runs.
--     * Section 6–8 attaches teachers and students to that structure, but
--       only for accounts that ALREADY EXIST as approved users. Create those
--       through Admin → Users → "Add user" (or self-registration + approval)
--       and then re-run this script — it is idempotent, so re-running only
--       fills in what is newly possible.
--
--   If no approved teachers/students exist yet the script still succeeds and
--   tells you what it skipped.
--
-- SAFE TO RE-RUN
--   Every insert is guarded by the table's own unique constraint via
--   ON CONFLICT DO NOTHING, or by an explicit existence check. Running it
--   twice creates no duplicates.
--
-- A NOTE ON THE AUDIT LOG
--   The audit triggers from migration 012 fire for these inserts. Run from
--   the SQL Editor there is no auth.uid(), so those entries are attributed to
--   "System" rather than to an administrator. That is expected.
-- ====================================================================

-- --------------------------------------------------------------------
-- 1. Departments
-- --------------------------------------------------------------------
-- `code` is unique, so it is the natural idempotency key.

insert into public.departments (name, code) values
  ('Computer Science',       'CS'),
  ('Software Engineering',   'SE'),
  ('Information Technology', 'IT'),
  ('Electrical Engineering', 'EE'),
  -- The service department every engineering faculty has: it owns the maths,
  -- physics and general-education courses the other four all teach from, so
  -- those subjects are not misfiled under Computer Science.
  ('Humanities and Basic Sciences', 'HS')
on conflict (code) do nothing;

-- --------------------------------------------------------------------
-- 2. Programs
-- --------------------------------------------------------------------
-- department_id is resolved from the department code rather than hardcoded,
-- so this works no matter what UUIDs section 1 generated.

insert into public.programs (department_id, name, code)
select d.id, v.name, v.code
from (values
  ('BS Computer Science',       'BSCS', 'CS'),
  ('BS Software Engineering',   'BSSE', 'SE'),
  ('BS Information Technology', 'BSIT', 'IT'),
  ('BS Electrical Engineering', 'BSEE', 'EE')
) as v(name, code, dept_code)
join public.departments d on d.code = v.dept_code
on conflict (code) do nothing;

-- --------------------------------------------------------------------
-- 3. Academic sessions
-- --------------------------------------------------------------------
-- `name` is unique. Note the partial unique index
-- academic_sessions_single_current_idx: at most one row may have
-- is_current = true, so the flag is cleared before the current one is set.

insert into public.academic_sessions (name, starts_on, ends_on, is_current) values
  ('2024-2025', date '2024-09-01', date '2025-06-30', false),
  ('2025-2026', date '2025-09-01', date '2026-06-30', false)
on conflict (name) do nothing;

update public.academic_sessions set is_current = false where is_current;
update public.academic_sessions set is_current = true  where name = '2025-2026';

-- --------------------------------------------------------------------
-- 4. Semesters
-- --------------------------------------------------------------------
-- Semesters 1–8 of every program, for the current session.
-- Unique on (program_id, academic_session_id, number).

insert into public.semesters (program_id, academic_session_id, number)
select p.id, s.id, n
from public.programs p
cross join generate_series(1, 8) as n
join public.academic_sessions s on s.name = '2025-2026'
on conflict (program_id, academic_session_id, number) do nothing;

-- --------------------------------------------------------------------
-- 5. Sections and subjects
-- --------------------------------------------------------------------
-- Two sections (A and B) for the 1st and 3rd semester of each program —
-- enough to exercise the UI without producing an unreadable list.
-- Unique on (semester_id, name).

insert into public.sections (semester_id, name, capacity)
select sem.id, v.name, v.capacity
from public.semesters sem
join public.academic_sessions s
  on s.id = sem.academic_session_id and s.name = '2025-2026'
cross join (values ('A', 40), ('B', 35)) as v(name, capacity)
where sem.number in (1, 3)
on conflict (semester_id, name) do nothing;

-- Subjects. `code` is unique; credit_hours must be between 1 and 12.
--
-- A full four-year catalogue rather than a token handful, because the
-- curriculum below maps real degree plans onto it and a thin list would make
-- every semester look identical. Codes follow the usual convention: the first
-- digit is the year the course is normally taken.

insert into public.subjects (department_id, code, title, credit_hours)
select d.id, v.code, v.title, v.credit_hours
from (values
  -- Computer Science
  ('CS101', 'Programming Fundamentals',                  'CS', 4),
  ('CS102', 'Introduction to Computing',                 'CS', 3),
  ('CS201', 'Object Oriented Programming',               'CS', 4),
  ('CS202', 'Data Structures and Algorithms',            'CS', 4),
  ('CS301', 'Design and Analysis of Algorithms',         'CS', 3),
  ('CS302', 'Computer Organization and Assembly Language','CS', 4),
  ('CS310', 'Operating Systems',                         'CS', 3),
  ('CS320', 'Database Systems',                          'CS', 4),
  ('CS321', 'Advanced Database Management Systems',      'CS', 3),
  ('CS330', 'Computer Networks',                         'CS', 3),
  ('CS340', 'Theory of Automata',                        'CS', 3),
  ('CS350', 'Artificial Intelligence',                   'CS', 3),
  ('CS401', 'Compiler Construction',                     'CS', 3),
  ('CS410', 'Machine Learning',                          'CS', 3),
  ('CS420', 'Computer Graphics',                         'CS', 3),
  ('CS430', 'Parallel and Distributed Computing',        'CS', 3),
  ('CS440', 'Information Security',                      'CS', 3),
  ('CS450', 'Data Science and Analytics',                'CS', 3),
  ('CS490', 'Final Year Project I',                      'CS', 3),
  ('CS491', 'Final Year Project II',                     'CS', 3),

  -- Software Engineering
  ('SE201', 'Software Engineering',                      'SE', 3),
  ('SE301', 'Software Requirements Engineering',         'SE', 3),
  ('SE302', 'Software Design and Architecture',          'SE', 3),
  ('SE310', 'Web Engineering',                           'SE', 3),
  ('SE320', 'Human Computer Interaction',                'SE', 3),
  ('SE401', 'Software Quality Assurance',                'SE', 3),
  ('SE410', 'Software Project Management',               'SE', 3),
  ('SE420', 'Mobile Application Development',            'SE', 3),

  -- Information Technology
  ('IT201', 'Data Communication',                        'IT', 3),
  ('IT301', 'System and Network Administration',         'IT', 3),
  ('IT310', 'Cloud Computing',                           'IT', 3),
  ('IT320', 'Web Technologies',                          'IT', 3),
  ('IT401', 'Information Security Management',           'IT', 3),

  -- Electrical Engineering
  ('EE101', 'Circuit Analysis',                          'EE', 4),
  ('EE201', 'Electronics',                               'EE', 4),
  ('EE210', 'Digital Logic Design',                      'EE', 3),
  ('EE301', 'Signals and Systems',                       'EE', 3),
  ('EE310', 'Microprocessor and Interfacing',            'EE', 3),
  ('EE401', 'Control Systems',                           'EE', 3),

  -- Mathematics and basic sciences
  ('MT101', 'Calculus and Analytical Geometry',          'HS', 3),
  ('MT201', 'Linear Algebra',                            'HS', 3),
  ('MT202', 'Probability and Statistics',                'HS', 3),
  ('MT210', 'Discrete Structures',                       'HS', 3),
  ('MT301', 'Numerical Computing',                       'HS', 3),
  ('PH101', 'Applied Physics',                           'HS', 3),

  -- General education
  ('HS101', 'English Composition and Comprehension',     'HS', 3),
  ('HS102', 'Islamic Studies',                           'HS', 2),
  ('HS103', 'Pakistan Studies',                          'HS', 2),
  ('HS201', 'Communication and Presentation Skills',     'HS', 3),
  ('HS202', 'Technical and Business Writing',            'HS', 3),
  ('HS301', 'Professional Practices',                    'HS', 2),
  ('HS310', 'Entrepreneurship',                          'HS', 2)
) as v(code, title, dept_code, credit_hours)
join public.departments d on d.code = v.dept_code
on conflict (code) do nothing;

-- --------------------------------------------------------------------
-- 5b. Curriculum  (migration 027)
-- --------------------------------------------------------------------
-- The degree plan: which subjects each programme teaches in each semester.
-- This is what makes placement automatic — enrolling a student in a section
-- derives their subject enrolments from these rows, instead of an admin
-- entering one row per student per subject.
--
-- Keyed on the semester NUMBER, so one entry serves every session and nothing
-- is re-entered when a new term begins.
--
-- Marked elective where a real plan offers a choice, so the "core subjects are
-- enrolled, electives are not" rule is exercised by the seed rather than only
-- being described in a comment. A semester's core load is 4-5 subjects, which
-- is what a normal timetable looks like.

insert into public.program_curriculum (program_id, semester_number, subject_id, is_elective)
select p.id, v.semester_number, sub.id, v.is_elective
from (values
  -- ---------------- BS Computer Science ----------------
  ('BSCS', 1, 'CS101', false), ('BSCS', 1, 'CS102', false), ('BSCS', 1, 'MT101', false),
  ('BSCS', 1, 'PH101', false), ('BSCS', 1, 'HS101', false),

  ('BSCS', 2, 'CS201', false), ('BSCS', 2, 'MT210', false), ('BSCS', 2, 'MT201', false),
  ('BSCS', 2, 'HS102', false), ('BSCS', 2, 'HS201', false),

  ('BSCS', 3, 'CS202', false), ('BSCS', 3, 'CS320', false), ('BSCS', 3, 'EE210', false),
  ('BSCS', 3, 'MT202', false), ('BSCS', 3, 'HS103', false),

  ('BSCS', 4, 'CS301', false), ('BSCS', 4, 'CS302', false), ('BSCS', 4, 'CS310', false),
  ('BSCS', 4, 'SE201', false), ('BSCS', 4, 'HS202', false),

  ('BSCS', 5, 'CS330', false), ('BSCS', 5, 'CS340', false), ('BSCS', 5, 'CS350', false),
  ('BSCS', 5, 'SE302', false), ('BSCS', 5, 'MT301', false),

  ('BSCS', 6, 'CS401', false), ('BSCS', 6, 'CS440', false), ('BSCS', 6, 'SE310', false),
  ('BSCS', 6, 'CS410', true),  ('BSCS', 6, 'CS420', true),

  ('BSCS', 7, 'CS490', false), ('BSCS', 7, 'CS430', false), ('BSCS', 7, 'SE410', false),
  ('BSCS', 7, 'CS450', true),  ('BSCS', 7, 'SE420', true),

  ('BSCS', 8, 'CS491', false), ('BSCS', 8, 'HS301', false),
  ('BSCS', 8, 'IT310', true),  ('BSCS', 8, 'HS310', true),

  -- ---------------- BS Software Engineering ----------------
  ('BSSE', 1, 'CS101', false), ('BSSE', 1, 'CS102', false), ('BSSE', 1, 'MT101', false),
  ('BSSE', 1, 'PH101', false), ('BSSE', 1, 'HS101', false),

  ('BSSE', 2, 'CS201', false), ('BSSE', 2, 'MT210', false), ('BSSE', 2, 'MT201', false),
  ('BSSE', 2, 'HS102', false), ('BSSE', 2, 'HS201', false),

  ('BSSE', 3, 'CS202', false), ('BSSE', 3, 'SE201', false), ('BSSE', 3, 'CS320', false),
  ('BSSE', 3, 'MT202', false), ('BSSE', 3, 'HS103', false),

  ('BSSE', 4, 'SE301', false), ('BSSE', 4, 'SE302', false), ('BSSE', 4, 'CS310', false),
  ('BSSE', 4, 'CS301', false), ('BSSE', 4, 'HS202', false),

  ('BSSE', 5, 'SE310', false), ('BSSE', 5, 'SE320', false), ('BSSE', 5, 'CS330', false),
  ('BSSE', 5, 'CS350', false), ('BSSE', 5, 'MT301', false),

  ('BSSE', 6, 'SE401', false), ('BSSE', 6, 'SE410', false), ('BSSE', 6, 'CS440', false),
  ('BSSE', 6, 'SE420', true),  ('BSSE', 6, 'IT320', true),

  ('BSSE', 7, 'CS490', false), ('BSSE', 7, 'CS430', false), ('BSSE', 7, 'CS321', true),

  ('BSSE', 8, 'CS491', false), ('BSSE', 8, 'HS301', false), ('BSSE', 8, 'HS310', true),

  -- ---------------- BS Information Technology ----------------
  ('BSIT', 1, 'CS101', false), ('BSIT', 1, 'CS102', false), ('BSIT', 1, 'MT101', false),
  ('BSIT', 1, 'HS101', false),

  ('BSIT', 2, 'CS201', false), ('BSIT', 2, 'MT210', false), ('BSIT', 2, 'HS102', false),
  ('BSIT', 2, 'HS201', false),

  ('BSIT', 3, 'CS202', false), ('BSIT', 3, 'IT201', false), ('BSIT', 3, 'CS320', false),
  ('BSIT', 3, 'HS103', false),

  ('BSIT', 4, 'CS310', false), ('BSIT', 4, 'IT301', false), ('BSIT', 4, 'CS330', false),
  ('BSIT', 4, 'IT320', false),

  ('BSIT', 5, 'IT310', false), ('BSIT', 5, 'CS440', false), ('BSIT', 5, 'SE310', false),
  ('BSIT', 5, 'HS202', false),

  ('BSIT', 6, 'IT401', false), ('BSIT', 6, 'SE201', false), ('BSIT', 6, 'CS321', false),
  ('BSIT', 6, 'CS350', true),

  -- ---------------- BS Electrical Engineering ----------------
  ('BSEE', 1, 'EE101', false), ('BSEE', 1, 'MT101', false), ('BSEE', 1, 'PH101', false),
  ('BSEE', 1, 'HS101', false),

  ('BSEE', 2, 'EE201', false), ('BSEE', 2, 'MT201', false), ('BSEE', 2, 'CS101', false),
  ('BSEE', 2, 'HS102', false),

  ('BSEE', 3, 'EE210', false), ('BSEE', 3, 'EE301', false), ('BSEE', 3, 'MT202', false),
  ('BSEE', 3, 'HS103', false),

  ('BSEE', 4, 'EE310', false), ('BSEE', 4, 'EE401', false), ('BSEE', 4, 'CS201', false),
  ('BSEE', 4, 'HS202', false)
) as v(program_code, semester_number, subject_code, is_elective)
join public.programs p on p.code = v.program_code
join public.subjects sub on sub.code = v.subject_code
on conflict (program_id, semester_number, subject_id) do nothing;


-- ====================================================================
-- 6–8. Attaching real users
-- ====================================================================
-- Everything below depends on accounts that already exist and are APPROVED.
-- The role-integrity triggers from migration 008 enforce this: a
-- teacher_assignment must reference a profile whose APPROVED role is
-- TEACHER, and an enrollment a profile whose role is STUDENT. That is why
-- these rows cannot be seeded before the users exist.

do $$
declare
  v_admin        uuid;
  v_teachers     uuid[];
  v_students     uuid[];
  v_teacher      uuid;
  v_student      uuid;
  v_dept         uuid;
  v_subject      uuid;
  v_section      uuid;
  v_session      uuid;
  v_program      uuid;
  v_dept_name    text;
  v_program_name text;
  v_session_name text;
  v_section_name text;
  v_semester_no  text;
  v_sections     uuid[];
  v_i            int;
begin
  select id into v_admin
  from public.profiles
  where role = 'ADMIN' and status = 'APPROVED'
  order by created_at
  limit 1;

  select array_agg(id order by created_at) into v_teachers
  from public.profiles
  where role = 'TEACHER' and status = 'APPROVED';

  select array_agg(id order by created_at) into v_students
  from public.profiles
  where role = 'STUDENT' and status = 'APPROVED';

  select id into v_session from public.academic_sessions where name = '2025-2026';
  select name into v_session_name from public.academic_sessions where id = v_session;

  select array_agg(sec.id order by p.code, sem.number, sec.name) into v_sections
  from public.sections sec
  join public.semesters sem on sem.id = sec.semester_id
  join public.programs p on p.id = sem.program_id
  where sem.academic_session_id = v_session;

  -- ------------------------------------------------------------------
  -- 6. Teacher assignments  (teacher -> subject -> section)
  -- ------------------------------------------------------------------
  if v_teachers is null then
    raise notice 'No approved TEACHER accounts found — skipping teacher assignments.';
  else
    foreach v_teacher in array v_teachers loop
      -- Prefer the teacher's own department when one is recorded, so the
      -- result stays internally consistent (Teacher -> Department -> Subject).
      select department_id into v_dept
      from public.teacher_onboarding_profiles
      where profile_id = v_teacher;

      -- Sections FIRST, then subjects from that section's own curriculum.
      --
      -- The previous order picked any two subjects the department owned and
      -- attached them to any two sections, which produced assignments a
      -- timetable could not contain: a teacher assigned CS101 to a third-
      -- semester section that does not study CS101. A test on that pairing has
      -- zero eligible students, because eligibility is section AND subject —
      -- so the seed looked populated while every exam reached nobody.
      for v_section in
        select sec.id
        from public.sections sec
        join public.semesters sem on sem.id = sec.semester_id
        join public.programs p on p.id = sem.program_id
        where sem.academic_session_id = v_session
          and (v_dept is null or p.department_id = v_dept)
        order by p.code, sem.number, sec.name
        limit 2
      loop
        for v_subject in
          select c.subject_id
          from public.section_curriculum(v_section) c
          where not c.is_elective
          limit 2
        loop
          insert into public.teacher_assignments (teacher_id, subject_id, section_id, assigned_by)
          values (v_teacher, v_subject, v_section, v_admin)
          on conflict (teacher_id, subject_id, section_id) do nothing;
        end loop;
      end loop;
    end loop;
    raise notice 'Teacher assignments processed for % teacher(s).', array_length(v_teachers, 1);
  end if;

  -- ------------------------------------------------------------------
  -- 7. Student placement  (student -> section, and the onboarding FKs)
  -- 8. Student subject enrollment
  -- ------------------------------------------------------------------
  if v_students is null then
    raise notice 'No approved STUDENT accounts found — skipping enrollments.';
  elsif v_sections is null then
    raise notice 'No sections exist — skipping enrollments.';
  else
    v_i := 0;
    foreach v_student in array v_students loop
      -- Spread students across the available sections rather than piling
      -- them all into the first one.
      v_section := v_sections[(v_i % array_length(v_sections, 1)) + 1];
      v_i := v_i + 1;

      select p.id, p.department_id, p.name, d.name, sec.name, sem.number::text
        into v_program, v_dept, v_program_name, v_dept_name, v_section_name, v_semester_no
      from public.sections sec
      join public.semesters sem on sem.id = sec.semester_id
      join public.programs p on p.id = sem.program_id
      join public.departments d on d.id = p.department_id
      where sec.id = v_section;

      insert into public.section_enrollments (student_id, section_id, assigned_by)
      values (v_student, v_section, v_admin)
      on conflict (student_id, section_id) do nothing;

      -- Keep the student's onboarding record consistent with where they were
      -- actually placed. Migration 012 keeps both the free-text answer and
      -- the FK; the text is mirrored from the real rows here.
      insert into public.student_onboarding_profiles (
        profile_id, department, program, academic_session, semester, section,
        department_id, program_id, academic_session_id, section_id
      )
      values (
        v_student, v_dept_name, v_program_name, v_session_name, v_semester_no, v_section_name,
        v_dept, v_program, v_session, v_section
      )
      on conflict (profile_id) do update
        set department          = excluded.department,
            program             = excluded.program,
            academic_session    = excluded.academic_session,
            semester            = excluded.semester,
            section             = excluded.section,
            department_id       = excluded.department_id,
            program_id          = excluded.program_id,
            academic_session_id = excluded.academic_session_id,
            section_id          = excluded.section_id;

      -- Enrol them in their section's CORE subjects, from the curriculum.
      --
      -- This used to hand every student the first four subjects their
      -- department happened to own in alphabetical order, which had nothing to
      -- do with what their semester actually studies. Reading the curriculum
      -- means the seed produces exactly what approving a student through the
      -- application would (migration 027), so seeded and real data cannot
      -- diverge.
      for v_subject in
        select c.subject_id
        from public.section_curriculum(v_section) c
        where not c.is_elective
      loop
        insert into public.subject_enrollments (student_id, subject_id, assigned_by)
        values (v_student, v_subject, v_admin)
        on conflict (student_id, subject_id) do nothing;
      end loop;
    end loop;
    raise notice 'Placed % student(s) into sections and subjects.', array_length(v_students, 1);
  end if;
end $$;

-- ====================================================================
-- Verification
-- ====================================================================

select 'departments'        as entity, count(*) from public.departments
union all select 'programs',            count(*) from public.programs
union all select 'academic_sessions',   count(*) from public.academic_sessions
union all select 'semesters',           count(*) from public.semesters
union all select 'sections',            count(*) from public.sections
union all select 'subjects',            count(*) from public.subjects
union all select 'program_curriculum',  count(*) from public.program_curriculum
union all select 'teacher_assignments', count(*) from public.teacher_assignments
union all select 'section_enrollments', count(*) from public.section_enrollments
union all select 'subject_enrollments', count(*) from public.subject_enrollments
order by entity;
