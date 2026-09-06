-- Module 01 — Authentication & User Onboarding
-- The ONLY sanctioned way for a user to move from ONBOARDING_REQUIRED to
-- PENDING_APPROVAL. Runs as SECURITY DEFINER so it can write columns the
-- `authenticated` role has no direct UPDATE privilege on (see
-- 006_enable_rls_and_grants.sql), while remaining fully scoped to the
-- calling user via auth.uid() — no profile id is ever accepted as an
-- argument, so a user cannot target anyone else's row.

create or replace function public.submit_onboarding(
  p_requested_role public.app_role,
  p_full_name text,
  p_phone text default null,
  -- student fields (ignored unless p_requested_role = 'STUDENT')
  p_student_id text default null,
  p_department text default null,
  p_program text default null,
  p_academic_session text default null,
  p_semester text default null,
  p_section text default null,
  -- teacher fields (ignored unless p_requested_role = 'TEACHER')
  p_employee_id text default null,
  p_qualification text default null
)
returns public.profiles
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.profiles;
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;

  if p_requested_role not in ('STUDENT', 'TEACHER') then
    raise exception 'requested_role must be STUDENT or TEACHER' using errcode = '22023';
  end if;

  if p_full_name is null or length(trim(p_full_name)) = 0 then
    raise exception 'full_name is required' using errcode = '22023';
  end if;

  select * into v_profile from public.profiles where id = v_uid for update;

  if not found then
    raise exception 'Profile not found for current user' using errcode = 'P0002';
  end if;

  if v_profile.status <> 'ONBOARDING_REQUIRED' then
    raise exception 'Onboarding has already been submitted' using errcode = '55000';
  end if;

  update public.profiles
  set requested_role = p_requested_role,
      full_name = p_full_name,
      phone = p_phone,
      status = 'PENDING_APPROVAL',
      onboarding_completed = true
  where id = v_uid
  returning * into v_profile;

  if p_requested_role = 'STUDENT' then
    insert into public.student_onboarding_profiles (
      profile_id, student_id, department, program, academic_session, semester, section
    )
    values (v_uid, p_student_id, p_department, p_program, p_academic_session, p_semester, p_section)
    on conflict (profile_id) do update
      set student_id = excluded.student_id,
          department = excluded.department,
          program = excluded.program,
          academic_session = excluded.academic_session,
          semester = excluded.semester,
          section = excluded.section;
  else
    insert into public.teacher_onboarding_profiles (
      profile_id, employee_id, department, qualification
    )
    values (v_uid, p_employee_id, p_department, p_qualification)
    on conflict (profile_id) do update
      set employee_id = excluded.employee_id,
          department = excluded.department,
          qualification = excluded.qualification;
  end if;

  return v_profile;
end;
$$;

revoke all on function public.submit_onboarding from public;
grant execute on function public.submit_onboarding(
  public.app_role, text, text, text, text, text, text, text, text, text, text
) to authenticated;
