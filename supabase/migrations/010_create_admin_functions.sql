-- Module 02 (Admin) — Admin identity helpers and privileged actions
--
-- Every function that mutates another user's role/status lives here and runs
-- SECURITY DEFINER, for the same reason submit_onboarding does: the
-- `authenticated` role has NO update privilege on profiles.role/status
-- (migration 006 grants only full_name/phone/avatar_url), so these are the
-- sole path to those columns. Each one re-checks is_admin() itself — never
-- trust the caller, and never accept a role/status the client picked without
-- validating it here.

-- ---------------------------------------------------------------------
-- Identity helpers
-- ---------------------------------------------------------------------
-- SECURITY DEFINER + STABLE so RLS policies can call these WITHOUT the
-- infinite recursion a policy that subqueries its own table would cause
-- (see the warning at the bottom of migration 006).

create or replace function public.current_user_role()
returns public.app_role
language sql
security definer
set search_path = public
stable
as $$
  select role from public.profiles where id = auth.uid();
$$;

create or replace function public.is_admin()
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid()
      and role = 'ADMIN'
      and status = 'APPROVED'
  );
$$;

grant execute on function public.current_user_role() to authenticated;
grant execute on function public.is_admin() to authenticated;

-- Shared guard. Raises rather than returning false so callers can't forget
-- to check the result.
create or replace function public.assert_admin()
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;
  if not public.is_admin() then
    raise exception 'Administrator privileges required' using errcode = '42501';
  end if;
  return v_uid;
end;
$$;

revoke all on function public.assert_admin() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- User management
-- ---------------------------------------------------------------------

-- Approve a pending user. Grants the role they requested unless the admin
-- explicitly overrides it. p_role can never be ADMIN here — promoting to
-- ADMIN is a separate, deliberate action (admin_assign_role).
create or replace function public.admin_approve_user(
  p_user_id uuid,
  p_role public.app_role default null
)
returns public.profiles
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin uuid := public.assert_admin();
  v_target public.profiles;
  v_role public.app_role;
begin
  select * into v_target from public.profiles where id = p_user_id for update;
  if not found then
    raise exception 'User not found' using errcode = 'P0002';
  end if;

  v_role := coalesce(p_role, v_target.requested_role);

  if v_role is null then
    raise exception 'No role to grant: user has not completed onboarding'
      using errcode = '22023';
  end if;
  if v_role = 'ADMIN' then
    raise exception 'Use admin_assign_role to grant ADMIN' using errcode = '42501';
  end if;
  if v_target.status not in ('PENDING_APPROVAL', 'REJECTED') then
    raise exception 'Only pending or rejected users can be approved'
      using errcode = '55000';
  end if;

  update public.profiles
  set role = v_role, status = 'APPROVED'
  where id = p_user_id
  returning * into v_target;

  perform public.write_audit_log(
    'USER_APPROVED', 'profile', p_user_id,
    format('Approved %s as %s', coalesce(v_target.full_name, v_target.email), v_role),
    jsonb_build_object('role', v_role, 'previous_status', 'PENDING_APPROVAL')
  );

  return v_target;
end;
$$;

create or replace function public.admin_reject_user(p_user_id uuid)
returns public.profiles
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin uuid := public.assert_admin();
  v_target public.profiles;
begin
  if p_user_id = v_admin then
    raise exception 'You cannot reject your own account' using errcode = '42501';
  end if;

  select * into v_target from public.profiles where id = p_user_id for update;
  if not found then
    raise exception 'User not found' using errcode = 'P0002';
  end if;
  if v_target.status <> 'PENDING_APPROVAL' then
    raise exception 'Only pending users can be rejected' using errcode = '55000';
  end if;

  update public.profiles
  set status = 'REJECTED', role = null
  where id = p_user_id
  returning * into v_target;

  perform public.write_audit_log(
    'USER_REJECTED', 'profile', p_user_id,
    format('Rejected %s', coalesce(v_target.full_name, v_target.email)),
    jsonb_build_object('requested_role', v_target.requested_role)
  );

  return v_target;
