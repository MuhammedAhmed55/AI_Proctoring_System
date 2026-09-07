-- Module 04 (Student) — Fix: read-only paths must not take a row lock
--
-- BUG
--   student_get_paper() and student_attempt_review() are declared STABLE, so
--   PostgREST runs them in a READ-ONLY transaction. Both called
--   assert_own_attempt(), which takes `SELECT ... FOR UPDATE` — and a row lock
--   requires a writable transaction. Every attempt to load the paper failed
--   with:
--
--     cannot execute SELECT FOR UPDATE in a read-only transaction
--
--   which meant a student could start an attempt but never see the questions.
--
-- FIX
--   Split ownership checking in two. The lock exists to stop two concurrent
--   writes racing on the same attempt (saving an answer while it is being
--   submitted, say) — a pure read needs no such protection, and taking one
--   would serialise readers for no benefit.
--
--     assert_own_attempt()      -> locks. For write paths.
--     student_own_attempt_ro()  -> no lock, STABLE. For read paths.
--
--   Both refuse an attempt that is not the caller's, identically, so the
--   authorisation guarantee is unchanged.

/**
 * The caller's own attempt, WITHOUT locking it.
 *
 * STABLE so it is legal inside a read-only transaction. Identical
 * authorisation to assert_own_attempt(): not-found and not-yours give the same
 * answer, so probing an id reveals nothing.
 */
create or replace function public.student_own_attempt_ro(p_attempt_id uuid)
returns public.test_attempts
language plpgsql
security definer
set search_path = public
stable
as $$
declare
  v_student uuid := public.assert_student();
  v_attempt public.test_attempts;
begin
  select * into v_attempt
  from public.test_attempts
  where id = p_attempt_id;

  if not found or v_attempt.student_id <> v_student then
    raise exception 'Attempt not found' using errcode = '42501';
  end if;

  return v_attempt;
end;
$$;

revoke all on function public.student_own_attempt_ro(uuid)
  from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Re-create the two read-only functions against the non-locking check
-- ---------------------------------------------------------------------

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
  v_attempt := public.student_own_attempt_ro(p_attempt_id);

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

/**
 * The student's own result, with a per-question breakdown once submitted.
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
  v_attempt := public.student_own_attempt_ro(p_attempt_id);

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

grant execute on function public.student_get_paper(uuid) to authenticated;
grant execute on function public.student_attempt_review(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- Verification
-- ---------------------------------------------------------------------
-- Expect student_get_paper and student_attempt_review to be 's' (stable) and
-- student_own_attempt_ro to exist. The write paths stay 'v' (volatile) and
-- keep their lock.

select p.proname,
       case p.provolatile when 's' then 'stable' when 'v' then 'volatile' else 'immutable' end
         as volatility
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in (
    'student_get_paper', 'student_attempt_review', 'student_own_attempt_ro',
    'assert_own_attempt', 'student_save_answer', 'student_submit_attempt'
  )
order by p.proname;
