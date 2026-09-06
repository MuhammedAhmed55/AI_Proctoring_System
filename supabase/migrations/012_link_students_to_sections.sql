-- Module 02 (Admin) — Reconcile onboarding text with the real academic tables,
-- and audit academic changes.
--
-- Migration 003 stored the student's academic answers as free TEXT and left a
-- note to migrate them to FKs "in a follow-up migration that backfills from
-- these text columns". This is that migration — with one deliberate change of
-- plan: the text columns are KEPT, not dropped.
--
-- Why: the text is what the student actually typed ("CS", "Computer Sci",
-- "comp-sci"). An automated backfill would have to guess which department row
-- each string means, and a wrong guess silently mis-assigns a student. So the
-- FK columns start NULL and an admin links each student to a real section
-- deliberately, with the original text still visible beside it as evidence.
-- Nothing is lost and nothing is guessed.

alter table public.student_onboarding_profiles
  add column if not exists department_id uuid references public.departments (id) on delete set null,
  add column if not exists program_id uuid references public.programs (id) on delete set null,
  add column if not exists academic_session_id uuid references public.academic_sessions (id) on delete set null,
  add column if not exists section_id uuid references public.sections (id) on delete set null;

alter table public.teacher_onboarding_profiles
  add column if not exists department_id uuid references public.departments (id) on delete set null;

comment on column public.student_onboarding_profiles.department_id is
  'Admin-verified link to a real department. The adjacent `department` text '
  'column remains the student''s original free-text submission — keep both.';

create index if not exists student_onboarding_section_idx
  on public.student_onboarding_profiles (section_id);

-- ---------------------------------------------------------------------
-- Audit trail for academic + assignment changes
-- ---------------------------------------------------------------------
-- So "Recent activity" on the dashboard reflects structural edits, not just
-- user approvals. Generic across tables: the entity label comes from TG_ARGV.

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

do $$
declare
  t text;
begin
  foreach t in array array[
    'departments', 'programs', 'academic_sessions', 'semesters', 'sections', 'subjects'
  ]
  loop
    execute format('drop trigger if exists audit_%I on public.%I', t, t);
    execute format(
      'create trigger audit_%I after insert or update or delete on public.%I
         for each row execute function public.audit_row_change(%L)', t, t, t);
  end loop;
end $$;

-- Assignment tables get ASSIGNED/UNASSIGNED rather than CREATED/DELETED.
create or replace function public.audit_assignment_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_entity text := tg_argv[0];
begin
  if tg_op = 'INSERT' then
    perform public.write_audit_log('ASSIGNED', v_entity, new.id, format('Created %s', v_entity), to_jsonb(new));
    return new;
  else
    perform public.write_audit_log('UNASSIGNED', v_entity, old.id, format('Removed %s', v_entity), to_jsonb(old));
    return old;
  end if;
end;
$$;

do $$
declare
  t text;
begin
  foreach t in array array['teacher_assignments', 'section_enrollments', 'subject_enrollments']
  loop
    execute format('drop trigger if exists audit_%I on public.%I', t, t);
    execute format(
      'create trigger audit_%I after insert or delete on public.%I
         for each row execute function public.audit_assignment_change(%L)', t, t, t);
  end loop;
end $$;
