-- Module 01 — Admin bootstrap (one-time, run manually)
--
-- This is NOT a migration. It is the documented, deliberate way to create
-- the first ADMIN, because ADMIN is never assignable through the app:
-- /auth/register cannot request it, the onboarding function rejects it,
-- and profiles_requested_role_not_admin forbids it at the schema level.
--
-- PREREQUISITES
--   1. Migrations 001–006 have been run.
--   2. The auth user already exists. Create it in the Supabase Dashboard:
--        Authentication → Users → "Add user" → "Create new user"
--        Email:    adminportal@gmail.com
--        Password: (set it there — never in SQL; Supabase Auth bcrypt-hashes it)
--        Enable "Auto Confirm User" so the account is usable immediately
--        even while "Confirm email" is still switched on.
--
-- Passwords are never stored or referenced by this script. It only sets
-- role/status on public.profiles.
--
-- Safe to re-run: idempotent.

do $$
declare
  v_email text := 'adminportal@gmail.com';
  v_uid   uuid;
begin
  select id into v_uid
  from auth.users
  where lower(email) = lower(v_email);

  if v_uid is null then
    raise exception
      'No auth user found for %. Create it in Dashboard → Authentication → Users first.',
      v_email;
  end if;

  -- Covers the case where this auth user was created BEFORE migration 004
  -- installed the signup trigger, so no profile row was auto-created.
  insert into public.profiles (id, email)
  values (v_uid, v_email)
  on conflict (id) do nothing;

  update public.profiles
  set role                 = 'ADMIN',
      status               = 'APPROVED',
      onboarding_completed = true,
      full_name            = coalesce(nullif(trim(full_name), ''), 'Platform Administrator')
  where id = v_uid;

  raise notice 'Promoted % (%) to ADMIN.', v_email, v_uid;
end $$;

-- Verification — expect role=ADMIN, status=APPROVED, onboarding_completed=t.
-- requested_role stays NULL by design: an admin never "requests" a role.
select id, email, full_name, requested_role, role, status, onboarding_completed
from public.profiles
where lower(email) = lower('adminportal@gmail.com');
