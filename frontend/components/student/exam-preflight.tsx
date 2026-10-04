"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Clock,
  FileQuestion,
  Loader2,
  Maximize,
  Monitor,
  ShieldCheck,
  Wifi,
  XCircle,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { FormAlert } from "@/components/auth/form-parts";
import { PROCTORING_VIDEO_CONSTRAINTS } from "@/lib/proctoring-websocket";
import type { ExamConfig, StudentTest } from "@/lib/types/student";
import { cn } from "@/lib/utils";

function subscribeToFullscreen(onChange: () => void) {
  document.addEventListener("fullscreenchange", onChange);
  return () => document.removeEventListener("fullscreenchange", onChange);
}

type Stage = "instructions" | "camera" | "system" | "fullscreen" | "ready";

type CheckState = "pending" | "checking" | "ok" | "failed" | "skipped";

interface CheckResult {
  id: string;
  label: string;
  icon: typeof Camera;
  state: CheckState;
  detail?: string;
  /** A failed required check blocks the exam; an optional one only warns. */
  required: boolean;
}

/**
 * The staged run-up to an exam.
 *
 * Only the steps this specific test actually configured are shown — a test with
 * camera off never asks for a camera, and one without fullscreen never demands
 * it. Every check reflects real browser state; nothing reports a tick it did
 * not verify.
 */
