"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  CameraOff,
  CheckCircle2,
  Loader2,
  MinusCircle,
  ScanFace,
  ShieldAlert,
  UserX,
} from "lucide-react";

import type {
  AnalysisFrame,
  CalibrationState,
  ProctoringConnectionState,
  ProctoringViolation,
} from "@/lib/proctoring-websocket";
import { cn } from "@/lib/utils";

/**
 * The student's view of invigilation.
 *
 * Deliberately calm and sparse. A student sitting an exam does not need
 * confidence scores or bounding boxes — they need to know monitoring is
 * working, and to be told plainly if something needs correcting. Anything more
 * is noise at the worst possible moment.
 *
 * Nothing here is decided locally: every line reflects what the backend
 * reported for the most recent frame.
 *
 * WHY EACH CHECK HAS THREE STATES, NOT TWO
 *
 * It used to be a boolean, and `person_count <= 1` counted as a pass — so an
 * empty chair rendered a green tick beside "0 person in frame". A student who
 * had walked out of shot was told everything was fine, in the one place the
 * interface exists to tell them otherwise.
 *
 * "Nobody there" and "two people there" are different situations needing
 * different words and different urgency, and neither is a pass. `ok | warn |
 * alert | unavailable` is the smallest vocabulary that can say so.
 */

const CONNECTION_COPY: Record<
  ProctoringConnectionState,
  { label: string; tone: "ok" | "warn" | "bad" | "idle" }
> = {
  idle: { label: "Starting proctoring…", tone: "idle" },
  connecting: { label: "Connecting…", tone: "idle" },
  connected: { label: "Proctoring active", tone: "ok" },
  reconnecting: { label: "Reconnecting…", tone: "warn" },
  closed: { label: "Proctoring stopped", tone: "idle" },
  unauthorised: { label: "Proctoring unavailable", tone: "bad" },
};

/** Human names for the objects the detector reports. */
const OBJECT_COPY: Record<string, string> = {
  cell_phone: "Phone",
  book: "Book or notes",
  laptop: "Laptop",
  screen: "Second screen",
  mouse: "Mouse",
};

const VIOLATION_COPY: Record<string, string> = {
  PHONE_DETECTED: "Phone detected",
  BOOK_DETECTED: "Book or notes detected",
  MULTIPLE_FACE_DETECTED: "More than one person detected",
  FACE_ABSENT: "Face not visible",
  LOOKING_AWAY: "Looking away from the screen",
  CAMERA_DISABLED: "Camera stopped",
};

/**
 * How long a reading stays trustworthy.
 *
 * Frames arrive several times a second. If they stop — a stalled socket, a
 * wedged worker — the last values would otherwise sit on screen indefinitely,
 * reading as a live "all clear" that nothing is actually checking. After this
 * the panel says so instead.
 */
const STALE_AFTER_MS = 6000;

type CheckState = "ok" | "warn" | "alert" | "unavailable";