end;
$$;

-- Activate / deactivate an already-approved account.
create or replace function public.admin_set_user_active(
  p_user_id uuid,
  p_active boolean
)
returns public.profiles
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin uuid := public.assert_admin();
  v_target public.profiles;
begin
  if p_user_id = v_admin then
    raise exception 'You cannot deactivate your own account' using errcode = '42501';
  end if;

  select * into v_target from public.profiles where id = p_user_id for update;
  if not found then
    raise exception 'User not found' using errcode = 'P0002';
  end if;
  if v_target.role is null then
    raise exception 'User has no approved role yet' using errcode = '55000';
  end if;
  if v_target.status not in ('APPROVED', 'INACTIVE') then
    raise exception 'Only approved or inactive users can be toggled'
      using errcode = '55000';
  end if;

  update public.profiles
  set status = case when p_active then 'APPROVED' else 'INACTIVE' end
  where id = p_user_id
  returning * into v_target;

  perform public.write_audit_log(
    case when p_active then 'USER_ACTIVATED' else 'USER_DEACTIVATED' end,
    'profile', p_user_id,
    format('%s %s',
      case when p_active then 'Activated' else 'Deactivated' end,
      coalesce(v_target.full_name, v_target.email)),
    '{}'::jsonb
  );

  return v_target;
end;
$$;

-- Change an approved user's role, including promotion to ADMIN.
-- Self-modification is blocked so an admin cannot demote themselves and
-- leave the platform with no administrator.
create or replace function public.admin_assign_role(
  p_user_id uuid,
  p_role public.app_role
)
returns public.profiles
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin uuid := public.assert_admin();
  v_target public.profiles;
  v_previous public.app_role;
begin
  if p_user_id = v_admin then
    raise exception 'You cannot change your own role' using errcode = '42501';
  end if;

  select * into v_target from public.profiles where id = p_user_id for update;
  if not found then
    raise exception 'User not found' using errcode = 'P0002';
  end if;
  if v_target.status not in ('APPROVED', 'INACTIVE') then
    raise exception 'Only approved users can have their role changed'
      using errcode = '55000';
  end if;

  v_previous := v_target.role;

  update public.profiles
  set role = p_role
  where id = p_user_id
  returning * into v_target;

  perform public.write_audit_log(
    'USER_ROLE_CHANGED', 'profile', p_user_id,
    format('Changed role of %s from %s to %s',
      coalesce(v_target.full_name, v_target.email),
      coalesce(v_previous::text, 'none'), p_role),
    jsonb_build_object('from', v_previous, 'to', p_role)
  );

  return v_target;
end;
$$;

-- ---------------------------------------------------------------------
-- Dashboard stats
-- ---------------------------------------------------------------------
-- total_tests / active_exams are deliberately NULL, not 0: the Exams module
-- does not exist yet, and 0 would wrongly read as "no tests have been
-- created". The UI renders NULL as an em dash with a "pending module" note.

create or replace function public.admin_dashboard_stats()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin uuid := public.assert_admin();
begin
  return jsonb_build_object(
    'total_students',    (select count(*) from public.profiles where role = 'STUDENT' and status = 'APPROVED'),
    'total_teachers',    (select count(*) from public.profiles where role = 'TEACHER' and status = 'APPROVED'),
    'pending_approvals', (select count(*) from public.profiles where status = 'PENDING_APPROVAL'),
    'total_subjects',    (select count(*) from public.subjects),
    'total_sections',    (select count(*) from public.sections),
    'total_departments', (select count(*) from public.departments),
    'total_tests',       null,
    'active_exams',      null
  );
end;
$$;

grant execute on function public.admin_approve_user(uuid, public.app_role) to authenticated;
grant execute on function public.admin_reject_user(uuid) to authenticated;
grant execute on function public.admin_set_user_active(uuid, boolean) to authenticated;
grant execute on function public.admin_assign_role(uuid, public.app_role) to authenticated;
grant execute on function public.admin_dashboard_stats() to authenticated;
