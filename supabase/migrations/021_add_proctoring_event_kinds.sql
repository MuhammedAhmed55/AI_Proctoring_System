-- Module 05 (AI Proctoring) — New observation kinds
--
-- RUN THIS BEFORE 022, AND ON ITS OWN.
--
-- Postgres refuses to USE a new enum label in the same transaction that adds
-- it, and the Supabase SQL Editor wraps a script in one transaction. Keeping
-- the ALTER TYPE statements in their own migration means 022 can reference
-- LOOKING_AWAY and FACE_ABSENT freely.
--
-- LOOKING_AWAY and FACE_ABSENT have no existing equivalent. Multiple people in
-- frame deliberately reuses MULTIPLE_FACE_DETECTED: it is the same concern the
-- teacher already toggles and thresholds, so a second kind would split one
-- setting across two counters.
--
-- Safe to re-run.

do $$
begin
  if not exists (
    select 1 from pg_enum e
    join pg_type t on t.oid = e.enumtypid
    where t.typname = 'proctoring_event_kind' and e.enumlabel = 'LOOKING_AWAY'
  ) then
    alter type public.proctoring_event_kind add value 'LOOKING_AWAY';
  end if;
end $$;

do $$
begin
  if not exists (
    select 1 from pg_enum e
    join pg_type t on t.oid = e.enumtypid
    where t.typname = 'proctoring_event_kind' and e.enumlabel = 'FACE_ABSENT'
  ) then
    alter type public.proctoring_event_kind add value 'FACE_ABSENT';
  end if;
end $$;

-- Verification — expect both new labels present.
select e.enumlabel
from pg_enum e join pg_type t on t.oid = e.enumtypid
where t.typname = 'proctoring_event_kind'
order by e.enumsortorder;
