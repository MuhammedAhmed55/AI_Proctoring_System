-- Module 07 (Evidence & Review) — enum labels only
--
-- RUN THIS FILE ON ITS OWN, BEFORE 026.
--
-- Postgres refuses to use a new enum label in the same transaction that adds
-- it, and the Supabase SQL editor wraps whatever you paste in one transaction.
-- Migration 021 exists for the same reason. Keeping the labels here means 026
-- can be re-run freely without fighting that rule.

alter type public.notification_kind add value if not exists 'TEST_ACCEPTED';
alter type public.notification_kind add value if not exists 'TEST_REJECTED';
alter type public.notification_kind add value if not exists 'TEACHER_FEEDBACK';
alter type public.notification_kind add value if not exists 'PROCTORING_REVIEW_COMPLETED';

-- ---------------------------------------------------------------------
-- Verification
-- ---------------------------------------------------------------------
-- Expect nine labels. Run 026 next.

select enumlabel
from pg_enum e
join pg_type t on t.oid = e.enumtypid
where t.typname = 'notification_kind'
order by e.enumsortorder;
