-- Module 01 — Authentication & User Onboarding
-- Enable RLS everywhere, then grant the minimum table privileges + row
-- policies needed for this phase. Admin-facing policies (reading/updating
-- *other* users' profiles) are deliberately deferred to the Admin module —
-- see the note at the bottom for how to add them safely.
--
-- WHY COLUMN-LEVEL GRANTS, NOT JUST RLS:
-- Postgres RLS is row-level only — it cannot restrict *which columns* an
-- otherwise-permitted UPDATE may touch. If profiles_update_own below were
-- the only protection, a user could run
--   update profiles set role = 'ADMIN' where id = auth.uid()
-- and RLS would allow it (it's their own row). So role, status,
-- requested_role and onboarding_completed are protected with a native
-- Postgres column-level privilege: `authenticated` is only ever GRANTed
-- UPDATE on the handful of columns a user should be able to self-edit.
-- Postgres rejects any UPDATE touching an ungranted column outright, before
-- RLS is even evaluated. The only code path that can still change those
-- columns is public.submit_onboarding() (005), which runs SECURITY DEFINER
-- as the table owner and therefore bypasses these grants entirely.

alter table public.profiles enable row level security;
alter table public.student_onboarding_profiles enable row level security;
alter table public.teacher_onboarding_profiles enable row level security;

-- ---------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------

grant select on public.profiles to authenticated;

drop policy if exists profiles_select_own on public.profiles;
create policy profiles_select_own
  on public.profiles
  for select
  to authenticated
  using (id = auth.uid());

-- Table-level UPDATE is intentionally never granted; only these specific
-- columns are. This line is a no-op safety net in case a future migration
-- (or manual dashboard action) ever grants full-table UPDATE by accident.
revoke update on public.profiles from authenticated;
grant update (full_name, phone, avatar_url) on public.profiles to authenticated;

drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own
  on public.profiles
  for update
  to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

-- No INSERT/DELETE grant or policy for `authenticated`: rows are only ever
-- created by the on_auth_user_created trigger (004) and are never deleted
-- by the application (they cascade from auth.users deletion instead).

-- ---------------------------------------------------------------------
-- student_onboarding_profiles / teacher_onboarding_profiles
-- ---------------------------------------------------------------------
-- Read-only for `authenticated`. All writes go exclusively through
-- public.submit_onboarding() (005), which bypasses RLS/grants as a
-- SECURITY DEFINER function — so no INSERT/UPDATE grant is given here at
-- all, and a direct client write attempt is rejected outright.

grant select on public.student_onboarding_profiles to authenticated;
grant select on public.teacher_onboarding_profiles to authenticated;

drop policy if exists student_onboarding_select_own on public.student_onboarding_profiles;
create policy student_onboarding_select_own
  on public.student_onboarding_profiles
  for select
  to authenticated
  using (profile_id = auth.uid());

drop policy if exists teacher_onboarding_select_own on public.teacher_onboarding_profiles;
create policy teacher_onboarding_select_own
  on public.teacher_onboarding_profiles
  for select
  to authenticated
  using (profile_id = auth.uid());

-- ---------------------------------------------------------------------
-- Future Admin module — read before extending
-- ---------------------------------------------------------------------
-- Do NOT add a policy that subqueries public.profiles from within a
-- public.profiles policy (e.g. "... where exists (select 1 from profiles
-- where id = auth.uid() and role = 'ADMIN')") — a policy that queries its
-- own table causes infinite recursion under RLS.
--
-- Instead, add a small SECURITY DEFINER helper that reads the caller's
-- approved role bypassing RLS, e.g.:
--
--   create function public.current_user_role() returns public.app_role
--   language sql security definer set search_path = public stable as
--   $$ select role from public.profiles where id = auth.uid() $$;
--
-- then use `public.current_user_role() = 'ADMIN'` in new policies' USING
-- clauses, and add approve_user()/reject_user() SECURITY DEFINER functions
-- (analogous to submit_onboarding) for changing role/status on *other*
-- users' rows.
