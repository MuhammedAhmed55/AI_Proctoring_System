-- Module 04 (Student) — The exam runtime
--
-- Every operation a student performs during an exam runs through a function
-- here. The client holds no authority: it cannot set a start time, decide when
-- an attempt expires, award itself marks, or see a correct answer. It asks for
-- state and reports events; the database decides.
--
-- The `p_attempt_id` arguments are safe because each function re-derives the
-- owner from auth.uid() and refuses an attempt that is not the caller's. A
-- student swapping an id in the request gets 42501, not someone else's paper.

create or replace function public.assert_student()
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
  if not public.is_student() then
    raise exception 'Student privileges required' using errcode = '42501';
  end if;
  return v_uid;
end;
$$;

revoke all on function public.assert_student() from public, anon, authenticated;

/**
 * The caller's own attempt, locked for update, or an exception. The single
 * place ownership is established, so no function below can forget to check.
 */
create or replace function public.assert_own_attempt(p_attempt_id uuid)
returns public.test_attempts
language plpgsql
security definer
set search_path = public
as $$
declare
  v_student uuid := public.assert_student();
  v_attempt public.test_attempts;
begin
  select * into v_attempt
  from public.test_attempts
  where id = p_attempt_id
  for update;

  if not found or v_attempt.student_id <> v_student then
    -- Not found and not yours are the same answer, so a probe cannot confirm
    -- that an attempt id exists.
    raise exception 'Attempt not found' using errcode = '42501';
  end if;

  return v_attempt;
end;
$$;

revoke all on function public.assert_own_attempt(uuid) from public, anon, authenticated;

/** When an attempt must be finished by. Null duration means no time limit. */
create or replace function public.attempt_deadline(p_attempt public.test_attempts)
returns timestamptz
language sql
stable
security definer
set search_path = public
as $$
  select case
    when t.duration_minutes is null then null
    else least(
      -- Whichever comes first: the student's own clock running out, or the
      -- end of the test's scheduled window.
      p_attempt.started_at + make_interval(mins => t.duration_minutes),
      t.scheduled_at + make_interval(mins => t.duration_minutes)
    )
  end
  from public.tests t
  where t.id = p_attempt.test_id;
$$;

-- ---------------------------------------------------------------------
-- Grading
-- ---------------------------------------------------------------------
/**
 * Marks every saved answer and writes the total onto the attempt. Shared by
 * submission and by expiry, so an abandoned attempt is scored exactly like a
 * submitted one. Idempotent: re-running produces the same result.
 */
create or replace function public.grade_attempt(
  p_attempt_id uuid,
  p_status public.attempt_status
)
returns public.test_attempts
language plpgsql
security definer
set search_path = public
as $$
declare
  v_attempt public.test_attempts;
  v_score int;
  v_total int;
begin
  -- Mark each answer against the key. Unanswered questions have no row and so
  -- score nothing, which is the intended behaviour.
  update public.test_answers a
  set is_correct = o.is_correct,
      marks_awarded = case when o.is_correct then q.marks else 0 end
  from public.test_question_options o
  join public.test_questions q on q.id = o.question_id
  where a.attempt_id = p_attempt_id
    and a.selected_option_id = o.id;

  -- An answer whose option was deleted scores zero rather than staying stale.
  update public.test_answers
  set is_correct = false, marks_awarded = 0
  where attempt_id = p_attempt_id and selected_option_id is null;

  select coalesce(sum(marks_awarded), 0) into v_score
  from public.test_answers where attempt_id = p_attempt_id;

  select t.total_marks into v_total
  from public.test_attempts a join public.tests t on t.id = a.test_id
  where a.id = p_attempt_id;

  update public.test_attempts
  set status = p_status,
      submitted_at = coalesce(submitted_at, now()),
      score = v_score,
      total_marks = v_total
  where id = p_attempt_id
  returning * into v_attempt;

  insert into public.notifications (recipient_id, kind, title, body, link, entity_type, entity_id)
  select v_attempt.student_id,
         'RESULT_PUBLISHED',
         format('Result available: %s', t.title),
         format('You scored %s of %s.', v_score, v_total),
         '/student/results',
         'test_attempts',
         v_attempt.id
  from public.tests t where t.id = v_attempt.test_id
  on conflict do nothing;

  return v_attempt;
end;
$$;

revoke all on function public.grade_attempt(uuid, public.attempt_status)
  from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Reading tests
-- ---------------------------------------------------------------------
/**
 * The student's own test list. An RPC rather than a table read because the
 * teacher's name is needed and profiles are not student-readable — widening
 * that policy to expose staff records would be a worse trade.
 */
