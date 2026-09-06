-- Module 01 — Authentication & User Onboarding
-- Core application profile, 1:1 with auth.users. Holds identity and the
-- role/status state machine. Never stores credentials — those live only
-- in auth.users, owned entirely by Supabase Auth.
--
-- role/status/requested_role/onboarding_completed are NEVER updated by a
-- direct client UPDATE. They can only change via:
--   - the on_auth_user_created trigger (004) at signup, or
--   - the public.submit_onboarding() function (005), or
--   - a future admin-only SECURITY DEFINER function.
-- This is enforced with column-level privileges in 006, not just RLS —
-- see that file for why.

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text,
  phone text,
  avatar_url text,
  requested_role public.app_role,
  role public.app_role,
  status public.account_status not null default 'ONBOARDING_REQUIRED',
  onboarding_completed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Defense in depth: a user may only ever *request* STUDENT or TEACHER.
  -- This makes 'requested_role = ADMIN' impossible at the schema level,
  -- regardless of what any future application bug might send.
  constraint profiles_requested_role_not_admin
    check (requested_role is distinct from 'ADMIN'::public.app_role)
);

comment on table public.profiles is
  'Application profile for an authenticated user. See column comments and '
  '006_enable_rls_and_grants.sql for how role/status mutation is locked down.';

comment on column public.profiles.role is
  'The APPROVED, authoritative role. NULL until an admin approves the '
  'user. Never settable by the user themselves.';

comment on column public.profiles.requested_role is
  'The role the user asked for during onboarding (STUDENT or TEACHER '
  'only — see profiles_requested_role_not_admin). Not a grant of access.';

create index if not exists profiles_status_idx on public.profiles (status);
create index if not exists profiles_role_idx on public.profiles (role);

-- Generic updated_at maintenance trigger, reusable by future tables.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists set_profiles_updated_at on public.profiles;
create trigger set_profiles_updated_at
  before update on public.profiles
  for each row
  execute function public.set_updated_at();