export function ExamPreflight({
  test,
  config,
  onReady,
  starting,
  startError,
}: {
  test: StudentTest;
  config: ExamConfig;
  /** Hands the live camera stream (if any) to the exam so it keeps running. */
  onReady: (stream: MediaStream | null) => void;
  starting: boolean;
  startError: string | null;
}) {
  const [stage, setStage] = useState<Stage>("instructions");
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraRequesting, setCameraRequesting] = useState(false);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [checks, setChecks] = useState<CheckResult[]>([]);
  const [fullscreenError, setFullscreenError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  // Reads the CURRENT fullscreen state on mount rather than assuming false and
  // waiting for a change event. Re-entering this screen while already
  // fullscreen fires no event, so the previous approach reported "you left
  // fullscreen" when the student had done nothing.
  const isFullscreen = useSyncExternalStore(
    subscribeToFullscreen,
    () => Boolean(document.fullscreenElement),
    () => false, // the server has no fullscreen state
  );

  // Keep the preview wired to the stream whenever either changes.
  useEffect(() => {
    if (videoRef.current && stream) videoRef.current.srcObject = stream;
  }, [stream]);

  // Release the camera if the student leaves before starting. Once the exam
  // takes the stream it owns it, so the flag stops us killing a live feed.
  const handedOff = useRef(false);
  useEffect(() => {
    return () => {
      if (!handedOff.current) stream?.getTracks().forEach((track) => track.stop());
    };
  }, [stream]);

  async function requestCamera() {
    setCameraRequesting(true);
    setCameraError(null);
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError(
          "This browser cannot provide camera access. Use a recent desktop Chrome, Edge, or Firefox.",
        );
        return;
      }
      // Constrained rather than `video: true`: browsers commonly default to
      // 640x480, which is too little detail for a hand-held phone to be
      // detectable. `ideal` degrades gracefully on a camera that cannot manage
      // 720p rather than failing outright.
      const media = await navigator.mediaDevices.getUserMedia({
        video: PROCTORING_VIDEO_CONSTRAINTS,
        audio: false,
      });
      setStream(media);
      setChecks(buildChecks(media));
      setStage("system");
    } catch (error) {
      const name = (error as DOMException)?.name;
      if (name === "NotAllowedError" || name === "SecurityError") {
        setCameraError(
          "Camera access was blocked. Allow the camera for this site in your browser's address bar, then try again.",
        );
      } else if (name === "NotFoundError" || name === "OverconstrainedError") {
        setCameraError("No camera was found. Connect a webcam and try again.");
      } else if (name === "NotReadableError") {
        setCameraError("Your camera is in use by another application. Close it and try again.");
      } else {
        setCameraError("The camera could not be started. Check your device and try again.");
      }
    } finally {
      setCameraRequesting(false);
    }
  }

  /** Builds the checks that apply to this test, from real browser state. */
  const buildChecks = useCallback(
    (activeStream: MediaStream | null = stream): CheckResult[] => {
    const results: CheckResult[] = [];

    if (config.camera_enabled) {
      const live =
        activeStream?.getVideoTracks().some((t) => t.readyState === "live") ?? false;
      results.push({
        id: "camera",
        label: "Camera",
        icon: Camera,
        required: true,
        state: live ? "ok" : "failed",
        detail: live ? "Streaming" : "Not available",
      });
    }

    if (config.fullscreen_enforced) {
      const supported =
        typeof document.documentElement.requestFullscreen === "function";
      results.push({
        id: "fullscreen",
        label: "Fullscreen",
        icon: Maximize,
        required: true,
        state: supported ? "ok" : "failed",
        detail: supported ? "Supported" : "Not supported on this device",
      });
    }

    if (config.tab_monitoring) {
      const supported = typeof document.visibilityState === "string";
      results.push({
        id: "tabs",
        label: "Tab monitoring",
        icon: Monitor,
        required: true,
        state: supported ? "ok" : "failed",
        detail: supported ? "Active" : "Not supported on this device",
      });
    }

    // Detection models run on the camera feed, so they need nothing extra of
    // their own; listed so the student knows what is watching.
    for (const [enabled, label] of [
      [config.phone_detection, "Phone detection"],
      [config.book_detection, "Book detection"],
      [config.multiple_face_detection, "Multiple face detection"],
    ] as const) {
      if (enabled) {
        results.push({
          id: label,
          label,
          icon: ShieldCheck,
          required: false,
          state: activeStream ? "ok" : "skipped",
          detail: activeStream ? "Monitoring the camera feed" : "Requires the camera",
        });
      }
    }

    results.push({
      id: "network",
      label: "Network",
      icon: Wifi,
      required: true,
      state: navigator.onLine ? "ok" : "failed",
      detail: navigator.onLine ? "Connected" : "Offline",
    });

      return results;
    },
    [config, stream],
  );

  const runSystemCheck = useCallback(() => setChecks(buildChecks()), [buildChecks]);

  /** Marks the stream as the exam's before handing it over. */
  function handOff() {
    handedOff.current = true;
    onReady(stream);
  }

  // A failed start means the exam never took the stream, so this component
  // owns it again and must stop it on unmount. Without this the camera would
  // stay on after navigating away.
  useEffect(() => {
    if (startError) handedOff.current = false;
  }, [startError]);

  async function enterFullscreen() {
    setFullscreenError(null);
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      }
      setStage("ready");
    } catch {
      setFullscreenError(
        "Fullscreen was refused. Allow it when prompted, or exit picture-in-picture and try again.",
      );
    }
  }

  const blockingFailure = checks.some((c) => c.required && c.state === "failed");

  // Steps are derived from the config, so the progress bar only shows what
  // this test actually requires.
  const steps: Stage[] = [
    "instructions",
    ...(config.camera_enabled ? (["camera"] as Stage[]) : []),
    "system",
    ...(config.fullscreen_enforced ? (["fullscreen"] as Stage[]) : []),
    "ready",
  ];

  function goAfterInstructions() {
    if (config.camera_enabled) {
      setStage("camera");
      return;
    }
    setChecks(buildChecks());
    setStage("system");
  }

  function goAfterSystem() {
    setStage(config.fullscreen_enforced ? "fullscreen" : "ready");
  }

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <StepIndicator steps={steps} current={stage} />

      {stage === "instructions" && (
        <Panel
          title="Before you begin"
          description="Read these carefully. You have one attempt at this test."
        >
          <dl className="grid gap-3 sm:grid-cols-3">
            <Fact icon={Clock} label="Duration" value={`${test.duration_minutes ?? "—"} min`} />
            <Fact icon={FileQuestion} label="Questions" value={String(test.question_count)} />
            <Fact icon={ShieldCheck} label="Total marks" value={String(test.total_marks)} />
          </dl>

          <ul className="flex flex-col gap-2.5 text-sm">
            <Rule>You have <strong>one attempt</strong>. Once submitted, you cannot reopen it.</Rule>
            <Rule>
              The timer runs on the server. Closing the tab or refreshing does not pause it, and
              your answers are saved as you go.
            </Rule>
            <Rule>
              The test submits itself automatically when the time runs out.
            </Rule>
            {config.camera_enabled && (
              <Rule>Your camera must stay on for the whole test.</Rule>
            )}
            {config.fullscreen_enforced && (
              <Rule>The test runs in fullscreen. Leaving fullscreen is recorded.</Rule>
            )}
            {config.tab_monitoring && (
              <Rule>Switching to another tab or window is recorded.</Rule>
            )}
            {config.phone_detection && <Rule>Phones detected in view are recorded.</Rule>}
            {config.book_detection && <Rule>Books or notes detected in view are recorded.</Rule>}
            {config.multiple_face_detection && (
              <Rule>More than one person in view is recorded.</Rule>
            )}
          </ul>

          <Button size="lg" onClick={goAfterInstructions} className="w-full sm:w-auto">
            I understand — continue
          </Button>
        </Panel>
      )}

      {stage === "camera" && (
        <Panel
          title="Camera access required"
          description="This test is invigilated. Your camera feed is used for monitoring only and is tied to this attempt."
        >
          {cameraError && <FormAlert message={cameraError} />}

          <div className="flex aspect-video w-full items-center justify-center overflow-hidden rounded-lg border border-border bg-muted">
            {stream ? (
              <video
                ref={videoRef}
                autoPlay
                muted
                playsInline
                className="size-full object-cover"
              />
            ) : (
              <Camera className="size-10 text-muted-foreground" strokeWidth={1.5} aria-hidden />
            )}
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <Button size="lg" onClick={requestCamera} disabled={cameraRequesting} className="gap-2">
              {cameraRequesting && <Loader2 className="size-4 animate-spin" aria-hidden />}
              {cameraError ? "Try again" : "Allow camera"}
            </Button>
            {/* No skip: a required check cannot be bypassed. */}
          </div>
        </Panel>
      )}

      {stage === "system" && (
        <Panel
          title="System check"
          description="Only the requirements this test actually uses are checked."
        >
          <ul className="flex flex-col divide-y divide-border rounded-lg border border-border">
            {checks.map((check) => (
              <li key={check.id} className="flex items-center gap-3 px-4 py-3">
                <check.icon
                  className="size-4 shrink-0 text-muted-foreground"
                  strokeWidth={1.75}
                  aria-hidden
                />
                <span className="flex-1 text-sm font-medium">{check.label}</span>
                <span className="text-xs text-muted-foreground">{check.detail}</span>
                <StateIcon state={check.state} />
              </li>
            ))}
          </ul>

          {blockingFailure && (
            <FormAlert message="A required check failed. Resolve it and re-run the check — the test cannot start until it passes." />
          )}

          <div className="flex flex-col gap-2 sm:flex-row">
            <Button variant="outline" size="lg" onClick={runSystemCheck}>
              Re-run checks
            </Button>
            <Button size="lg" onClick={goAfterSystem} disabled={blockingFailure}>
              Continue
            </Button>
          </div>
        </Panel>
      )}

      {stage === "fullscreen" && (
        <Panel
          title="Fullscreen required"
          description="The test must run in fullscreen. Leaving fullscreen during the test is recorded."
        >
          {fullscreenError && <FormAlert message={fullscreenError} />}
          <Button size="lg" onClick={enterFullscreen} className="gap-2">
            <Maximize className="size-4" aria-hidden />
            Enter fullscreen
          </Button>
        </Panel>
      )}

      {stage === "ready" && (
        <Panel
          title="You're ready"
          description={`You have ${test.duration_minutes ?? "—"} minutes once you begin.`}
        >
          {startError && <FormAlert message={startError} />}

          <ul className="flex flex-col divide-y divide-border rounded-lg border border-border">
            {config.camera_enabled && (
              <ReadyRow label="Camera" ok={Boolean(stream)} />
            )}
            <ReadyRow label="System check" ok={!blockingFailure} />
            {config.fullscreen_enforced && (
              <ReadyRow label="Fullscreen" ok={isFullscreen} />
            )}
          </ul>

          {config.fullscreen_enforced && !isFullscreen && (
            <FormAlert message="You left fullscreen. Re-enter it before starting." />
          )}

          <Button
            size="lg"
            disabled={
              starting ||
              blockingFailure ||
              (config.camera_enabled && !stream) ||
              (config.fullscreen_enforced && !isFullscreen)
            }
            onClick={handOff}
            className="gap-2"
          >
            {starting && <Loader2 className="size-4 animate-spin" aria-hidden />}
            Start exam
          </Button>
        </Panel>
      )}
    </div>
  );
}