create or replace function public.student_list_tests()
returns table (
  id uuid,
  title text,
  description text,
  scheduled_at timestamptz,
  duration_minutes smallint,
  total_marks smallint,
  effective_status text,
  subject_code text,
  subject_title text,
  section_name text,
  teacher_name text,
  question_count int,
  attempt_id uuid,
  attempt_status public.attempt_status,
  attempt_score smallint
)
language plpgsql
security definer
set search_path = public
stable
as $$
declare
  v_student uuid := public.assert_student();
begin
  return query
  select
    t.id, t.title, t.description, t.scheduled_at, t.duration_minutes, t.total_marks,
    public.test_effective_status(t.status, t.scheduled_at, t.duration_minutes),
    s.code, s.title, sec.name,
    coalesce(tp.full_name, 'Teacher'),
    (select count(*)::int from public.test_questions q where q.test_id = t.id),
    a.id, a.status, a.score
  from public.tests t
  join public.subjects s on s.id = t.subject_id
  join public.sections sec on sec.id = t.section_id
  join public.profiles tp on tp.id = t.teacher_id
  -- The eligibility rule, inlined: enrolled in this section AND this subject.
  join public.section_enrollments se
    on se.section_id = t.section_id and se.student_id = v_student
  join public.subject_enrollments sue
    on sue.subject_id = t.subject_id and sue.student_id = v_student
  left join public.test_attempts a
    on a.test_id = t.id and a.student_id = v_student
  where t.status <> 'DRAFT'
  order by t.scheduled_at desc nulls last;
end;
$$;

