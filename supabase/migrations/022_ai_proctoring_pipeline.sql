-- Module 05 (AI Proctoring) — Vision pipeline schema
--
-- Run migration 021 first: it adds the LOOKING_AWAY and FACE_ABSENT enum
-- labels this file relies on.
--
-- This EXTENDS the proctoring tables from migrations 015 and 018 rather than
-- adding a parallel set. Specifically:
--
--   * test_attempts is already the exam session (student, test, started_at,
--     submitted_at, status) plus the violation counters, so no exam_sessions
--     table is created.
--   * proctoring_events is already the event log, so the vision pipeline
--     writes to it. It gains the fields a CV event needs — confidence,
--     duration and severity — which browser-reported events simply leave null.
--
-- The pipeline runs in FastAPI under the service role, so the functions below
-- are the write path: they keep the event log and the counters on
-- test_attempts in step, exactly as student_record_proctoring_event() does for
-- browser-side events.

-- ---------------------------------------------------------------------
-- 2. Event detail
-- ---------------------------------------------------------------------

alter table public.proctoring_events
  -- Model confidence, 0-1. Null for browser events, which are certainties
  -- rather than predictions.
  add column if not exists confidence real,
  -- How long the condition persisted. The violation engine opens an event when
  -- a condition is confirmed and closes it when the condition clears, so one
  -- five-second phone sighting is one row, not twenty-five.
  add column if not exists duration_seconds real,
  add column if not exists severity text,
  add column if not exists ended_at timestamptz;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'proctoring_events_severity_valid'
  ) then
    alter table public.proctoring_events
      add constraint proctoring_events_severity_valid
      check (severity is null or severity in ('LOW', 'MEDIUM', 'HIGH'));
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'proctoring_events_confidence_range'
  ) then
    alter table public.proctoring_events
      add constraint proctoring_events_confidence_range
      check (confidence is null or (confidence >= 0 and confidence <= 1));
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 3. Attempt-level risk and counters
-- ---------------------------------------------------------------------

alter table public.test_attempts
  -- 0-100. Review priority, NOT a probability of cheating — see risk_engine.py
  -- and the wording rules the report generator is held to.
  add column if not exists risk_score smallint,
  add column if not exists looking_away_events int not null default 0,
  add column if not exists face_absent_events int not null default 0,
  -- Set while a proctoring WebSocket is attached, so a teacher can tell a
  -- monitored attempt from an unmonitored one.
  add column if not exists proctoring_active boolean not null default false;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'test_attempts_risk_range') then
    alter table public.test_attempts
      add constraint test_attempts_risk_range
      check (risk_score is null or (risk_score >= 0 and risk_score <= 100));
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 4. Per-test thresholds for the new detectors
-- ---------------------------------------------------------------------
-- Seconds a condition must persist before it becomes an event. Kept per test,
-- beside the toggles the teacher already sets, so a live exam uses the
-- configuration it was published with.

alter table public.test_proctoring_settings
  add column if not exists looking_away_seconds real not null default 2.0,
  add column if not exists face_absence_seconds real not null default 5.0;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'test_proctoring_duration_ranges'
  ) then
    alter table public.test_proctoring_settings
      add constraint test_proctoring_duration_ranges
      check (
        looking_away_seconds between 0.5 and 60
        and face_absence_seconds between 0.5 and 120
      );
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 5. Generated reports
-- ---------------------------------------------------------------------

create table if not exists public.proctoring_reports (
  -- One report per attempt; regenerating replaces it.
  attempt_id uuid primary key references public.test_attempts (id) on delete cascade,
  risk_score smallint not null,
  summary text not null,
  body text not null,
  /** The structured payload the report was generated from, for auditability. */
  source_data jsonb not null default '{}'::jsonb,
  model text,
  /** False when the language model was unavailable and a deterministic
      fallback summary was written instead — so nobody mistakes one for the
      other. */
  ai_generated boolean not null default false,
  generated_at timestamptz not null default now(),

  constraint proctoring_reports_risk_range check (risk_score between 0 and 100)
);

