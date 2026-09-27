"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Maximize,
  Send,
  Timer,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { ProctoringStatus } from "@/components/exam/proctoring-status";
import { useProctoring } from "@/components/exam/use-proctoring";
import {
  formatCountdown,
  type AttemptState,
  type ExamConfig,
  type PaperQuestion,
  type ProctoringEventKind,
  type StudentTest,
} from "@/lib/types/student";
import { cn } from "@/lib/utils";

/** How often the countdown is re-checked against the server. */
const SYNC_INTERVAL_MS = 30_000;

/**
 * How long to wait after a blur before deciding what it meant.
 *
 * Long enough for visibilitychange to land after the blur it accompanies,
 * short enough that a genuine switch to another application is recorded while
 * it is still happening.
 */
const BLUR_SETTLE_MS = 150;

/** One departure, one event: collapses the blur/visibilitychange pair. */
const EVENT_DEDUP_MS = 1000;

/**
 * The running exam.
 *
 * The countdown is rendered locally for smoothness but is NOT the authority:
 * seconds_remaining comes from the server, is re-synced every 30 seconds, and
 * the server finalises the attempt on expiry regardless of what this component
 * believes. Changing the device clock does nothing.
 */
export function ExamRunner({
  test,
  config,
  attemptId,
  initialState,
  questions,
  stream,
}: {
  test: StudentTest;
  config: ExamConfig;
  attemptId: string;
  initialState: AttemptState;
  questions: PaperQuestion[];
  stream: MediaStream | null;
}) {
  const router = useRouter();
  const [answers, setAnswers] = useState<Record<string, string>>(initialState.answers);
  const [index, setIndex] = useState(0);
  const [remaining, setRemaining] = useState<number | null>(initialState.seconds_remaining);
  const [saving, setSaving] = useState<string | null>(null);
  const [saveFailed, setSaveFailed] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [fullscreenLost, setFullscreenLost] = useState(false);
  const submittedRef = useRef(false);

  // The AI pipeline. Only runs when this test switched the camera on; the
  // browser-side listeners below are separate and cover the things a camera
  // cannot see (tab switches, fullscreen, the camera itself being stopped).
  const proctoring = useProctoring({
    attemptId,
    stream,
    enabled: config.camera_enabled && stream !== null,
  });

  const question = questions[index];
  const answeredCount = Object.keys(answers).length;

  // NO stream teardown here, deliberately. This component mounts with the
  // stream already set, and React StrictMode double-invokes effects in
  // development (mount -> cleanup -> mount) — so a cleanup that stopped the
  // tracks killed the camera the instant the exam opened, and a stopped track
  // cannot be restarted. ExamSession owns the stream and tears it down on its
  // own unmount; submit() below stops it explicitly when the exam ends.

  /** Fire-and-forget: a dropped event must never interrupt the exam. */
  const recordEvent = useCallback(
    (kind: ProctoringEventKind, metadata: Record<string, unknown> = {}) => {
      void fetch(`/api/student/attempts/${attemptId}/events`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, metadata }),
      }).catch(() => {});
    },
    [attemptId],
  );

  const submit = useCallback(
    async (auto: boolean) => {
      if (submittedRef.current) return;
      submittedRef.current = true;
      setSubmitting(true);
      try {
        const res = await fetch(`/api/student/attempts/${attemptId}/submit`, { method: "POST" });
        const json = await res.json();
        if (!res.ok) {
          submittedRef.current = false;
          toast.error(json.message ?? "Could not submit. Please try again.");
          return;
        }
        if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
        stream?.getTracks().forEach((track) => track.stop());
        toast.success(auto ? "Time is up — your test was submitted" : "Test submitted", {
          description: "Your result is on the Results page.",
        });
        router.replace(`/student/results?attempt=${attemptId}`);
      } catch {
        submittedRef.current = false;
        toast.error("Network error. Please try again.");
      } finally {
        setSubmitting(false);
      }
    },
    [attemptId, router, stream],
  );

  // --- server-authoritative clock -------------------------------------
  const untimed = initialState.seconds_remaining === null;
  useEffect(() => {
    if (untimed) return;

    const tick = setInterval(() => {
      setRemaining((prev) => (prev === null ? null : Math.max(0, prev - 1)));
    }, 1000);

    const sync = setInterval(async () => {
      try {
        const res = await fetch(`/api/student/attempts/${attemptId}`);
        if (!res.ok) return;
        const { data } = (await res.json()) as { data: AttemptState };
        // The server may have finalised the attempt while we were counting.
        if (data.status !== "IN_PROGRESS") {
          submittedRef.current = true;
          router.replace(`/student/results?attempt=${attemptId}`);
          return;
        }
        setRemaining(data.seconds_remaining);
      } catch {
        // Offline: keep counting locally and re-sync when it returns.
      }
    }, SYNC_INTERVAL_MS);

    return () => {
      clearInterval(tick);
      clearInterval(sync);
    };
  }, [attemptId, untimed, router]);

  useEffect(() => {
    if (remaining === 0 && !submittedRef.current) void submit(true);
  }, [remaining, submit]);

  // --- proctoring listeners -------------------------------------------
  //
  // Two different ways of leaving the exam, and they need different tests.
  //
  // `visibilitychange` catches switching to another TAB, or minimising. The
  // document goes hidden, and that is what visibilityState reports.
  //
  // `blur` catches leaving the BROWSER - alt-tab to another application, a
  // click on a second monitor, a screen share taking focus. In that case the
  // tab is still on screen, so document.visibilityState stays "visible".
  //
  // Both listeners used to run the same handler, and that handler only
  // recorded when visibilityState was "hidden". So the blur listener was
  // registered, fired, found "visible", and did nothing: a student moving to
  // another application mid-exam was never recorded at all.
  useEffect(() => {
    if (!config.tab_monitoring) return;

    let blurTimer: number | undefined;
    let lastRecordedAt = 0;

    // A single tab switch fires blur AND visibilitychange. Without this the
    // teacher's timeline would show two entries for one action.
    const record = (reason: "tab_hidden" | "window_blurred") => {
      const now = Date.now();
      if (now - lastRecordedAt < EVENT_DEDUP_MS) return;
      lastRecordedAt = now;
      // The existing TAB_SWITCH kind, with the cause in metadata - no new
      // enum value, so no migration and no API change.
      recordEvent("TAB_SWITCH", { reason });
    };

    const onVisibility = () => {
      if (document.visibilityState === "hidden") record("tab_hidden");
    };

    // blur fires BEFORE visibilitychange, so the state is still "visible" at
    // this instant and the two cases cannot be told apart yet. One frame
    // later it has settled: still visible means the browser lost focus to
    // another application; hidden means this was a tab switch, which the
    // listener above has already recorded.
    const onBlur = () => {
      window.clearTimeout(blurTimer);
      blurTimer = window.setTimeout(() => {
        if (document.visibilityState === "visible") record("window_blurred");
      }, BLUR_SETTLE_MS);
    };

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("blur", onBlur);
    return () => {
      // Without this, a blur as the attempt is submitted could record an
      // event against an exam that has already ended.
      window.clearTimeout(blurTimer);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", onBlur);
    };
  }, [config.tab_monitoring, recordEvent]);

  useEffect(() => {
    if (!config.fullscreen_enforced) return;
    const onChange = () => {
      const out = !document.fullscreenElement;
      setFullscreenLost(out);
      if (out) recordEvent("FULLSCREEN_EXIT");
    };
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, [config.fullscreen_enforced, recordEvent]);

  useEffect(() => {
    if (!config.camera_enabled || !stream) return;
    const tracks = stream.getVideoTracks();
    const onEnded = () => recordEvent("CAMERA_DISABLED");
    tracks.forEach((t) => t.addEventListener("ended", onEnded));
    return () => tracks.forEach((t) => t.removeEventListener("ended", onEnded));
  }, [config.camera_enabled, stream, recordEvent]);

  // --- answering -------------------------------------------------------
  async function selectOption(questionId: string, optionId: string) {
    const previous = answers[questionId];
    // Optimistic: the radio must respond instantly, not after a round trip.
    setAnswers((prev) => ({ ...prev, [questionId]: optionId }));
    setSaving(questionId);
    setSaveFailed(null);

    try {
      const res = await fetch(`/api/student/attempts/${attemptId}/answers`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ questionId, optionId }),
      });
      if (!res.ok) {
        const json = await res.json();
        setAnswers((prev) => {
          const next = { ...prev };
          if (previous) next[questionId] = previous;
          else delete next[questionId];
          return next;
        });
        // The server auto-submits an expired attempt; follow it.
        if (typeof json.message === "string" && json.message.includes("Time is up")) {
          submittedRef.current = true;
          router.replace(`/student/results?attempt=${attemptId}`);
          return;
        }
        setSaveFailed("That answer did not save. Check your connection and try again.");
      }
    } catch {
      setSaveFailed("That answer did not save. Check your connection and try again.");
    } finally {
      setSaving(null);
    }
  }

  const lowTime = remaining !== null && remaining <= 60;

  const grid = useMemo(
    () =>
      questions.map((q, i) => ({
        index: i,
        answered: Boolean(answers[q.id]),
        current: i === index,
      })),
    [questions, answers, index],
  );

  if (!question) {
    return (
      <p className="rounded-lg border border-border p-6 text-center text-sm text-muted-foreground">
        This test has no questions.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      {/* Exam chrome: timer, progress, submit — plus any state the student
          must act on. Sticky as one block so the clock is always visible, and
          so a recovery control cannot scroll away from the problem it fixes.
          The fullscreen banner used to sit outside this: a student who had
          scrolled to question 8 lost sight of the only button that would put
          them back in fullscreen, while still accruing the violation. */}
      <div className="sticky top-(--shell-header-height) z-20 flex flex-col gap-2">
      <header className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-card/95 px-4 py-3 backdrop-blur-md">
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <h1 className="truncate text-sm font-semibold">{test.title}</h1>
          <p className="truncate text-xs text-muted-foreground">
            {answeredCount} of {questions.length} answered
          </p>
        </div>

        {remaining !== null && (
          <div
            role="timer"
            aria-live="off"
            className={cn(
              "flex shrink-0 items-center gap-2 rounded-lg px-3 py-1.5 font-mono text-sm font-semibold tabular-nums",
              lowTime
                ? "bg-destructive/12 text-destructive"
                : "bg-muted text-foreground",
            )}
          >
            <Timer className="size-4" aria-hidden />
            {formatCountdown(remaining)}
          </div>
        )}

        <Button
          size="lg"
          onClick={() => setConfirmOpen(true)}
          disabled={submitting}
          className="gap-1.5"
        >
          <Send className="size-4" aria-hidden />
          Submit
        </Button>
      </header>

        {fullscreenLost && (
          <div
            role="alert"
            className="flex flex-wrap items-center gap-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm backdrop-blur-md"
          >
          <AlertTriangle
            className="size-4 shrink-0 text-amber-700 dark:text-amber-400"
            aria-hidden
          />
          <span className="flex-1 text-pretty">
            You left fullscreen. This has been recorded — return to fullscreen to continue.
          </span>
          <Button
            size="sm"
            variant="outline"
            className="gap-1.5"
            onClick={() => document.documentElement.requestFullscreen().catch(() => {})}
          >
            <Maximize className="size-3.5" aria-hidden />
            Re-enter
          </Button>
        </div>
      )}
      </div>

      {saveFailed && (
        <div
          role="alert"
          className="rounded-lg border border-destructive/25 bg-destructive/8 px-4 py-3 text-sm text-destructive"
        >
          {saveFailed}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-[1fr_auto]">
        <article className="flex flex-col gap-5 rounded-lg border border-border bg-card p-5 sm:p-6">
          <div className="flex items-baseline justify-between gap-4">
            <h2 className="text-sm font-medium text-muted-foreground">
              Question {index + 1} of {questions.length}
            </h2>
            <span className="text-xs text-muted-foreground">
              {question.marks} {question.marks === 1 ? "mark" : "marks"}
            </span>
          </div>

          <p className="text-base leading-relaxed text-pretty">{question.prompt}</p>

          <fieldset className="flex flex-col gap-2.5">
            <legend className="sr-only">Answer options</legend>
            {question.options.map((option, i) => {
              const selected = answers[question.id] === option.id;
              return (
                <label
                  key={option.id}
                  className={cn(
                    "flex cursor-pointer items-center gap-3 rounded-lg border px-4 py-3 text-sm transition-colors",
                    "has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
                    selected
                      ? "border-primary bg-primary/5"
                      : "border-border hover:border-primary/40 hover:bg-muted/40",
                  )}
                >
                  <input
                    type="radio"
                    name={`q-${question.id}`}
                    checked={selected}
                    onChange={() => selectOption(question.id, option.id)}
                    className="size-4 shrink-0 accent-primary outline-none"
                  />
                  <span className="text-xs font-medium text-muted-foreground">
                    {String.fromCharCode(65 + i)}
                  </span>
                  <span className="min-w-0 flex-1 break-words">{option.content}</span>
                  {saving === question.id && selected && (
                    <Loader2
                      className="size-3.5 shrink-0 animate-spin text-muted-foreground"
                      aria-label="Saving"
                    />
                  )}
                </label>
              );
            })}
          </fieldset>

          <div className="flex items-center justify-between gap-3 border-t border-border pt-5">
            <Button
              variant="outline"
              size="lg"
              disabled={index === 0}
              onClick={() => setIndex((i) => Math.max(0, i - 1))}
              className="gap-1.5"
            >
              <ChevronLeft className="size-4" aria-hidden />
              Previous
            </Button>
            <Button
              variant="outline"
              size="lg"
              disabled={index === questions.length - 1}
              onClick={() => setIndex((i) => Math.min(questions.length - 1, i + 1))}
              className="gap-1.5"
            >
              Next
              <ChevronRight className="size-4" aria-hidden />
            </Button>
          </div>
        </article>

        <div className="flex flex-col gap-5">
        {config.camera_enabled && stream && (
          <ProctoringStatus
            connection={proctoring.connection}
            analysis={proctoring.analysis}
            violations={proctoring.violations}
            detectors={proctoring.detectors}
            videoRef={proctoring.videoRef}
            error={proctoring.error}
            calibration={proctoring.calibration}
          />
        )}

        <nav
          aria-label="Question navigation"
          className="flex h-fit flex-col gap-3 rounded-lg border border-border bg-card p-4 lg:w-56"
        >
          <p className="text-xs font-medium text-muted-foreground">Questions</p>
          <ol className="grid grid-cols-8 gap-1.5 lg:grid-cols-5">
            {grid.map((item) => (
              <li key={item.index}>
                <button
                  type="button"
                  onClick={() => setIndex(item.index)}
                  aria-current={item.current ? "true" : undefined}
                  aria-label={`Question ${item.index + 1}${item.answered ? ", answered" : ", not answered"}`}
                  className={cn(
                    "flex size-9 items-center justify-center rounded-md border text-xs font-medium tabular-nums transition-colors",
                    "outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                    item.current
                      ? "border-primary bg-primary text-primary-foreground"
                      : item.answered
                        ? "border-emerald-600/40 bg-emerald-500/12 text-emerald-800 dark:text-emerald-300"
                        : "border-border text-muted-foreground hover:bg-muted",
                  )}
                >
                  {item.index + 1}
                </button>
              </li>
            ))}
          </ol>
          <dl className="flex flex-col gap-1.5 border-t border-border pt-3 text-xs">
            <Legend className="border-primary bg-primary" label="Current" />
            <Legend className="border-emerald-600/40 bg-emerald-500/12" label="Answered" />
            <Legend className="border-border" label="Unanswered" />
          </dl>
        </nav>
        </div>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        tone="default"
        title="Submit test?"
        description={
          <>
            You have answered{" "}
            <span className="font-medium text-foreground">
              {answeredCount} of {questions.length}
            </span>{" "}
            questions. Once submitted you cannot change your answers.
          </>
        }
        confirmLabel="Submit test"
        onConfirm={() => submit(false)}
      />
    </div>
  );
}

function Legend({ className, label }: { className: string; label: string }) {
  return (
    <div className="flex items-center gap-2">
      <span className={cn("size-3 shrink-0 rounded border", className)} aria-hidden />
      <span className="text-muted-foreground">{label}</span>
    </div>
  );
}
