"use client";

import { AlertTriangle, Camera, CheckCircle2, Loader2, WifiOff } from "lucide-react";

import type {
  AnalysisFrame,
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

const VIOLATION_COPY: Record<string, string> = {
  PHONE_DETECTED: "Phone detected",
  BOOK_DETECTED: "Book or notes detected",
  MULTIPLE_FACE_DETECTED: "More than one person detected",
  FACE_ABSENT: "Face not visible",
  LOOKING_AWAY: "Looking away from the screen",
  CAMERA_DISABLED: "Camera stopped",
};

export function ProctoringStatus({
  connection,
  analysis,
  violations,
  detectors,
  videoRef,
  error,
}: {
  connection: ProctoringConnectionState;
  analysis: AnalysisFrame | null;
  violations: ProctoringViolation[];
  detectors: Record<string, boolean>;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  error: string | null;
}) {
  const status = CONNECTION_COPY[connection];
  // Only closed events are stored, so only those are counted here — an open
  // condition is shown as a live warning instead.
  const recorded = violations.filter((v) => v.state === "closed");
  const latestOpen = violations.find((v) => v.state === "opened");

  // A detector that could not load must not read as "all clear".
  const faceUnavailable = analysis ? !analysis.face_available : false;
  const objectsUnavailable = analysis ? !analysis.objects_available : false;

  return (
    <aside className="flex h-fit flex-col gap-3 rounded-lg border border-border bg-card p-4 lg:w-56">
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
          {status.tone === "ok" && (
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-500 opacity-75" />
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
        className="aspect-video w-full rounded-md bg-muted object-cover ring-1 ring-border"
      />

      {error && (
        <p className="rounded-md bg-destructive/10 px-2.5 py-2 text-xs text-destructive text-pretty">
          {error}
        </p>
      )}

      {latestOpen && (
        <p
          role="alert"
          className="flex items-start gap-2 rounded-md bg-amber-500/12 px-2.5 py-2 text-xs text-amber-800 dark:text-amber-300"
        >
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          <span className="text-pretty">
            {VIOLATION_COPY[latestOpen.type] ?? latestOpen.type}
          </span>
        </p>
      )}

      <dl className="flex flex-col gap-1.5 border-t border-border pt-3 text-xs">
        <Line
          ok={analysis?.face_detected ?? false}
          unavailable={faceUnavailable}
          okLabel="Face detected"
          badLabel="Face not visible"
          unavailableLabel="Face check unavailable"
        />
        {/* One line when object detection is off, not the same message twice. */}
        {objectsUnavailable ? (
          <Line
            ok={false}
            unavailable
            okLabel=""
            badLabel=""
            unavailableLabel="Object check unavailable"
          />
        ) : (
          <>
            <Line
              ok={(analysis?.person_count ?? 0) <= 1}
              unavailable={false}
              okLabel={`${analysis?.person_count ?? 0} person in frame`}
              badLabel={`${analysis?.person_count ?? 0} people in frame`}
              unavailableLabel="Object check unavailable"
            />
            <Line
              ok={(analysis?.objects.length ?? 0) === 0}
              unavailable={false}
              okLabel="No prohibited objects"
              badLabel="Object detected"
              unavailableLabel="Object check unavailable"
            />
          </>
        )}
      </dl>

      {(detectors.face_analysis === false || detectors.object_detection === false) && (
        <p className="rounded-md bg-muted px-2.5 py-2 text-[11px] text-muted-foreground text-pretty">
          Some checks are not running on this server. Your exam is unaffected.
        </p>
      )}

      <p className="border-t border-border pt-3 text-xs text-muted-foreground">
        Recorded events:{" "}
        <span className="font-semibold tabular-nums text-foreground">{recorded.length}</span>
      </p>
    </aside>
  );
}

function Line({
  ok,
  unavailable,
  okLabel,
  badLabel,
  unavailableLabel,
}: {
  ok: boolean;
  unavailable: boolean;
  okLabel: string;
  badLabel: string;
  unavailableLabel: string;
}) {
  if (unavailable) {
    return (
      <div className="flex items-center gap-2 text-muted-foreground">
        <Camera className="size-3.5 shrink-0" aria-hidden />
        <span className="truncate">{unavailableLabel}</span>
      </div>
    );
  }
  return (
    <div
      className={cn(
        "flex items-center gap-2",
        ok ? "text-muted-foreground" : "text-amber-700 dark:text-amber-400",
      )}
    >
      {ok ? (
        <CheckCircle2 className="size-3.5 shrink-0" aria-hidden />
      ) : (
        <WifiOff className="size-3.5 shrink-0 rotate-0" aria-hidden />
      )}
      <span className="truncate">{ok ? okLabel : badLabel}</span>
    </div>
  );
}
