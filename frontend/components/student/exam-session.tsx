"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";

import { ExamPreflight } from "@/components/student/exam-preflight";
import { ExamRunner } from "@/components/student/exam-runner";
import type {
  AttemptState,
  ExamConfig,
  PaperQuestion,
  StudentTest,
} from "@/lib/types/student";

/**
 * Orchestrates the run-up and the exam itself.
 *
 * The pre-flight checks run even when resuming, because a refresh means the
 * camera stream and fullscreen state are gone — the requirements the teacher
 * configured have to hold for the whole attempt, not just its first minute.
 *
 * Starting is a single POST. It creates the attempt or returns the existing
 * one, so a refresh resumes rather than being refused, and a second attempt is
 * impossible either way (unique constraint, migration 015).
 */
export function ExamSession({
  test,
  config,
}: {
  test: StudentTest;
  config: ExamConfig;
}) {
  const [phase, setPhase] = useState<"preflight" | "starting" | "running">("preflight");
  const [error, setError] = useState<string | null>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [attemptId, setAttemptId] = useState<string | null>(null);
  const [state, setState] = useState<AttemptState | null>(null);
  const [questions, setQuestions] = useState<PaperQuestion[]>([]);

  async function start(cameraStream: MediaStream | null) {
    setPhase("starting");
    setError(null);
    setStream(cameraStream);

    try {
      const created = await fetch("/api/student/attempts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ testId: test.id }),
      });
      const createdJson = await created.json();
      if (!created.ok) {
        setError(createdJson.message ?? "Could not start this test.");
        setPhase("preflight");
        return;
      }

      const id = createdJson.data.id as string;

      // State and paper come from the server after the attempt exists, so a
      // resumed attempt arrives with its saved answers and true remaining time.
      const [stateRes, paperRes] = await Promise.all([
        fetch(`/api/student/attempts/${id}`),
        fetch(`/api/student/attempts/${id}/paper`),
      ]);
      const stateJson = await stateRes.json();
      const paperJson = await paperRes.json();

      if (!stateRes.ok || !paperRes.ok) {
        setError(stateJson.message ?? paperJson.message ?? "Could not load the test.");
        setPhase("preflight");
        return;
      }

      setAttemptId(id);
      setState(stateJson.data as AttemptState);
      setQuestions(paperJson.data as PaperQuestion[]);
      setPhase("running");
    } catch {
      setError("Network error. Please check your connection and try again.");
      setPhase("preflight");
    }
  }

  if (phase === "running" && attemptId && state) {
    return (
      <ExamRunner
        test={test}
        config={config}
        attemptId={attemptId}
        initialState={state}
        questions={questions}
        stream={stream}
      />
    );
  }

  if (phase === "starting") {
    return (
      <div className="flex flex-col items-center justify-center gap-3 py-24 text-center">
        <Loader2 className="size-6 animate-spin text-muted-foreground" aria-hidden />
        <p className="text-sm text-muted-foreground">Preparing your test…</p>
      </div>
    );
  }

  return (
    <ExamPreflight
      test={test}
      config={config}
      onReady={start}
      starting={false}
      startError={error}
    />
  );
}
