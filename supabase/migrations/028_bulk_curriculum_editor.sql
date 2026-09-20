-- Module 02 (Admin) — Set-based curriculum editing
--
-- RUN THIS AFTER 027.
--
-- THE PROBLEM THIS SOLVES
--
-- Migration 027 made the curriculum a real record, which removed the per-student
-- enrolment burden. It left the curriculum itself as a row-at-a-time form:
-- pick a programme, pick a semester, pick ONE subject, mark core/elective, save,
-- repeat. A six-subject semester is six round trips through a dialog, and
-- there is no moment at which the admin sees the semester as a whole — which is
-- the only way anyone actually thinks about a curriculum.
--
-- Worse, it has no transaction boundary. Adding four subjects and removing one
-- is five independent writes; a failure halfway leaves a semester that is
-- neither the old curriculum nor the new one, and nothing says so.
--
-- THE FIX
--
-- One function that takes the DESIRED STATE of a whole semester and makes the
-- table match it, atomically. The client sends what the curriculum should BE,
-- not a list of operations to perform. That distinction is what makes it safe
-- to re-submit: a double-click, a stale tab or a retried request all converge
-- on the same result instead of compounding.
--
-- Nothing is dropped. program_curriculum keeps its shape, its constraints, its
-- RLS and its audit trigger, and the generic CRUD route still works. This adds
-- a second, better way in.

-- ---------------------------------------------------------------------
-- 1. Let a bulk operation own its own audit entry
-- ---------------------------------------------------------------------
-- audit_row_change() (migration 012) writes one log line per ROW, which is
-- right for a form that edits one row. A six-subject curriculum save would
-- produce six "Created program_curriculum" lines carrying no programme, no
-- semester and no sense of what changed — noise that makes the real entries
-- harder to find.
--
-- So a bulk caller may suppress the per-row lines and write one summary
-- instead. The flag is set with set_config(..., true), which scopes it to the
-- CURRENT TRANSACTION: it cannot leak into a later statement, cannot be left
-- switched on, and is invisible to concurrent sessions. A client cannot set it
-- either — it is only ever set inside a SECURITY DEFINER function that has
-- already passed assert_admin().
--
-- Every other audited table keeps its existing behaviour unchanged, because
-- nothing else sets the flag.

create or replace function public.audit_row_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_entity text := tg_argv[0];
  v_action public.audit_action;
  v_row jsonb;
  v_id uuid;
  v_label text;
begin
  -- A bulk operation is writing its own, more meaningful, summary entry.
  if coalesce(current_setting('app.suppress_row_audit', true), '') = 'on' then
    return null;
  end if;

  if tg_op = 'DELETE' then
    v_action := 'DELETED'; v_row := to_jsonb(old);
  elsif tg_op = 'UPDATE' then
    v_action := 'UPDATED'; v_row := to_jsonb(new);
  else
    v_action := 'CREATED'; v_row := to_jsonb(new);
  end if;

  v_id := (v_row ->> 'id')::uuid;

  -- Best-effort human label; not every table has all of these columns, and
  -- reading them off the jsonb avoids referencing a column that isn't there.
  v_label := coalesce(v_row ->> 'name', v_row ->> 'title', v_row ->> 'code');

  perform public.write_audit_log(
    v_action, v_entity, v_id,
    format('%s %s%s',
      initcap(lower(v_action::text)), v_entity,
      case when v_label is null then '' else ' "' || v_label || '"' end),
    '{}'::jsonb
  );

  return null; -- AFTER trigger: return value is ignored
end;
$$;

-- ---------------------------------------------------------------------
-- 2. Save a whole semester's curriculum
-- ---------------------------------------------------------------------

