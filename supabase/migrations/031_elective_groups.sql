-- Module 02 (Admin) — Elective groups (Phase 5a)
--
-- RUN THIS AFTER 030.
--
-- THE PROBLEM THIS SOLVES
--
-- program_curriculum.is_elective (migration 027) is a bare boolean. It can say
-- "CS340 is an elective of BSCS semester 1" and "CS420 is an elective of BSCS
-- semester 1", and that is the whole of what it can say. It cannot express the
-- rule every real curriculum actually has:
--
--     choose ONE of { CS340, CS420 }
--
-- So nothing — not the admin UI, not a future student registration screen, not
-- the database — knows whether a student takes one of them, both, or neither.
-- Any elective selection built on top of this would be guessing.
--
-- WHAT THIS MIGRATION DOES, AND DELIBERATELY DOES NOT
--
-- It adds the RULE, and the admin's means of defining it. That is all.
--
--   Adds:     elective_groups, program_curriculum.elective_group_id,
--             choose_min / choose_max, and the constraints that keep a group
--             and the subjects in it inside the same programme and semester.
--
--   Does NOT: student_select_electives(), elective_windows, or any student
--             registration surface. Those are 5b and 5c.
--
--   Does NOT touch section_enrollments or subject_enrollments. Core enrolment
--             is unchanged: enroll_student_in_section() still reads
--             `not is_elective` and is not modified here. A student placed in
--             a section gets exactly the core subjects they got yesterday.
--
-- THE LOCK RULE, RECORDED FOR 5b
--
-- The agreed rule for when a student may change an elective is:
--
--     while the registration window is open, OR until the first test for that
--     subject is published — whichever happens first.
--
-- It is written down here because this is where the concept is introduced, but
-- it is NOT implemented in this migration. Enforcing it needs
-- student_select_electives() and elective_windows, both of which are 5b.
--
-- ADDITIVE ONLY. No table is dropped, no column is dropped, no existing column
-- changes type or nullability. Existing elective rows (which have no group)
-- remain valid — a null group means "offered, not yet grouped", which is what
-- every elective in the database is today.

-- ---------------------------------------------------------------------
-- 1. The groups
-- ---------------------------------------------------------------------

create table if not exists public.elective_groups (
  id uuid primary key default gen_random_uuid(),

  -- Scoped exactly like program_curriculum: a property of the PROGRAMME and a
  -- semester NUMBER, not of a session-scoped semesters row. Keeping the two
  -- keyed the same way is what lets a group and its subjects be checked
  -- against each other by a foreign key rather than a trigger.
  program_id uuid not null references public.programs (id) on delete cascade,
  semester_number smallint not null,

  name text not null,

  -- How many of the group's subjects a student must take.
  --
  -- Both are stored rather than a single "choose N" because real curricula use
  -- ranges ("choose 1 or 2 of these 4"). Equal values express the common case.
  -- choose_min = 0 is meaningful: an optional group nobody is required to take.
  choose_min smallint not null default 1,
  choose_max smallint not null default 1,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint elective_groups_semester_range check (semester_number between 1 and 12),
  constraint elective_groups_name_not_blank check (length(trim(name)) > 0),
  constraint elective_groups_choose_min_range check (choose_min >= 0 and choose_min <= 20),
  constraint elective_groups_choose_max_range check (choose_max >= 1 and choose_max <= 20),
  constraint elective_groups_choose_order check (choose_max >= choose_min),

  constraint elective_groups_unique_name unique (program_id, semester_number, name)
);

comment on table public.elective_groups is
  'A "choose N of these" rule for one programme-semester. Subjects join a group '
  'through program_curriculum.elective_group_id. Defining the rule is all this '
  'does — acting on it is Phase 5b.';

-- The target of the composite foreign key below. Redundant with the primary
-- key on its own, but a composite FK can only reference a unique constraint
-- that covers exactly the columns it names.
alter table public.elective_groups
  drop constraint if exists elective_groups_scope_key;
alter table public.elective_groups
  add constraint elective_groups_scope_key unique (id, program_id, semester_number);

create index if not exists elective_groups_program_idx
  on public.elective_groups (program_id, semester_number);

drop trigger if exists set_elective_groups_updated_at on public.elective_groups;
create trigger set_elective_groups_updated_at
  before update on public.elective_groups
  for each row execute function public.set_updated_at();

