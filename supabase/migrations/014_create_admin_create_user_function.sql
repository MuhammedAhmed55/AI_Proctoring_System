-- Module 02 (Admin) — Admin-provisioned users
--
-- Creating a user is deliberately split in two, because only one half needs
-- privileged credentials:
--
--   1. The auth.users row is created by the Next.js server using the Supabase
--      service-role key (lib/supabase/admin.ts). Nothing else in the app uses
--      that key, and it never reaches the browser. The existing
--      on_auth_user_created trigger (004) makes the profiles row.
--
--   2. This function then fills that profile in. It runs as the ADMIN'S OWN
--      session, so assert_admin() applies and the audit entry is attributed to
--      the real actor — exactly like admin_approve_user. The service-role
--      client is never used to write application data, so no authorization
--      rule is bypassed.
--
-- If this function raises, the caller deletes the orphaned auth user, so a
-- failed creation does not leave an unusable account behind.
--
-- ADMIN is not creatable here, for the same reason admin_approve_user refuses
-- it: promoting to ADMIN stays a separate, deliberate act (admin_assign_role).

create or replace function public.admin_create_user(
  p_user_id uuid,
  p_role public.app_role,
  p_full_name text,
  p_status public.account_status default 'APPROVED',
  p_phone text default null,
  -- student fields (ignored unless p_role = 'STUDENT')
  p_student_id text default null,
  p_department_id uuid default null,
  p_program_id uuid default null,
  p_academic_session_id uuid default null,
  p_section_id uuid default null,
  -- teacher fields (ignored unless p_role = 'TEACHER')
  p_employee_id text default null,
  p_qualification text default null
)
returns public.profiles
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin uuid := public.assert_admin();
  v_profile public.profiles;
  v_approved boolean;
  -- Human-readable mirrors of the FK columns. The onboarding tables keep both
  -- (see migration 012): the text is what a self-registering student typed,
  -- and for an admin-created user we derive it from the real rows so the
  -- existing user-detail UI shows something meaningful.
  v_department text;
  v_program text;
  v_session text;
  v_section text;
  v_semester text;
begin
  if p_role not in ('STUDENT', 'TEACHER') then
    raise exception 'Only STUDENT or TEACHER can be created here; use admin_assign_role to grant ADMIN'
      using errcode = '42501';
  end if;

  if p_status not in ('APPROVED', 'PENDING_APPROVAL') then
    raise exception 'A new user may only be created as APPROVED or PENDING_APPROVAL'
      using errcode = '22023';
  end if;

  if p_full_name is null or length(trim(p_full_name)) = 0 then
    raise exception 'full_name is required' using errcode = '22023';
  end if;

  v_approved := p_status = 'APPROVED';

  select * into v_profile from public.profiles where id = p_user_id for update;
  if not found then
    raise exception 'Profile not found for the new user' using errcode = 'P0002';
  end if;
  -- The signup trigger leaves a brand-new profile in ONBOARDING_REQUIRED.
  -- Anything else means this id belongs to an existing user, and overwriting
  -- their role/status here would be an unaudited account takeover.
  if v_profile.status <> 'ONBOARDING_REQUIRED' then
    raise exception 'That account has already been set up' using errcode = '55000';
  end if;

  update public.profiles
  set full_name            = trim(p_full_name),
      phone                = nullif(trim(coalesce(p_phone, '')), ''),
      requested_role       = p_role,
      -- role is the APPROVED role, so it stays NULL until the account is
      -- actually approved — the same invariant admin_approve_user maintains.
      role                 = case when v_approved then p_role else null end,
      status               = p_status,
      onboarding_completed = true
  where id = p_user_id
  returning * into v_profile;

  if p_role = 'STUDENT' then
    select d.name into v_department from public.departments d where d.id = p_department_id;
    select p.name into v_program    from public.programs p    where p.id = p_program_id;
    select s.name into v_session     from public.academic_sessions s where s.id = p_academic_session_id;

    select sec.name, sem.number::text
      into v_section, v_semester
    from public.sections sec
    join public.semesters sem on sem.id = sec.semester_id
    where sec.id = p_section_id;

    insert into public.student_onboarding_profiles (
      profile_id, student_id,
      department, program, academic_session, semester, section,
      department_id, program_id, academic_session_id, section_id
    )
    values (
      p_user_id, nullif(trim(coalesce(p_student_id, '')), ''),
      v_department, v_program, v_session, v_semester, v_section,
      p_department_id, p_program_id, p_academic_session_id, p_section_id
    )
    on conflict (profile_id) do update
      set student_id           = excluded.student_id,
          department           = excluded.department,
          program              = excluded.program,
          academic_session     = excluded.academic_session,
          semester             = excluded.semester,
          section              = excluded.section,
          department_id        = excluded.department_id,
          program_id           = excluded.program_id,
          academic_session_id  = excluded.academic_session_id,
          section_id           = excluded.section_id;

    -- Place them in the section for real, not just on the profile. The role
    -- trigger on section_enrollments (008) requires an APPROVED STUDENT, which
    -- is why this only runs once the role above has actually been granted.
    if p_section_id is not null and v_approved then
      insert into public.section_enrollments (student_id, section_id, assigned_by)
      values (p_user_id, p_section_id, v_admin)
      on conflict (student_id, section_id) do nothing;
    end if;

  else
    select d.name into v_department from public.departments d where d.id = p_department_id;

    insert into public.teacher_onboarding_profiles (
      profile_id, employee_id, department, qualification, department_id
    )
    values (
      p_user_id,
      nullif(trim(coalesce(p_employee_id, '')), ''),
      v_department,
      nullif(trim(coalesce(p_qualification, '')), ''),
      p_department_id
    )
    on conflict (profile_id) do update
      set employee_id   = excluded.employee_id,
          department    = excluded.department,
          qualification = excluded.qualification,
          department_id = excluded.department_id;
  end if;

  perform public.write_audit_log(
    'CREATED', 'profile', p_user_id,
    format('Created %s account for %s', lower(p_role::text), trim(p_full_name)),
    jsonb_build_object('role', p_role, 'status', p_status, 'created_by_admin', true)
  );

  return v_profile;
end;
$$;

grant execute on function public.admin_create_user(
  uuid, public.app_role, text, public.account_status, text,
  text, uuid, uuid, uuid, uuid, text, text
) to authenticated;