export function ProctoringStatus({
  connection,
  analysis,
  violations,
  detectors,
  videoRef,
  error,
  calibration,
}: {
  connection: ProctoringConnectionState;
  analysis: AnalysisFrame | null;
  violations: ProctoringViolation[];
  detectors: Record<string, boolean>;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  error: string | null;
  calibration: CalibrationState;
}) {
  const status = CONNECTION_COPY[connection];
  // Only closed events are stored, so only those are counted here — an open
  // condition is shown as a live warning instead.
  const recorded = violations.filter((v) => v.state === "closed");
  const latestOpen = violations.find((v) => v.state === "opened");

  const stale = useIsStale(analysis, connection);

  // A detector that could not load must not read as "all clear".
  const faceUnavailable = analysis ? !analysis.face_available : false;
  const objectsUnavailable = analysis ? !analysis.objects_available : false;

  // While the baseline is being measured, head position means nothing yet.
  // Showing a warning during it would be exactly the false alarm the
  // calibration exists to prevent.
  const calibrating = calibration === "PENDING" || calibration === "COLLECTING";

  // Named, not merely counted. "Object detected" tells a student nothing
  // actionable; "Phone visible" tells them what to put away.
  const flagged = (analysis?.objects ?? []).filter(
    (object) => object.label === "cell_phone" || object.label === "book",
  );
  const flaggedNames = [
    ...new Set(flagged.map((object) => OBJECT_COPY[object.label] ?? object.label)),
  ];

  const people = analysis?.person_count ?? 0;

  return (
    <aside className="flex h-fit flex-col gap-3 rounded-lg border border-border bg-card p-4 lg:w-64 xl:w-72">
      {/* --- connection ------------------------------------------------ */}
      <div className="flex items-center gap-2">
        <span
          aria-hidden
          className={cn(
            "relative flex size-2 shrink-0 rounded-full",
            status.tone === "ok" && "bg-emerald-500",
            status.tone === "warn" && "bg-amber-500",
            status.tone === "bad" && "bg-destructive",
            status.tone === "idle" && "bg-muted-foreground",
          )}
        >
          {status.tone === "ok" && !stale && (
            // motion-reduce: a permanently pulsing dot is exactly the kind of
            // ambient motion that reduced-motion settings exist to stop.
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-500 opacity-75 motion-reduce:hidden" />
          )}
        </span>
        <span className="text-xs font-medium">{status.label}</span>
        {connection === "reconnecting" && (
          <Loader2 className="size-3 animate-spin text-muted-foreground" aria-hidden />
        )}
      </div>

      {/* The sampling source. Shown small so the student can see themselves —
          knowing the camera works is reassuring — and it must stay in the DOM
          and playing for frames to be capturable. */}
      <video
        ref={videoRef}
        autoPlay
        muted
        playsInline
        aria-label="Your camera feed"
        className={cn(
          "aspect-video w-full rounded-md bg-muted object-cover ring-1 ring-border transition-opacity",
          // Dimmed rather than hidden when readings go stale: the picture is
          // still real, it is the ANALYSIS that has stopped.
          stale && "opacity-60",
        )}
      />

      {error && (
        <Banner tone="bad" icon={ShieldAlert}>
          {error}
        </Banner>
      )}

      {/* Stale outranks every per-check line below, because when frames have
          stopped arriving none of those lines mean anything. */}
      {stale && !error && (
        <Banner tone="warn" icon={AlertTriangle} live>
          Checks have paused. Your exam is still being recorded — keep going.
        </Banner>
      )}

      {calibrating && connection === "connected" && !stale && (
        <Banner tone="info" icon={ScanFace}>
          Setting up. Look at your screen normally for a few seconds.
        </Banner>
      )}

      {calibration === "FAILED" && (
        <p className="rounded-md bg-muted px-2.5 py-2 text-xs text-muted-foreground text-pretty">
          Head position could not be measured, so standard limits are in use. Sit facing your
          screen as usual.
        </p>
      )}

      {!calibrating && !stale && latestOpen && (
        <Banner tone="warn" icon={AlertTriangle} live>
          {VIOLATION_COPY[latestOpen.type] ?? latestOpen.type}
        </Banner>
      )}

      {/* --- per-check detail ------------------------------------------ */}
      <dl
        className={cn(
          "flex flex-col gap-2 border-t border-border pt-3 text-xs transition-opacity",
          stale && "opacity-50",
        )}
      >
        <Check
          state={
            faceUnavailable
              ? "unavailable"
              : calibrating
                ? "ok"
                : analysis?.face_detected
                  ? "ok"
                  : "warn"
          }
          label={
            faceUnavailable
              ? "Face check unavailable"
              : calibrating
                ? "Measuring head position"
                : analysis?.face_detected
                  ? "Face detected"
                  : "Face not visible"
          }
        />

        {objectsUnavailable ? (
          <Check state="unavailable" label="Object check unavailable" />
        ) : (
          <>
            <Check
              // Zero is NOT a pass. An empty frame is the student having left,
              // which is the thing this panel most needs to tell them.
              state={people === 0 ? "warn" : people === 1 ? "ok" : "alert"}
              label={
                people === 0
                  ? "No one in frame"
                  : people === 1
                    ? "1 person in frame"
                    : `${people} people in frame`
              }
            />
            <Check
              state={flaggedNames.length === 0 ? "ok" : "alert"}
              label={
                flaggedNames.length === 0
                  ? "No prohibited objects"
                  : `${flaggedNames.join(", ")} visible`
              }
            />
          </>
        )}
      </dl>

      {(detectors.face_analysis === false || detectors.object_detection === false) && (
        <p className="rounded-md bg-muted px-2.5 py-2 text-xs text-muted-foreground text-pretty">
          Some checks are not running on this server. Your exam is unaffected.
        </p>
      )}

      <p className="border-t border-border pt-3 text-xs text-muted-foreground">
        Recorded events:{" "}
        <span
          className={cn(
            "font-semibold tabular-nums",
            recorded.length === 0 ? "text-foreground" : "text-amber-700 dark:text-amber-400",
          )}
        >
          {recorded.length}
        </span>
      </p>
    </aside>
  );
}

