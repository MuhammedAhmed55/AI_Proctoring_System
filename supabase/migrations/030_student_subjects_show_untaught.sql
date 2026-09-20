-- Module 04 (Student) — A subject a student studies should not be able to vanish
--
-- RUN THIS AFTER 029.
--
-- THE PROBLEM THIS SOLVES
--
-- student_list_subjects() (migration 020) ends with:
--
--   and exists (select 1 from public.teacher_assignments x
--               where x.subject_id = s.id and x.section_id = sec.id)
--
-- and the comment above it explains what it is for:
--
--   "Only pair a subject with a section it is actually taught to, otherwise a
--    student in two sections would see every subject once per section."
--
-- That is a DEDUPLICATION rule. But it is written as a visibility filter, so it
-- also silently removes any subject with no teacher assigned yet — even though
-- the student is genuinely enrolled in it.
--
-- Observed: a student placed in BSCS semester 1 section A held all four core
-- subjects, and "My subjects" listed two. CS301 and CS310 were enrolled and
-- correct; they simply had no teacher yet, so the page erased them. Nothing
-- told the student, or the admin, that this had happened.
--
-- The same filter also made the 'Not assigned' fallback in the teacher-name
-- column unreachable — the rows it was written for were removed before it
-- could apply. Dead code that documented the intended behaviour.
--
-- THE FIX
--
-- Deduplicate properly instead of filtering. One row per subject, chosen with
-- DISTINCT ON, preferring the section that best explains why the student holds
-- the subject:
--
--   1. a section whose CURRICULUM contains it   (the real answer, now that
--                                                program_curriculum exists)
--   2. failing that, a section it is taught to  (the old rule, as a fallback)
--   3. failing that, the section they joined first (deterministic, never empty)
--
-- This is strictly better than the old rule on both counts: a student in two
-- sections still sees each subject once, AND a subject the student is enrolled
-- in can no longer disappear. A subject with no teacher now shows, with
-- 'Not assigned' where the name goes — which is what migration 020 already
-- intended.
--
-- WHAT IS NOT CHANGED
--
--   - The signature. Same columns, same types, same order, so nothing calling
--     it needs to change.
--   - assert_student(). Still SECURITY DEFINER, still scoped to auth.uid(),
--     and still the only way a student sees a teacher's name without
--     profiles being made student-readable.
--   - Eligibility. is_eligible_for_test() is untouched. This function reports
--     what a student studies; it has never been what grants access to a test,
--     and a subject appearing here with no teacher grants nothing — a test
--     cannot exist without a teacher_assignment (migration 015's composite FK).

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
  -- One (subject, section) pair per subject. The ranking in ORDER BY is the
  -- deduplication that the old EXISTS was standing in for.
  with paired as (
    select distinct on (s.id)
      s.id            as subject_id,
      s.code          as subject_code,
      s.title         as subject_title,
      s.credit_hours  as credit_hours,
      d.name          as department_name,
      sec.id          as section_id,
      sec.name        as section_name,
      p.code          as program_code,
      sem.number      as semester_number
    from public.subject_enrollments sue
    join public.subjects s on s.id = sue.subject_id
    join public.departments d on d.id = s.department_id
    -- Still the section side of the same enrolment rule; it just no longer
    -- decides visibility, only which section the subject is shown against.
    join public.section_enrollments se on se.student_id = sue.student_id
    join public.sections sec on sec.id = se.section_id
    join public.semesters sem on sem.id = sec.semester_id
    join public.programs p on p.id = sem.program_id
    where sue.student_id = v_student
    order by
      s.id,
      -- 1. The section whose curriculum actually contains this subject. This
      --    is the honest answer to "why does this student study this?", and it
      --    is the reason a student in two sections no longer double-counts.
      (exists (
        select 1 from public.program_curriculum pc
        where pc.program_id = sem.program_id
          and pc.semester_number = sem.number
          and pc.subject_id = s.id
      )) desc,
      -- 2. Otherwise a section it is taught to — the old rule, kept as a
      --    tie-breaker so behaviour is unchanged wherever it used to apply.
      (exists (
        select 1 from public.teacher_assignments x
        where x.subject_id = s.id and x.section_id = sec.id
      )) desc,
      -- 3. Otherwise the section they joined first. Arbitrary but stable, so
      --    the list does not reshuffle between page loads.
      se.created_at,
      sec.name
  )
  select
    pr.subject_id,
    pr.subject_code,
    pr.subject_title,
    pr.credit_hours,
    pr.department_name,
    pr.section_id,
    pr.section_name,
    pr.program_code,
    pr.semester_number,

    -- A scalar subquery, not a join: two teachers assigned to the same
    -- subject and section would otherwise duplicate the whole row.
    --
    -- 'Not assigned' is now reachable. Under migration 020 the row was
    -- filtered out before this could run.
    coalesce((
      select tp.full_name
      from public.teacher_assignments ta
      join public.profiles tp on tp.id = ta.teacher_id
      where ta.subject_id = pr.subject_id and ta.section_id = pr.section_id
      order by ta.created_at
      limit 1
    ), 'Not assigned'),

    (select count(*)::int
       from public.tests t
      where t.subject_id = pr.subject_id and t.section_id = pr.section_id
        and t.status <> 'DRAFT'),

    (select count(*)::int
       from public.tests t
      where t.subject_id = pr.subject_id and t.section_id = pr.section_id
        and public.test_effective_status(t.status, t.scheduled_at, t.duration_minutes)
            = 'SCHEDULED'),

    (select count(*)::int
       from public.tests t
      where t.subject_id = pr.subject_id and t.section_id = pr.section_id
        and public.test_effective_status(t.status, t.scheduled_at, t.duration_minutes)
            = 'LIVE'),

    -- Completed means "this student submitted it", not "the window closed".
    (select count(*)::int
       from public.test_attempts a
       join public.tests t on t.id = a.test_id
      where a.student_id = v_student
        and t.subject_id = pr.subject_id and t.section_id = pr.section_id
        and a.status in ('SUBMITTED', 'AUTO_SUBMITTED')),

    -- Null rather than zero when nothing has been marked yet, so the UI can
    -- show an em dash instead of implying a score of 0%.
    (select round(avg(a.score::numeric * 100 / nullif(a.total_marks, 0)))::int
       from public.test_attempts a
       join public.tests t on t.id = a.test_id
      where a.student_id = v_student
        and t.subject_id = pr.subject_id and t.section_id = pr.section_id
        and a.status in ('SUBMITTED', 'AUTO_SUBMITTED')
        and a.score is not null)

  from paired pr
  order by pr.subject_code;
end;
$$;

grant execute on function public.student_list_subjects() to authenticated;

comment on function public.student_list_subjects() is
  'The student''s enrolled subjects, one row per subject. A subject with no '
  'teacher assigned is still listed, showing "Not assigned" — it is a real '
  'enrolment and hiding it told nobody anything.';

-- ---------------------------------------------------------------------
-- Verification
-- ---------------------------------------------------------------------
-- Unguarded on purpose: a migration run in the SQL editor has no auth.uid(),
-- so anything calling assert_student() would end this script with
-- "Not authenticated" — and roll it back if the editor wrapped it in a
-- transaction. Counted directly instead.

select 'student_list_subjects overloads (must be 1)' as check,
       (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public' and p.proname = 'student_list_subjects')::text as value
union all
select 'enrolled subjects that WERE hidden (no teacher for their section)',
       (
         select count(*)::text
         from public.subject_enrollments sue
         join public.section_enrollments se on se.student_id = sue.student_id
         where not exists (
           select 1 from public.teacher_assignments ta
           where ta.subject_id = sue.subject_id and ta.section_id = se.section_id
         )
       );