/**
 * Make one programme-semester's curriculum match `p_entries` exactly.
 *
 * p_entries is a JSON array of { subject_id, is_elective }. Subjects present
 * in the table but absent from the array are REMOVED; subjects whose
 * is_elective differs are UPDATED; the rest are INSERTed. An empty array
 * clears the semester, which is a legitimate thing to want and is why the
 * argument is not allowed to be null — null means "the client forgot", empty
 * means "the client meant it", and those must not be the same request.
 *
 * Idempotent. Re-submitting the same set reports 0/0/0 and touches nothing,
 * so a double-submitted form cannot duplicate or churn rows. The whole diff
 * runs in the caller's transaction: either the semester ends up exactly as
 * described, or it is untouched.
 *
 * Returns a summary the UI shows back to the admin, so "saved" is never a
 * claim the admin has to take on trust — it states what actually changed.
 */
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
  v_elective int;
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

  -- The desired state is read straight out of the argument each time it is
  -- needed, rather than staged in a temporary table. A temp table would
  -- survive a second call inside the same transaction and silently mix two
  -- semesters' worth of intent together.
  --
  -- is_elective is coalesced rather than required: a client that sends only
  -- subject ids means "all core", which is the common case and a reasonable
  -- thing to let it say briefly.

  -- A subject listed twice is ambiguous — as core and as elective, which one
  -- did they mean? Refuse rather than let the unique constraint pick for us.
  select count(*), count(distinct d.subject_id)
    into v_entry_count, v_distinct_count
  from jsonb_to_recordset(p_entries) as d(subject_id uuid, is_elective boolean);

  -- count(distinct) ignores nulls, so a missing subject_id would otherwise be
  -- reported as a duplicate — a confusing message for a different mistake.
  -- Checked first so the duplicate test below only ever fires for real ones.
  if exists (
    select 1
    from jsonb_to_recordset(p_entries) as d(subject_id uuid, is_elective boolean)
    where d.subject_id is null
  ) then
    raise exception 'Every entry needs a subject' using errcode = '22023';
  end if;

  if v_entry_count <> v_distinct_count then
    raise exception 'The same subject is listed more than once' using errcode = '22023';
  end if;

  -- Named rather than counted: "Subject not found" gives the admin nothing to
  -- act on when they are looking at a list of thirty.
  select string_agg(d.subject_id::text, ', ') into v_unknown
  from jsonb_to_recordset(p_entries) as d(subject_id uuid, is_elective boolean)
  where not exists (select 1 from public.subjects s where s.id = d.subject_id);

  if v_unknown is not null then
    raise exception 'Unknown subject: %', v_unknown using errcode = '23503';
  end if;

  -- ---- apply --------------------------------------------------------
  -- One summary entry replaces the per-row ones. See audit_row_change() above.
  --
  -- Two properties make this safe, and both are worth stating because neither
  -- is obvious. The third argument scopes the setting to the transaction, so
  -- it cannot outlive this request. And because THIS function carries a SET
  -- clause (search_path), Postgres opens a GUC nesting level for the call and
  -- unwinds every setting made inside it when the function returns — so the
  -- flag is already gone by the time control leaves here, whatever the caller
  -- does next. The AFTER triggers fire inside the statements below, while it
  -- is still in force, which is the only window that matters.
  perform set_config('app.suppress_row_audit', 'on', true);

  with removed as (
    delete from public.program_curriculum pc
    where pc.program_id = p_program_id
      and pc.semester_number = p_semester_number
      and not exists (
        select 1
        from jsonb_to_recordset(p_entries) as d(subject_id uuid, is_elective boolean)
        where d.subject_id = pc.subject_id
      )
    returning 1
  )
  select count(*)::int into v_removed from removed;

  with changed as (
    update public.program_curriculum pc
    set is_elective = coalesce(d.is_elective, false)
    from jsonb_to_recordset(p_entries) as d(subject_id uuid, is_elective boolean)
    where pc.program_id = p_program_id
      and pc.semester_number = p_semester_number
      and pc.subject_id = d.subject_id
      and pc.is_elective is distinct from coalesce(d.is_elective, false)
    returning 1
  )
  select count(*)::int into v_updated from changed;

  with added as (
    insert into public.program_curriculum (program_id, semester_number, subject_id, is_elective)
    select p_program_id, p_semester_number, d.subject_id, coalesce(d.is_elective, false)
    from jsonb_to_recordset(p_entries) as d(subject_id uuid, is_elective boolean)
    on conflict (program_id, semester_number, subject_id) do nothing
    returning 1
  )
  select count(*)::int into v_added from added;

  -- ---- report -------------------------------------------------------
  -- Read back from the table rather than counted off the argument, so the
  -- figures describe what is actually stored and not what was merely asked
  -- for. Credit hours come from subjects, the one place they are defined.

  select
    count(*) filter (where not pc.is_elective)::int,
    count(*) filter (where pc.is_elective)::int,
    coalesce(sum(s.credit_hours) filter (where not pc.is_elective), 0)::int
  into v_core, v_elective, v_credits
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
        'core_subjects', v_core,
        'elective_subjects', v_elective
      )
    );
  end if;

  return jsonb_build_object(
    'added', v_added,
    'removed', v_removed,
    'updated', v_updated,
    'core_subjects', v_core,
    'elective_subjects', v_elective,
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
  'single transaction. Idempotent: the client sends desired state, not '
  'operations, so a re-submitted request converges rather than compounding.';

-- ---------------------------------------------------------------------
-- Verification
-- ---------------------------------------------------------------------

select 'admin_save_semester_curriculum' as object,
       (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public' and p.proname = 'admin_save_semester_curriculum')::text as present
union all
-- Must still be exactly 1 — the audit function was replaced, not duplicated.
select 'audit_row_change (must be 1)',
       (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public' and p.proname = 'audit_row_change')::text
union all
select 'program_curriculum rows',
       (select count(*) from public.program_curriculum)::text;