/**
 * Whether the last analysis is old enough to stop trusting.
 *
 * Driven by a timer as well as by new frames: without one, a socket that goes
 * quiet produces no render, so the panel would keep showing the last good
 * reading forever with nothing to trigger the correction.
 */
function useIsStale(analysis: AnalysisFrame | null, connection: ProctoringConnectionState) {
  // 0, not Date.now(): reading the clock during render is impure, and the
  // value is meaningless until a frame has actually arrived anyway.
  const lastSeen = useRef(0);
  const [stale, setStale] = useState(false);

  // A ref write, not setState — recording when the last frame landed must not
  // itself trigger a render, or every frame would render twice.
  useEffect(() => {
    if (analysis) lastSeen.current = Date.now();
  }, [analysis]);

  // The interval is the external source this hook subscribes to. Without it a
  // socket that goes quiet produces no render at all, so nothing would ever
  // notice the readings had gone cold. setState lives in the callback, where
  // it belongs; React bails out when the value is unchanged, so a quiet
  // second costs nothing.
  useEffect(() => {
    const id = setInterval(() => {
      setStale(lastSeen.current !== 0 && Date.now() - lastSeen.current > STALE_AFTER_MS);
    }, 1000);
    return () => clearInterval(id);
  }, []);

  // Derived during render. Not being connected is its own message in the
  // header, so it is not additionally reported as stale.
  return connection === "connected" && stale;
}

const CHECK_META: Record<
  CheckState,
  { icon: typeof CheckCircle2; className: string }
> = {
  ok: { icon: CheckCircle2, className: "text-muted-foreground" },
  // Something the student can fix by moving — amber, not red.
  warn: { icon: UserX, className: "text-amber-700 dark:text-amber-400" },
  // Something that will be recorded against them.
  alert: { icon: ShieldAlert, className: "text-destructive" },
  // The check itself is not running. Neutral: it is not their problem, and it
  // must never look like a pass.
  unavailable: { icon: MinusCircle, className: "text-muted-foreground/70" },
};

function Check({ state, label }: { state: CheckState; label: string }) {
  const meta = CHECK_META[state];
  const Icon = meta.icon;

  return (
    <div className={cn("flex items-start gap-2", meta.className)}>
      <Icon className="mt-px size-3.5 shrink-0" aria-hidden />
      {/* Wraps rather than truncating: a cut-off "Phone, Book or notes visi…"
          withholds the one detail that makes the warning actionable. */}
      <span className="text-pretty">{label}</span>
      {/* Screen readers get the severity, which the icon alone conveys only
          visually. */}
      {state !== "ok" && (
        <span className="sr-only">
          {state === "unavailable" ? " (check unavailable)" : " (needs attention)"}
        </span>
      )}
    </div>
  );
}

function Banner({
  tone,
  icon: Icon,
  live,
  children,
}: {
  tone: "info" | "warn" | "bad";
  icon: typeof AlertTriangle;
  /** Announce changes to screen readers, for states that appear mid-exam. */
  live?: boolean;
  children: React.ReactNode;
}) {
  return (
    <p
      {...(live ? { role: "alert" as const } : {})}
      className={cn(
        "flex items-start gap-2 rounded-md px-2.5 py-2 text-xs",
        tone === "info" && "bg-sky-500/12 text-sky-800 dark:text-sky-300",
        tone === "warn" && "bg-amber-500/12 text-amber-800 dark:text-amber-300",
        tone === "bad" && "bg-destructive/10 text-destructive",
      )}
    >
      <Icon className="mt-0.5 size-3.5 shrink-0" aria-hidden />
      <span className="text-pretty">{children}</span>
    </p>
  );
}

/** Kept for the camera-off state used elsewhere in the exam shell. */
export { CameraOff };