-- Same RLS shape as every other academic reference table (migration 011):
-- readable by any signed-in user, writable only by an admin. These carry no
-- privilege meaning, so RLS is the authorization rather than a bespoke RPC.
alter table public.elective_groups enable row level security;
grant select on public.elective_groups to authenticated;
grant insert, update, delete on public.elective_groups to authenticated;

drop policy if exists elective_groups_select_all on public.elective_groups;
create policy elective_groups_select_all on public.elective_groups
  for select to authenticated using (true);

drop policy if exists elective_groups_write_admin on public.elective_groups;
create policy elective_groups_write_admin on public.elective_groups
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop trigger if exists audit_elective_groups on public.elective_groups;
create trigger audit_elective_groups
  after insert or update or delete on public.elective_groups
  for each row execute function public.audit_row_change('elective_groups');

-- ---------------------------------------------------------------------
-- 2. Attaching a subject to a group
-- ---------------------------------------------------------------------

alter table public.program_curriculum
  add column if not exists elective_group_id uuid;

comment on column public.program_curriculum.elective_group_id is
  'The elective group this subject belongs to, or NULL. NULL on a core row is '
  'required; NULL on an elective row means "offered but not yet grouped", '
  'which is what every elective predating this migration is.';

-- A core subject is not a choice, so it cannot belong to a group of choices.
alter table public.program_curriculum
  drop constraint if exists program_curriculum_group_requires_elective;
alter table public.program_curriculum
  add constraint program_curriculum_group_requires_elective
    check (elective_group_id is null or is_elective);

-- The group must belong to the SAME programme and semester as the curriculum
-- row pointing at it. Expressed as a composite foreign key rather than a
-- trigger, so a BSCS semester 1 subject cannot be filed under a BSEE semester 3
-- group no matter which layer is writing.
--
-- MATCH SIMPLE (the default) skips the check entirely when elective_group_id is
-- NULL, which is exactly the behaviour a nullable group needs.
--
-- ON DELETE RESTRICT, not SET NULL: deleting a group that subjects still belong
-- to should be refused and corrected deliberately, the same way migration 015
-- refuses to delete a teacher_assignment that tests depend on. The admin UI
-- already renders that rejection as "This record is still in use and cannot be
-- deleted."
alter table public.program_curriculum
  drop constraint if exists program_curriculum_group_scope;
alter table public.program_curriculum
  add constraint program_curriculum_group_scope
    foreign key (elective_group_id, program_id, semester_number)
    references public.elective_groups (id, program_id, semester_number)
    on delete restrict;

create index if not exists program_curriculum_group_idx
  on public.program_curriculum (elective_group_id)
  where elective_group_id is not null;

