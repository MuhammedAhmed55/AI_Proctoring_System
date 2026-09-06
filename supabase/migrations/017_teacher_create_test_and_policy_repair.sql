-- Module 03 (Teacher) — Test creation as an RPC, and idempotent policy repair
--
-- WHY THIS EXISTS
--
-- 1. Migration 016 made public.tests the one privileged write in this codebase
--    that relied on an RLS policy alone. Every other one — submit_onboarding,
--    admin_approve_user, admin_create_user, teacher_publish_test — goes through
--    a SECURITY DEFINER function that validates and reports precisely. Creating
--    a test now does the same. Two concrete gains:
--
--      * teacher_id is no longer supplied by the client at all. It is taken
--        from auth.uid() inside the function, so authoring a test in another
--        teacher's name is not expressible rather than merely rejected.
--      * A missing assignment produces "You are not assigned to that subject
--        and section" instead of an opaque row-level-security violation.
--
-- 2. If 016 was applied in pieces — the SQL Editor does not always wrap a
--    script in one transaction — RLS can end up ENABLED on public.tests with
--    no policies attached, which denies every insert and select with exactly
--    that opaque message. Re-asserting the policies below is idempotent and
--    repairs that state, so this file is safe to run whether or not 016
--    completed.

-- ---------------------------------------------------------------------
-- 1. Re-assert the exams policies (idempotent; repairs a partial 016)
-- ---------------------------------------------------------------------

alter table public.tests enable row level security;

grant select, insert, update, delete on public.tests to authenticated;

drop policy if exists tests_select on public.tests;
create policy tests_select on public.tests
  for select to authenticated
  using (public.can_read_test(id));

drop policy if exists tests_insert_own on public.tests;
create policy tests_insert_own on public.tests
  for insert to authenticated
  with check (public.is_teacher() and teacher_id = auth.uid());

drop policy if exists tests_update_own on public.tests;
create policy tests_update_own on public.tests
  for update to authenticated
  using (teacher_id = auth.uid())
  with check (teacher_id = auth.uid());

drop policy if exists tests_delete_own on public.tests;
create policy tests_delete_own on public.tests
  for delete to authenticated
  using (teacher_id = auth.uid());

-- ---------------------------------------------------------------------
-- 2. Create a test
-- ---------------------------------------------------------------------
-- Note there is no p_teacher_id parameter, by design.

create or replace function public.teacher_create_test(
  p_subject_id uuid,
  p_section_id uuid,
  p_title text,
  p_description text default null,
  p_scheduled_at timestamptz default null,
  p_duration_minutes smallint default null
)
returns public.tests
language plpgsql
security definer
set search_path = public
as $$
declare
  v_teacher uuid := public.assert_teacher();
  v_test public.tests;
begin
  if p_title is null or length(trim(p_title)) = 0 then
    raise exception 'A title is required' using errcode = '22023';
  end if;

  -- The composite foreign key on public.tests would reject this anyway; the
  -- explicit check exists so the teacher gets a sentence they can act on
  -- rather than a constraint name.
  if not exists (
    select 1 from public.teacher_assignments
    where teacher_id = v_teacher
      and subject_id = p_subject_id
      and section_id = p_section_id
  ) then
    raise exception 'You are not assigned to that subject and section'
      using errcode = '42501';
  end if;

  insert into public.tests (
    teacher_id, subject_id, section_id,
    title, description, scheduled_at, duration_minutes, status
  )
  values (
    v_teacher, p_subject_id, p_section_id,
    trim(p_title),
    nullif(trim(coalesce(p_description, '')), ''),
    p_scheduled_at,
    p_duration_minutes,
    'DRAFT'
  )
  returning * into v_test;

  return v_test;
end;
$$;

grant execute on function public.teacher_create_test(
  uuid, uuid, text, text, timestamptz, smallint
) to authenticated;

-- ---------------------------------------------------------------------
-- 3. Verification
-- ---------------------------------------------------------------------
-- Expect four rows: tests_select, tests_insert_own, tests_update_own,
-- tests_delete_own. If this returns nothing, RLS is on with no policies and
-- that was the cause of the insert failures.

select policyname, cmd
from pg_policies
where schemaname = 'public' and tablename = 'tests'
order by policyname;