function Panel({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-5 rounded-xl border border-border bg-card p-5 sm:p-6">
      <div className="flex flex-col gap-1">
        {/* h1, not h2. Exactly one Panel is on screen per preflight stage and
            nothing sits above it, so this is the page's heading — as h2 the
            whole screen had no h1 at all and started the document outline at
            level two, the only page in the app that did. */}
        <h1 className="text-lg font-semibold tracking-tight">{title}</h1>
        <p className="text-sm text-muted-foreground text-pretty">{description}</p>
      </div>
      {children}
    </section>
  );
}

function StepIndicator({ steps, current }: { steps: Stage[]; current: Stage }) {
  const index = steps.indexOf(current);
  return (
    <ol className="flex items-center gap-2" aria-label="Progress">
      {steps.map((step, i) => (
        <li key={step} className="flex flex-1 items-center gap-2">
          <span
            className={cn(
              "h-1.5 w-full rounded-full transition-colors",
              i <= index ? "bg-primary" : "bg-muted",
            )}
          />
          <span className="sr-only">
            {step}
            {i === index ? " (current)" : ""}
          </span>
        </li>
      ))}
    </ol>
  );
}

function StateIcon({ state }: { state: CheckState }) {
  if (state === "ok") {
    return (
      <CheckCircle2
        className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400"
        aria-label="Ready"
      />
    );
  }
  if (state === "failed") {
    return <XCircle className="size-4 shrink-0 text-destructive" aria-label="Failed" />;
  }
  if (state === "checking") {
    return <Loader2 className="size-4 shrink-0 animate-spin text-muted-foreground" aria-hidden />;
  }
  return (
    <AlertTriangle
      className="size-4 shrink-0 text-amber-600 dark:text-amber-400"
      aria-label="Not checked"
    />
  );
}

function ReadyRow({ label, ok }: { label: string; ok: boolean }) {
  return (
    <li className="flex items-center gap-3 px-4 py-3">
      <span className="flex-1 text-sm font-medium">{label}</span>
      <StateIcon state={ok ? "ok" : "failed"} />
    </li>
  );
}

function Fact({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof Clock;
  label: string;
  value: string;
}) {
  return (
    <div className="flex flex-col gap-1 rounded-lg border border-border p-3">
      <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Icon className="size-3.5" strokeWidth={1.75} aria-hidden />
        {label}
      </dt>
      <dd className="text-lg font-semibold tabular-nums">{value}</dd>
    </div>
  );
}

function Rule({ children }: { children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-2.5">
      <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-muted-foreground" aria-hidden />
      <span className="text-pretty">{children}</span>
    </li>
  );
}
