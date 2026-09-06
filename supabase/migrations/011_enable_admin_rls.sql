-- Module 02 (Admin) — RLS for the academic/assignment/audit tables, plus the
-- admin read policy on profiles that migration 006 deferred to this module.
--
-- Policies here call public.is_admin() (migration 010), which is
-- SECURITY DEFINER and therefore bypasses RLS internally. That is what makes
-- an admin policy ON public.profiles safe — a policy that subqueried
-- public.profiles directly would recurse infinitely. This is exactly the
-- pattern migration 006's closing note prescribed.

-- ---------------------------------------------------------------------
-- profiles — admin visibility
-- ---------------------------------------------------------------------
-- Admins may READ every profile (user management needs the list). They may
-- NOT update profiles directly even here: role/status changes still go
-- exclusively through the admin_* functions in 010, so every change is
-- validated and audited. No admin UPDATE policy is created on purpose.

drop policy if exists profiles_select_admin on public.profiles;
create policy profiles_select_admin
  on public.profiles
  for select
  to authenticated
  using (public.is_admin());

drop policy if exists student_onboarding_select_admin on public.student_onboarding_profiles;
create policy student_onboarding_select_admin
  on public.student_onboarding_profiles
  for select
  to authenticated
  using (public.is_admin());

drop policy if exists teacher_onboarding_select_admin on public.teacher_onboarding_profiles;
create policy teacher_onboarding_select_admin
  on public.teacher_onboarding_profiles
  for select
  to authenticated
  using (public.is_admin());

-- ---------------------------------------------------------------------
-- Academic + assignment tables
-- ---------------------------------------------------------------------
-- Read: any authenticated user (teacher and student dashboards will need
-- the structure). Write: admins only, enforced by RLS rather than by an RPC
-- per entity — these are plain reference records with no privilege meaning,
-- unlike profiles.role.

do $$
declare
  t text;
begin
  foreach t in array array[
    'departments', 'programs', 'academic_sessions', 'semesters', 'sections',
    'subjects', 'teacher_assignments', 'section_enrollments', 'subject_enrollments'
  ]
  loop
    execute format('alter table public.%I enable row level security', t);

    execute format('grant select on public.%I to authenticated', t);
    execute format('grant insert, update, delete on public.%I to authenticated', t);

    execute format('drop policy if exists %I on public.%I', t || '_select_all', t);
    execute format(
      'create policy %I on public.%I for select to authenticated using (true)',
      t || '_select_all', t);

    execute format('drop policy if exists %I on public.%I', t || '_write_admin', t);
    execute format(
      'create policy %I on public.%I for all to authenticated
         using (public.is_admin()) with check (public.is_admin())',
      t || '_write_admin', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- audit_logs — admin read only, nobody writes
-- ---------------------------------------------------------------------

alter table public.audit_logs enable row level security;

grant select on public.audit_logs to authenticated;
-- Explicitly withheld: the table is append-only via write_audit_log(), which
-- runs as the owner and bypasses these grants.
revoke insert, update, delete on public.audit_logs from authenticated;

drop policy if exists audit_logs_select_admin on public.audit_logs;
create policy audit_logs_select_admin
  on public.audit_logs
  for select
  to authenticated
  using (public.is_admin());
