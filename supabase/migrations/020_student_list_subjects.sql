-- Module 04 (Student) — The student's enrolled subjects
--
-- An RPC rather than a table read for the same reason student_list_tests() is
-- one: the teacher's name is needed, and profiles are not student-readable.
-- Widening that policy so students could read staff records would be a far
-- worse trade than one SECURITY DEFINER projection.
--
-- A subject appears only where the student is enrolled in BOTH the subject and
-- a section it is taught to — the same rule is_eligible_for_test() applies, so
-- this list and the test list can never disagree about what a student is
-- enrolled in.
--
-- The per-subject figures are derived from the same tests and attempts the
-- rest of the module reads, so nothing here is a second source of truth.

create or replace function public.student_list_subjects()
returns table (
  subject_id uuid,
  subject_code text,
  subject_title text,
  credit_hours smallint,
  department_name text,
  section_id uuid,
  section_name text,
  program_code text,
  semester_number smallint,
  teacher_name text,
  total_tests int,
  upcoming_tests int,
  live_tests int,
  completed_tests int,
  average_percentage int
)
language plpgsql
security definer
set search_path = public
stable
as $$
declare
  v_student uuid := public.assert_student();
begin
  return query
  select
    s.id,
    s.code,
    s.title,
    s.credit_hours,
    d.name,
    sec.id,
    sec.name,
    p.code,
    sem.number,
    -- A scalar subquery, not a join: two teachers assigned to the same
    -- subject and section would otherwise duplicate the whole row.
    coalesce((
      select tp.full_name
      from public.teacher_assignments ta
      join public.profiles tp on tp.id = ta.teacher_id
      where ta.subject_id = s.id and ta.section_id = sec.id
      order by ta.created_at
      limit 1
    ), 'Not assigned'),

    (select count(*)::int
       from public.tests t
      where t.subject_id = s.id and t.section_id = sec.id and t.status <> 'DRAFT'),

    (select count(*)::int
       from public.tests t
      where t.subject_id = s.id and t.section_id = sec.id
        and public.test_effective_status(t.status, t.scheduled_at, t.duration_minutes)
            = 'SCHEDULED'),

    (select count(*)::int
       from public.tests t
      where t.subject_id = s.id and t.section_id = sec.id
        and public.test_effective_status(t.status, t.scheduled_at, t.duration_minutes)
            = 'LIVE'),

    -- Completed means "this student submitted it", not "the window closed".
    (select count(*)::int
       from public.test_attempts a
       join public.tests t on t.id = a.test_id
      where a.student_id = v_student
        and t.subject_id = s.id and t.section_id = sec.id
        and a.status in ('SUBMITTED', 'AUTO_SUBMITTED')),

    -- Null rather than zero when nothing has been marked yet, so the UI can
    -- show an em dash instead of implying a score of 0%.
    (select round(avg(a.score::numeric * 100 / nullif(a.total_marks, 0)))::int
       from public.test_attempts a
       join public.tests t on t.id = a.test_id
      where a.student_id = v_student
        and t.subject_id = s.id and t.section_id = sec.id
        and a.status in ('SUBMITTED', 'AUTO_SUBMITTED')
        and a.score is not null)

  from public.subject_enrollments sue
  join public.subjects s on s.id = sue.subject_id
  join public.departments d on d.id = s.department_id
  -- The section side of the same eligibility rule.
  join public.section_enrollments se on se.student_id = sue.student_id
  join public.sections sec on sec.id = se.section_id
  join public.semesters sem on sem.id = sec.semester_id
  join public.programs p on p.id = sem.program_id
  where sue.student_id = v_student
    -- Only pair a subject with a section it is actually taught to, otherwise a
    -- student in two sections would see every subject once per section.
    and exists (
      select 1 from public.teacher_assignments x
      where x.subject_id = s.id and x.section_id = sec.id
    )
  order by s.code, sec.name;
end;
$$;

grant execute on function public.student_list_subjects() to authenticated;
