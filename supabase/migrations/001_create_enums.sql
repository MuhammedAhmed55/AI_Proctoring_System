-- Module 01 — Authentication & User Onboarding
-- Enums for approved/requested role and account lifecycle status.
--
-- app_role:
--   ADMIN, TEACHER, STUDENT. ADMIN can never be self-assigned by a user —
--   it is only ever set directly in the database (see docs/admin-bootstrap
--   in the final handover notes). The application never sends 'ADMIN' as
--   a trusted value.
--
-- account_status:
--   The account lifecycle. See 002_create_profiles_table.sql for how each
--   column transitions between these values.

do $$
begin
  if not exists (select 1 from pg_type where typname = 'app_role') then
    create type public.app_role as enum ('ADMIN', 'TEACHER', 'STUDENT');
  end if;

  if not exists (select 1 from pg_type where typname = 'account_status') then
    create type public.account_status as enum (
      'ONBOARDING_REQUIRED',
      'PENDING_APPROVAL',
      'APPROVED',
      'REJECTED',
      'INACTIVE'
    );
  end if;
end $$;