comment on table public.proctoring_reports is
  'Post-exam proctoring report. Written by the FastAPI pipeline from stored '
  'events only; the language model never touches the database directly.';

alter table public.proctoring_reports enable row level security;

grant select on public.proctoring_reports to authenticated;
-- Written only by the service role from the backend.
revoke insert, update, delete on public.proctoring_reports from anon, authenticated;

-- The teacher who owns the test, and admins. Deliberately NOT the student:
-- a proctoring report is review material for staff, and showing a student
-- their own risk score invites gaming the detectors.
drop policy if exists proctoring_reports_select_staff on public.proctoring_reports;
create policy proctoring_reports_select_staff on public.proctoring_reports
  for select to authenticated
  using (exists (
    select 1 from public.test_attempts a
    where a.id = attempt_id
      and (public.is_test_owner(a.test_id) or public.is_admin())
  ));

-- ---------------------------------------------------------------------
-- 6. The pipeline's write path
-- ---------------------------------------------------------------------
-- SECURITY DEFINER so the counters and the log cannot drift apart, and so the
-- backend does not need table-level grants of its own. The service role
-- bypasses RLS, so this is about consistency rather than permission — the
-- backend authorises the WebSocket itself before ever calling this.

create or replace function public.proctoring_record_event(
  p_attempt_id uuid,
  p_kind public.proctoring_event_kind,
  p_confidence real default null,
  p_duration_seconds real default null,
  p_severity text default null,
  p_metadata jsonb default '{}'::jsonb
)
returns public.proctoring_events
language plpgsql
security definer
set search_path = public
as $$
declare
  v_attempt public.test_attempts;
  v_event public.proctoring_events;
  v_settings public.test_proctoring_settings;
  v_over boolean := false;
begin
  select * into v_attempt from public.test_attempts where id = p_attempt_id for update;
  if not found then
    raise exception 'Attempt not found' using errcode = 'P0002';
  end if;
  -- Nothing to invigilate once the paper is in.
  if v_attempt.status <> 'IN_PROGRESS' then
    raise exception 'Attempt is not in progress' using errcode = '55000';
  end if;

  insert into public.proctoring_events
    (attempt_id, kind, confidence, duration_seconds, severity, metadata)
  values
    (p_attempt_id, p_kind, p_confidence, p_duration_seconds, p_severity,
     coalesce(p_metadata, '{}'::jsonb))
  returning * into v_event;

  update public.test_attempts
  set tab_violations = tab_violations
        + case when p_kind in ('TAB_SWITCH', 'FULLSCREEN_EXIT') then 1 else 0 end,
      phone_detections = phone_detections
        + case when p_kind = 'PHONE_DETECTED' then 1 else 0 end,
      book_detections = book_detections
        + case when p_kind = 'BOOK_DETECTED' then 1 else 0 end,
      multiple_face_detections = multiple_face_detections
        + case when p_kind = 'MULTIPLE_FACE_DETECTED' then 1 else 0 end,
      looking_away_events = looking_away_events
        + case when p_kind = 'LOOKING_AWAY' then 1 else 0 end,
      face_absent_events = face_absent_events
        + case when p_kind = 'FACE_ABSENT' then 1 else 0 end
  where id = p_attempt_id
  returning * into v_attempt;

  select * into v_settings
  from public.test_proctoring_settings where test_id = v_attempt.test_id;

  if found then
    v_over :=
      (v_settings.tab_monitoring
        and v_attempt.tab_violations > v_settings.tab_violation_threshold)
      or (v_settings.phone_detection
        and v_attempt.phone_detections > v_settings.phone_detection_threshold)
      or (v_settings.book_detection
        and v_attempt.book_detections > v_settings.book_detection_threshold)
      or (v_settings.multiple_face_detection
        and v_attempt.multiple_face_detections > v_settings.multiple_face_threshold);
  end if;

  if v_over and not v_attempt.flagged then
    update public.test_attempts set flagged = true where id = p_attempt_id;
  end if;

  return v_event;
end;
$$;

