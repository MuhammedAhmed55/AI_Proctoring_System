-- Module 01 — Authentication & User Onboarding
-- Auto-create a profiles row whenever a new auth.users row appears, so the
-- application never creates its own profile row client-side (and can
-- never be missing one, or create duplicates).
--
-- SECURITY DEFINER + explicit search_path: standard hardening for trigger
-- functions that run against auth.users, per Supabase's guidance.

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email)
  values (new.id, new.email)
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute function public.handle_new_auth_user();
