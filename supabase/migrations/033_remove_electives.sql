-- Module 02/04 — Removing electives
--
-- RUN THIS AFTER 032.
--
-- WHY
--
-- Phases 5a–5c built elective groups, a registration window and a student
-- selection flow. The product decision is that a curriculum is simply a set of
-- subjects every student in the semester takes. No choice, no groups, no
-- window. So the concept is withdrawn.
--
-- WHAT THIS DOES
--
--   1. Every curriculum row becomes CORE. Nothing is deleted — a subject an
--      admin put in a semester stays in that semester and is now taught to
--      everyone in it. Unchecking it in the curriculum editor is one click, and
--      that is the deliberate way to remove one.
--
--   2. admin_save_semester_curriculum() stops accepting the two elective
--      fields. It keeps its signature, so nothing calling it breaks; it simply
--      writes is_elective = false and elective_group_id = null whatever the
--      client sends. A stale browser tab cannot reintroduce an elective.
--
--   3. Every student-facing and admin-facing elective FUNCTION is dropped,
--      including student_select_electives() — a student-callable write path
--      that must not outlive the feature it served.
--
-- WHAT THIS DELIBERATELY DOES NOT DO
--
-- The tables elective_groups and elective_windows, and the columns
-- program_curriculum.is_elective and .elective_group_id, are LEFT IN PLACE,
-- empty and unreferenced.
--
-- Dropping them is irreversible and buys nothing today: no code reads them
-- after this migration, so they cost a few bytes and no behaviour. Keeping them
-- for now means reversing this decision is re-running 031 and 032 rather than
-- rebuilding them. Say the word and a follow-up migration drops them.
--
-- The one thing that MATTERS about leaving is_elective behind is that a row
-- with is_elective = true would be silently skipped by
-- enroll_student_in_section() — exactly the class of invisible bug this
-- project has spent several migrations removing. Step 1 sets every existing
-- row to false and step 2 makes it impossible to write true, so the column is
-- inert rather than dangerous.

-- ---------------------------------------------------------------------
-- 1. Every curriculum row is core
-- ---------------------------------------------------------------------

update public.program_curriculum
set is_elective = false,
    elective_group_id = null
where is_elective or elective_group_id is not null;

-- ---------------------------------------------------------------------
-- 2. The curriculum save stops writing electives
-- ---------------------------------------------------------------------
-- Same signature as migration 031, so no call site changes and no overload is
-- created. Entries may still CARRY is_elective / elective_group_id — a browser
-- that has not been reloaded will send them — and both are ignored rather than
-- rejected, so an in-flight save from an old tab succeeds as a core save
-- instead of failing with a message about a feature that no longer exists.