revoke all on function public.proctoring_record_event(
  uuid, public.proctoring_event_kind, real, real, text, jsonb
) from public, anon, authenticated;

/** Marks whether a proctoring stream is currently attached to an attempt. */
create or replace function public.proctoring_set_active(
  p_attempt_id uuid,
  p_active boolean
)
returns void
language sql
security definer
set search_path = public
as $$
  update public.test_attempts set proctoring_active = p_active where id = p_attempt_id;
$$;

revoke all on function public.proctoring_set_active(uuid, boolean)
  from public, anon, authenticated;

/** Everything the report generator is allowed to see, in one read. */
create or replace function public.proctoring_attempt_snapshot(p_attempt_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
stable
as $$
declare
  v jsonb;
begin
  select jsonb_build_object(
    'attempt', jsonb_build_object(
      'id', a.id,
      'status', a.status,
      'started_at', a.started_at,
      'submitted_at', a.submitted_at,
      'score', a.score,
      'total_marks', a.total_marks,
      'flagged', a.flagged,
      'risk_score', a.risk_score
    ),
    'student', jsonb_build_object('name', coalesce(sp.full_name, sp.email)),
    'test', jsonb_build_object(
      'title', t.title,
      'subject', s.title,
      'subject_code', s.code,
      'section', sec.name,
      'scheduled_at', t.scheduled_at,
      'duration_minutes', t.duration_minutes
    ),
    'counters', jsonb_build_object(
      'tab_violations', a.tab_violations,
      'phone_detections', a.phone_detections,
      'book_detections', a.book_detections,
      'multiple_face_detections', a.multiple_face_detections,
      'looking_away_events', a.looking_away_events,
      'face_absent_events', a.face_absent_events
    ),
    'settings', to_jsonb(ps) - 'test_id',
    'events', coalesce((
      select jsonb_agg(jsonb_build_object(
        'kind', e.kind,
        'occurred_at', e.occurred_at,
        'confidence', e.confidence,
        'duration_seconds', e.duration_seconds,
        'severity', e.severity,
        'metadata', e.metadata
      ) order by e.occurred_at)
      from public.proctoring_events e where e.attempt_id = a.id
    ), '[]'::jsonb)
  ) into v
  from public.test_attempts a
  join public.tests t on t.id = a.test_id
  join public.subjects s on s.id = t.subject_id
  join public.sections sec on sec.id = t.section_id
  join public.profiles sp on sp.id = a.student_id
  left join public.test_proctoring_settings ps on ps.test_id = t.id
  where a.id = p_attempt_id;

  if v is null then
    raise exception 'Attempt not found' using errcode = 'P0002';
  end if;
  return v;
end;
$$;

revoke all on function public.proctoring_attempt_snapshot(uuid)
  from public, anon, authenticated;

/** Stores the finished report and the risk score it was built from. */
create or replace function public.proctoring_save_report(
  p_attempt_id uuid,
  p_risk_score smallint,
  p_summary text,
  p_body text,
  p_source_data jsonb,
  p_model text,
  p_ai_generated boolean
)
returns public.proctoring_reports
language plpgsql
security definer
set search_path = public
as $$
declare
  v_report public.proctoring_reports;
begin
  update public.test_attempts set risk_score = p_risk_score where id = p_attempt_id;

  insert into public.proctoring_reports
    (attempt_id, risk_score, summary, body, source_data, model, ai_generated)
  values
    (p_attempt_id, p_risk_score, p_summary, p_body,
     coalesce(p_source_data, '{}'::jsonb), p_model, p_ai_generated)
  on conflict (attempt_id) do update
    set risk_score = excluded.risk_score,
        summary = excluded.summary,
        body = excluded.body,
        source_data = excluded.source_data,
        model = excluded.model,
        ai_generated = excluded.ai_generated,
        generated_at = now()
  returning * into v_report;

  return v_report;
end;
$$;

revoke all on function public.proctoring_save_report(
  uuid, smallint, text, text, jsonb, text, boolean
) from public, anon, authenticated;