-- ---------------------------------------------------------------------
-- 3. The curriculum save learns about groups
-- ---------------------------------------------------------------------
-- Identical to migration 028 in structure and contract. The only change is that
-- an entry may now carry elective_group_id, which participates in the diff like
-- is_elective does — moving a subject between groups counts as "changed", not
-- as a remove plus an add.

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
  v_bad_group text;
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

  if exists (
    select 1
    from jsonb_to_recordset(p_entries)
      as d(subject_id uuid, is_elective boolean, elective_group_id uuid)
    where d.subject_id is null
  ) then
    raise exception 'Every entry needs a subject' using errcode = '22023';
  end if;

  select count(*), count(distinct d.subject_id)
    into v_entry_count, v_distinct_count
  from jsonb_to_recordset(p_entries)
    as d(subject_id uuid, is_elective boolean, elective_group_id uuid);

  if v_entry_count <> v_distinct_count then
    raise exception 'The same subject is listed more than once' using errcode = '22023';
  end if;

  select string_agg(d.subject_id::text, ', ') into v_unknown
  from jsonb_to_recordset(p_entries)
    as d(subject_id uuid, is_elective boolean, elective_group_id uuid)
  where not exists (select 1 from public.subjects s where s.id = d.subject_id);

  if v_unknown is not null then
    raise exception 'Unknown subject: %', v_unknown using errcode = '23503';
  end if;

  -- A core subject cannot sit in a group of choices. The CHECK constraint
  -- enforces this too; catching it here names the subject instead of leaving
  -- the admin with a constraint name.
  select string_agg(s.code, ', ') into v_bad_group
  from jsonb_to_recordset(p_entries)
    as d(subject_id uuid, is_elective boolean, elective_group_id uuid)
  join public.subjects s on s.id = d.subject_id
  where d.elective_group_id is not null and not coalesce(d.is_elective, false);

  if v_bad_group is not null then
    raise exception 'A core subject cannot belong to an elective group: %', v_bad_group
      using errcode = '22023';
  end if;

  -- The group must belong to this same programme and semester. The composite
  -- foreign key would reject it anyway; this says which group is wrong.
  select string_agg(distinct d.elective_group_id::text, ', ') into v_bad_group
  from jsonb_to_recordset(p_entries)
    as d(subject_id uuid, is_elective boolean, elective_group_id uuid)
  where d.elective_group_id is not null
    and not exists (
      select 1 from public.elective_groups g
      where g.id = d.elective_group_id
        and g.program_id = p_program_id
        and g.semester_number = p_semester_number
    );

  if v_bad_group is not null then
    raise exception 'Elective group does not belong to this programme and semester: %', v_bad_group
      using errcode = '23503';
  end if;

  -- ---- apply --------------------------------------------------------
  -- One summary entry replaces the per-row ones; see audit_row_change() in
  -- migration 028 for why this is safe and why it cannot leak.
  perform set_config('app.suppress_row_audit', 'on', true);

  with removed as (
    delete from public.program_curriculum pc
    where pc.program_id = p_program_id
      and pc.semester_number = p_semester_number
      and not exists (
        select 1
        from jsonb_to_recordset(p_entries)
          as d(subject_id uuid, is_elective boolean, elective_group_id uuid)
        where d.subject_id = pc.subject_id
      )
    returning 1
  )
  select count(*)::int into v_removed from removed;

  -- Moving a subject between groups is a change, not a delete plus an insert,
  -- so elective_group_id is compared the same way is_elective is.
  with changed as (
    update public.program_curriculum pc
    set is_elective = coalesce(d.is_elective, false),
        elective_group_id = case when coalesce(d.is_elective, false)
                                 then d.elective_group_id else null end
    from jsonb_to_recordset(p_entries)
      as d(subject_id uuid, is_elective boolean, elective_group_id uuid)
    where pc.program_id = p_program_id
      and pc.semester_number = p_semester_number
      and pc.subject_id = d.subject_id
      and (
        pc.is_elective is distinct from coalesce(d.is_elective, false)
        or pc.elective_group_id is distinct from
           (case when coalesce(d.is_elective, false) then d.elective_group_id else null end)
      )
    returning 1
  )
  select count(*)::int into v_updated from changed;

  with added as (
    insert into public.program_curriculum
      (program_id, semester_number, subject_id, is_elective, elective_group_id)
    select p_program_id, p_semester_number, d.subject_id,
           coalesce(d.is_elective, false),
           case when coalesce(d.is_elective, false) then d.elective_group_id else null end
    from jsonb_to_recordset(p_entries)
      as d(subject_id uuid, is_elective boolean, elective_group_id uuid)
    on conflict (program_id, semester_number, subject_id) do nothing
    returning 1
  )
  select count(*)::int into v_added from added;

  -- ---- report -------------------------------------------------------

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
  'single transaction. Entries may carry elective_group_id. Idempotent: the '
  'client sends desired state, not operations.';

-- ---------------------------------------------------------------------
-- Verification
-- ---------------------------------------------------------------------
-- Unguarded on purpose: a migration run in the SQL editor has no auth.uid(),
-- so anything calling assert_admin() would end the script with
-- "Not authenticated" and roll it back.

select 'elective_groups table' as check,
       (select count(*) from information_schema.tables
        where table_schema = 'public' and table_name = 'elective_groups')::text as value
union all
select 'program_curriculum.elective_group_id column',
       (select count(*) from information_schema.columns
        where table_schema = 'public' and table_name = 'program_curriculum'
          and column_name = 'elective_group_id')::text
union all
select 'scope + core-only constraints (expect 2)',
       (select count(*) from pg_constraint
        where conname in ('program_curriculum_group_scope',
                          'program_curriculum_group_requires_elective'))::text
union all
select 'admin_save_semester_curriculum overloads (must be 1)',
       (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public' and p.proname = 'admin_save_semester_curriculum')::text
union all
select 'existing elective rows now needing a group (informational)',
       (select count(*) from public.program_curriculum
        where is_elective and elective_group_id is null)::text;