/** Proctoring flags for the runtime. Thresholds are deliberately excluded. */
create or replace function public.student_exam_config(p_test_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
stable
as $$
declare
  v_student uuid := public.assert_student();
  v_config jsonb;
begin
  if not public.is_eligible_for_test(p_test_id) then
    raise exception 'You are not eligible for this test' using errcode = '42501';
  end if;

  select jsonb_build_object(
    'camera_enabled', ps.camera_enabled,
    'fullscreen_enforced', ps.fullscreen_enforced,
    'tab_monitoring', ps.tab_monitoring,
    'phone_detection', ps.phone_detection,
    'book_detection', ps.book_detection,
    'multiple_face_detection', ps.multiple_face_detection
  ) into v_config
  from public.test_proctoring_settings ps
  where ps.test_id = p_test_id;

  return coalesce(v_config, '{}'::jsonb);
end;
$$;

-- ---------------------------------------------------------------------
-- Starting an attempt
-- ---------------------------------------------------------------------
/**
 * Creates the attempt, or returns the existing one so a refresh resumes rather
 * than failing. started_at is the server's clock.
 *
 * The one-attempt rule is ultimately the unique constraint
 * test_attempts_unique_per_student from migration 015 — this function is the
 * friendly path to it, not the enforcement.
 */
create or replace function public.student_start_attempt(p_test_id uuid)
returns public.test_attempts
language plpgsql
security definer
set search_path = public
as $$
declare
  v_student uuid := public.assert_student();
  v_test public.tests;
  v_attempt public.test_attempts;
  v_ends timestamptz;
begin
  select * into v_test from public.tests where id = p_test_id;
  if not found then
    raise exception 'Test not found' using errcode = 'P0002';
  end if;
  if not public.is_eligible_for_test(p_test_id) then
    raise exception 'You are not eligible for this test' using errcode = '42501';
  end if;

  -- Resume rather than refuse: a refresh mid-exam must not lock the student
  -- out of their own attempt.
  select * into v_attempt
  from public.test_attempts
  where test_id = p_test_id and student_id = v_student;

  if found then
    if v_attempt.status in ('SUBMITTED', 'AUTO_SUBMITTED') then
      raise exception 'You have already submitted this test' using errcode = '55000';
    end if;
    return v_attempt;
  end if;

  if v_test.status = 'DRAFT' then
    raise exception 'This test is not available' using errcode = '55000';
  end if;
  if v_test.scheduled_at is null or v_test.duration_minutes is null then
    raise exception 'This test has not been scheduled' using errcode = '55000';
  end if;

  -- Server time decides the window, so changing the device clock achieves
  -- nothing.
  if now() < v_test.scheduled_at then
    raise exception 'This test has not started yet' using errcode = '55000';
  end if;
  v_ends := v_test.scheduled_at + make_interval(mins => v_test.duration_minutes);
  if now() >= v_ends then
    raise exception 'This test has already closed' using errcode = '55000';
  end if;

  insert into public.test_attempts (test_id, student_id, started_at, status, total_marks)
  values (p_test_id, v_student, now(), 'IN_PROGRESS', v_test.total_marks)
  returning * into v_attempt;

  return v_attempt;
end;
$$;

-- ---------------------------------------------------------------------
-- Attempt state (drives the timer)
-- ---------------------------------------------------------------------
/**
 * The authoritative clock. The browser renders a countdown from
 * seconds_remaining and re-syncs periodically; it never decides when time is
 * up. Past the deadline this finalises the attempt, so closing the tab cannot
 * leave one open forever.
 */
create or replace function public.student_attempt_state(p_attempt_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_attempt public.test_attempts;
  v_ends timestamptz;
  v_remaining int;
begin
  v_attempt := public.assert_own_attempt(p_attempt_id);
  v_ends := public.attempt_deadline(v_attempt);

  if v_attempt.status = 'IN_PROGRESS' and v_ends is not null and now() >= v_ends then
    v_attempt := public.grade_attempt(p_attempt_id, 'AUTO_SUBMITTED');
  end if;

  v_remaining := case
    when v_ends is null then null
    else greatest(0, floor(extract(epoch from (v_ends - now())))::int)
  end;

  return jsonb_build_object(
    'attempt_id', v_attempt.id,
    'test_id', v_attempt.test_id,
    'status', v_attempt.status,
    'started_at', v_attempt.started_at,
    'submitted_at', v_attempt.submitted_at,
    'ends_at', v_ends,
    'server_now', now(),
    'seconds_remaining', v_remaining,
    'score', v_attempt.score,
    'total_marks', v_attempt.total_marks,
    'answers', coalesce((
      select jsonb_object_agg(question_id::text, selected_option_id)
      from public.test_answers where attempt_id = p_attempt_id
        and selected_option_id is not null
    ), '{}'::jsonb)
  );
end;
$$;

/**
 * The paper. Note what is absent: is_correct. The client is never given the
 * key, so no amount of inspecting the page reveals an answer.
 */
create or replace function public.student_get_paper(p_attempt_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
stable
as $$
declare
  v_attempt public.test_attempts;
begin
  v_attempt := public.assert_own_attempt(p_attempt_id);

  return coalesce((
    select jsonb_agg(question order by question ->> 'position')
    from (
      select jsonb_build_object(
        'id', q.id,
        'position', q.position,
        'prompt', q.prompt,
        'question_type', q.question_type,
        'marks', q.marks,
        'options', coalesce((
          select jsonb_agg(jsonb_build_object('id', o.id, 'content', o.content)
                           order by o.position)
          from public.test_question_options o
          where o.question_id = q.id
        ), '[]'::jsonb)
      ) as question
      from public.test_questions q
      where q.test_id = v_attempt.test_id
      order by q.position
    ) as questions
  ), '[]'::jsonb);
end;
$$;

-- ---------------------------------------------------------------------
-- Answering
-- ---------------------------------------------------------------------
/**
 * Saves one answer. Refuses once the attempt is closed or its window has
 * passed, so a late request cannot alter a finished paper. Marking is left to
 * grade_attempt(); nothing about correctness is computed or returned here.
 */
create or replace function public.student_save_answer(
  p_attempt_id uuid,
  p_question_id uuid,
  p_option_id uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_attempt public.test_attempts;
  v_ends timestamptz;
begin
  v_attempt := public.assert_own_attempt(p_attempt_id);

  if v_attempt.status <> 'IN_PROGRESS' then
    raise exception 'This attempt has already been submitted' using errcode = '55000';
  end if;

  v_ends := public.attempt_deadline(v_attempt);
  if v_ends is not null and now() >= v_ends then
    -- Out of time: finalise instead of accepting the answer.
    perform public.grade_attempt(p_attempt_id, 'AUTO_SUBMITTED');
    raise exception 'Time is up; your test has been submitted' using errcode = '55000';
  end if;

  -- The question must belong to this attempt's test, and the option to that
  -- question — otherwise an answer could be planted against another paper.
  if not exists (
    select 1 from public.test_questions q
    where q.id = p_question_id and q.test_id = v_attempt.test_id
  ) then
    raise exception 'That question is not part of this test' using errcode = '42501';
  end if;
  if p_option_id is not null and not exists (
    select 1 from public.test_question_options o
    where o.id = p_option_id and o.question_id = p_question_id
  ) then
    raise exception 'That option is not part of this question' using errcode = '42501';
  end if;

  insert into public.test_answers (attempt_id, question_id, selected_option_id)
  values (p_attempt_id, p_question_id, p_option_id)
  on conflict (attempt_id, question_id) do update
    set selected_option_id = excluded.selected_option_id,
        answered_at = now();
end;
$$;

-- ---------------------------------------------------------------------
-- Submitting
-- ---------------------------------------------------------------------
create or replace function public.student_submit_attempt(p_attempt_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_attempt public.test_attempts;
begin
  v_attempt := public.assert_own_attempt(p_attempt_id);

  -- Idempotent rather than an error: a double-click or a retry after a dropped
  -- response should not look like a failure to the student.
  if v_attempt.status in ('SUBMITTED', 'AUTO_SUBMITTED') then
    return jsonb_build_object(
      'attempt_id', v_attempt.id,
      'status', v_attempt.status,
      'score', v_attempt.score,
      'total_marks', v_attempt.total_marks,
      'already_submitted', true
    );
  end if;

  v_attempt := public.grade_attempt(p_attempt_id, 'SUBMITTED');

  return jsonb_build_object(
    'attempt_id', v_attempt.id,
    'status', v_attempt.status,
    'score', v_attempt.score,
    'total_marks', v_attempt.total_marks,
    'already_submitted', false
  );
end;
$$;

-- ---------------------------------------------------------------------
-- Proctoring
-- ---------------------------------------------------------------------
/**
 * Logs an event and moves the matching counter in one statement, so the log
 * and the tallies the teacher sees cannot disagree. Flags the attempt once a
 * counter passes the threshold the teacher configured for THIS test.
 */
create or replace function public.student_record_proctoring_event(
  p_attempt_id uuid,
  p_kind public.proctoring_event_kind,
  p_metadata jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_attempt public.test_attempts;
  v_settings public.test_proctoring_settings;
  v_over boolean := false;
begin
  v_attempt := public.assert_own_attempt(p_attempt_id);
  if v_attempt.status <> 'IN_PROGRESS' then
    return;  -- Nothing to invigilate any more.
  end if;

  insert into public.proctoring_events (attempt_id, kind, metadata)
  values (p_attempt_id, p_kind, coalesce(p_metadata, '{}'::jsonb));

  update public.test_attempts
  set tab_violations = tab_violations
        + case when p_kind in ('TAB_SWITCH', 'FULLSCREEN_EXIT') then 1 else 0 end,
      phone_detections = phone_detections
        + case when p_kind = 'PHONE_DETECTED' then 1 else 0 end,
      book_detections = book_detections
        + case when p_kind = 'BOOK_DETECTED' then 1 else 0 end,
      multiple_face_detections = multiple_face_detections
        + case when p_kind = 'MULTIPLE_FACE_DETECTED' then 1 else 0 end
  where id = p_attempt_id
  returning * into v_attempt;

  select * into v_settings
  from public.test_proctoring_settings where test_id = v_attempt.test_id;

  if found then
    v_over :=
      (v_settings.tab_monitoring and v_attempt.tab_violations > v_settings.tab_violation_threshold)
      or (v_settings.phone_detection and v_attempt.phone_detections > v_settings.phone_detection_threshold)
      or (v_settings.book_detection and v_attempt.book_detections > v_settings.book_detection_threshold)
      or (v_settings.multiple_face_detection
          and v_attempt.multiple_face_detections > v_settings.multiple_face_threshold);
  end if;

  if v_over and not v_attempt.flagged then
    update public.test_attempts set flagged = true where id = p_attempt_id;
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- Results
-- ---------------------------------------------------------------------
/**
 * The student's own results, with a per-question breakdown once submitted.
 * Correct answers are NOT included — only whether the student's own choice was
 * right — so reviewing a result never reveals the key for a test a classmate
 * may still be sitting.
 */
create or replace function public.student_attempt_review(p_attempt_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
stable
as $$
declare
  v_attempt public.test_attempts;
begin
  v_attempt := public.assert_own_attempt(p_attempt_id);

  if v_attempt.status not in ('SUBMITTED', 'AUTO_SUBMITTED') then
    raise exception 'This attempt has not been submitted yet' using errcode = '55000';
  end if;

  return jsonb_build_object(
    'attempt_id', v_attempt.id,
    'score', v_attempt.score,
    'total_marks', v_attempt.total_marks,
    'submitted_at', v_attempt.submitted_at,
    'questions', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', q.id,
        'position', q.position,
        'prompt', q.prompt,
        'marks', q.marks,
        'selected_option_id', a.selected_option_id,
        'selected_content', o.content,
        'is_correct', a.is_correct,
        'marks_awarded', coalesce(a.marks_awarded, 0)
      ) order by q.position)
      from public.test_questions q
      left join public.test_answers a
        on a.question_id = q.id and a.attempt_id = p_attempt_id
      left join public.test_question_options o on o.id = a.selected_option_id
      where q.test_id = v_attempt.test_id
    ), '[]'::jsonb)
  );
end;
$$;

grant execute on function public.student_list_tests() to authenticated;
grant execute on function public.student_exam_config(uuid) to authenticated;
grant execute on function public.student_start_attempt(uuid) to authenticated;
grant execute on function public.student_attempt_state(uuid) to authenticated;
grant execute on function public.student_get_paper(uuid) to authenticated;
grant execute on function public.student_save_answer(uuid, uuid, uuid) to authenticated;
grant execute on function public.student_submit_attempt(uuid) to authenticated;
grant execute on function public.student_record_proctoring_event(
  uuid, public.proctoring_event_kind, jsonb
) to authenticated;
grant execute on function public.student_attempt_review(uuid) to authenticated;