create or replace function public.admin_save_semester_curriculum(
  p_program_id uuid,
  p_semester_number smallint,
  p_entries jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin uuid := public.assert_admin();
  v_program_code text;
  v_entry_count int;
  v_distinct_count int;
  v_unknown text;
  v_added int;
  v_removed int;
  v_updated int;
  v_core int;
  v_credits int;
begin
  -- ---- validate -----------------------------------------------------

  if p_entries is null then
    raise exception 'No curriculum was provided' using errcode = '22023';
  end if;

  if jsonb_typeof(p_entries) <> 'array' then
    raise exception 'Curriculum must be a list of subjects' using errcode = '22023';
  end if;

  if p_semester_number is null or p_semester_number not between 1 and 12 then
    raise exception 'Semester must be between 1 and 12' using errcode = '22023';
  end if;

  select code into v_program_code from public.programs where id = p_program_id;
  if not found then
    raise exception 'Programme not found' using errcode = 'P0002';
  end if;

  if exists (
    select 1 from jsonb_to_recordset(p_entries) as d(subject_id uuid)
    where d.subject_id is null
  ) then
    raise exception 'Every entry needs a subject' using errcode = '22023';
  end if;

  select count(*), count(distinct d.subject_id)
    into v_entry_count, v_distinct_count
  from jsonb_to_recordset(p_entries) as d(subject_id uuid);

  if v_entry_count <> v_distinct_count then
    raise exception 'The same subject is listed more than once' using errcode = '22023';
  end if;

  select string_agg(d.subject_id::text, ', ') into v_unknown
  from jsonb_to_recordset(p_entries) as d(subject_id uuid)
  where not exists (select 1 from public.subjects s where s.id = d.subject_id);

  if v_unknown is not null then
    raise exception 'Unknown subject: %', v_unknown using errcode = '23503';
  end if;

  -- ---- apply --------------------------------------------------------
  -- One summary audit entry instead of one per row; see migration 028.
  perform set_config('app.suppress_row_audit', 'on', true);

  with removed as (
    delete from public.program_curriculum pc
    where pc.program_id = p_program_id
      and pc.semester_number = p_semester_number
      and not exists (
        select 1 from jsonb_to_recordset(p_entries) as d(subject_id uuid)
        where d.subject_id = pc.subject_id
      )
    returning 1
  )
  select count(*)::int into v_removed from removed;

  -- Every subject is core now, so the only thing an existing row can need is
  -- correcting away from a state this migration has already cleared. Kept so a
  -- row written before 033 (or by a direct SQL edit) is normalised on save.
  with changed as (
    update public.program_curriculum pc
    set is_elective = false,
        elective_group_id = null
    from jsonb_to_recordset(p_entries) as d(subject_id uuid)
    where pc.program_id = p_program_id
      and pc.semester_number = p_semester_number
      and pc.subject_id = d.subject_id
      and (pc.is_elective or pc.elective_group_id is not null)
    returning 1
  )
  select count(*)::int into v_updated from changed;

  with added as (
    insert into public.program_curriculum
      (program_id, semester_number, subject_id, is_elective, elective_group_id)
    select p_program_id, p_semester_number, d.subject_id, false, null
    from jsonb_to_recordset(p_entries) as d(subject_id uuid)
    on conflict (program_id, semester_number, subject_id) do nothing
    returning 1
  )
  select count(*)::int into v_added from added;

  -- ---- report -------------------------------------------------------

  select count(*)::int, coalesce(sum(s.credit_hours), 0)::int
  into v_core, v_credits
  from public.program_curriculum pc
  join public.subjects s on s.id = pc.subject_id
  where pc.program_id = p_program_id
    and pc.semester_number = p_semester_number;

  if v_added > 0 or v_removed > 0 or v_updated > 0 then
    perform public.write_audit_log(
      'UPDATED', 'program_curriculum', null,
      format('%s semester %s curriculum: %s added, %s removed, %s changed',
             v_program_code, p_semester_number, v_added, v_removed, v_updated),
      jsonb_build_object(
        'program_id', p_program_id,
        'semester_number', p_semester_number,
        'added', v_added,
        'removed', v_removed,
        'updated', v_updated,
        'core_subjects', v_core
      )
    );
  end if;

  -- elective_subjects is kept in the payload, always 0, so a browser that has
  -- not reloaded still finds the field it expects instead of rendering NaN.
  return jsonb_build_object(
    'added', v_added,
    'removed', v_removed,
    'updated', v_updated,
    'core_subjects', v_core,
    'elective_subjects', 0,
    'core_credit_hours', v_credits
  );
end;
$$;

revoke all on function public.admin_save_semester_curriculum(uuid, smallint, jsonb)
  from public, anon;
grant execute on function public.admin_save_semester_curriculum(uuid, smallint, jsonb)
  to authenticated;

comment on function public.admin_save_semester_curriculum(uuid, smallint, jsonb) is
  'Replaces one programme-semester curriculum with the supplied set, in a '
  'single transaction. Every subject is core; elective fields in the payload '
  'are ignored. Idempotent: the client sends desired state, not operations.';

-- ---------------------------------------------------------------------
-- 3. Remove the elective functions
-- ---------------------------------------------------------------------
-- student_select_electives first: it is the only student-callable WRITE path
-- among these, and leaving it reachable after the feature is withdrawn would
-- be a live endpoint nothing in the product accounts for.

drop function if exists public.student_select_electives(uuid[]);
drop function if exists public.student_elective_options();
drop function if exists public.student_current_section();
drop function if exists public.admin_list_elective_windows();
drop function if exists public.elective_subject_locked(uuid, uuid);
drop function if exists public.elective_window_state(uuid);

-- ---------------------------------------------------------------------
-- Verification
-- ---------------------------------------------------------------------

select 'curriculum rows still marked elective (must be 0)' as check,
       (select count(*) from public.program_curriculum where is_elective)::text as value
union all
select 'curriculum rows still in a group (must be 0)',
       (select count(*) from public.program_curriculum where elective_group_id is not null)::text
union all
select 'elective functions remaining (must be 0)',
       (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public'
          and p.proname in ('student_select_electives','student_elective_options',
                            'student_current_section','admin_list_elective_windows',
                            'elective_subject_locked','elective_window_state'))::text
union all
select 'admin_save_semester_curriculum overloads (must be 1)',
       (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public' and p.proname = 'admin_save_semester_curriculum')::text
union all
select 'core subjects now in the curriculum',
       (select count(*) from public.program_curriculum)::text;
