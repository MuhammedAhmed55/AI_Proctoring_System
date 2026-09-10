"use client";

import { useState } from "react";
import { AlertTriangle, ImageOff, X, ZoomIn } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import type { EvidenceEvent, EvidenceImage } from "@/lib/types/teacher";
import { cn, formatDateTime } from "@/lib/utils";

const EVENT_LABELS: Record<string, string> = {
  PHONE_DETECTED: "Phone detected",
  BOOK_DETECTED: "Book or notes detected",
  MULTIPLE_FACE_DETECTED: "More than one person detected",
  FACE_ABSENT: "Face not visible",
  LOOKING_AWAY: "Looking away from the screen",
  TAB_SWITCH: "Switched away from the exam tab",
  FULLSCREEN_EXIT: "Left fullscreen",
  CAMERA_DISABLED: "Camera stopped",
};

const SEVERITY_STYLES: Record<string, string> = {
  HIGH: "bg-destructive/12 text-destructive",
  MEDIUM: "bg-amber-500/12 text-amber-700 dark:text-amber-400",
  LOW: "bg-muted text-muted-foreground",
};

/**
 * The frames kept when violations were confirmed.
 *
 * Two honest empty states, and they mean different things — conflating them
 * would mislead a teacher about what the system actually saw:
 *
 *   no events at all      nothing was detected during this attempt
 *   events but no images  something was detected, but no frame was stored
 *                         (evidence capture off, storage unreachable, or the
 *                         event predates evidence capture entirely)
 *
 * Browser-reported events — tab switches, leaving fullscreen — never have an
 * image. There is no camera frame that shows a tab change, and inventing one
 * from the surrounding seconds would be presenting an unrelated picture as
 * evidence.
 */
export function EvidenceGallery({ events }: { events: EvidenceEvent[] }) {
  const [zoomed, setZoomed] = useState<{ image: EvidenceImage; event: EvidenceEvent } | null>(
    null,
  );

  const withImages = events.filter((event) => event.evidence.length > 0);
  const totalImages = withImages.reduce((sum, event) => sum + event.evidence.length, 0);

  if (events.length === 0) {
    return (
      <EmptyState
        icon={ImageOff}
        title="No proctoring events"
        description="Nothing was detected during this attempt, so there is no evidence to show."
        variant="block"
      />
    );
  }

  if (withImages.length === 0) {
    return (
      <div className="flex flex-col gap-4">
        <EmptyState
          icon={ImageOff}
          title="No evidence images were stored"
          description={`${events.length} ${events.length === 1 ? "event was" : "events were"} recorded for this attempt, but no frame was kept ${events.length === 1 ? "for it" : "for any of them"}.`}
          variant="block"
        />
        <div className="flex flex-col gap-2 rounded-lg border border-border p-5 text-sm text-muted-foreground">
          <p className="font-medium text-foreground">Why this can happen</p>
          <ul className="flex list-disc flex-col gap-1 pl-5">
            <li>
              The events are browser-reported — a tab switch or leaving fullscreen has no camera
              frame to capture.
            </li>
            <li>Evidence capture is switched off on the proctoring service.</li>
            <li>The attempt predates evidence capture being enabled.</li>
            <li>The image store was unreachable while the exam was running.</li>
          </ul>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <p className="text-sm text-muted-foreground">
        {totalImages} {totalImages === 1 ? "frame" : "frames"} kept across {withImages.length}{" "}
        {withImages.length === 1 ? "event" : "events"}. One frame is stored when a violation is
        confirmed — not one per video frame — so these are moments, not a recording.
      </p>

      {withImages.map((event) => (
        <section key={event.event_id} className="overflow-hidden rounded-lg border border-border">
          <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-muted/40 px-4 py-3">
            <div className="flex min-w-0 flex-col">
              <h3 className="text-sm font-semibold">
                {EVENT_LABELS[event.kind] ?? event.kind}
              </h3>
              <span className="text-xs text-muted-foreground">
                {formatDateTime(event.occurred_at)}
                {event.duration_seconds !== null &&
                  ` · ${event.duration_seconds.toFixed(1)}s`}
              </span>
            </div>
            <div className="flex items-center gap-2">
              {event.confidence !== null && (
                <span className="text-xs tabular-nums text-muted-foreground">
                  {Math.round(event.confidence * 100)}% confidence
                </span>
              )}
              {event.severity && (
                <span
                  className={cn(
                    "rounded-full px-2 py-0.5 text-xs font-medium",
                    SEVERITY_STYLES[event.severity] ?? SEVERITY_STYLES.LOW,
                  )}
                >
                  {event.severity.toLowerCase()}
                </span>
              )}
            </div>
          </header>

          <ul className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3">
            {event.evidence.map((image) => (
              <li key={image.id}>
                {image.url ? (
                  <button
                    type="button"
                    onClick={() => setZoomed({ image, event })}
                    className="group relative block w-full overflow-hidden rounded-md border border-border outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                  >
                    {/* A plain <img>, not next/image: these are signed URLs on
                        a private bucket that expire in minutes, so the image
                        optimiser has nothing stable to cache and would only
                        add a proxy hop for a photograph of a student. */}
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={image.url}
                      alt={`Frame captured when ${(
                        EVENT_LABELS[event.kind] ?? event.kind
                      ).toLowerCase()} at ${formatDateTime(image.captured_at)}`}
                      loading="lazy"
                      className="aspect-video w-full bg-muted object-cover"
                    />
                    <span className="absolute inset-0 flex items-center justify-center bg-black/0 transition-colors group-hover:bg-black/35">
                      <ZoomIn className="size-6 text-white opacity-0 transition-opacity group-hover:opacity-100" />
                    </span>
                    <span className="block border-t border-border bg-card px-2.5 py-1.5 text-left text-xs text-muted-foreground">
                      {formatDateTime(image.captured_at)}
                    </span>
                  </button>
                ) : (
                  <div className="flex aspect-video w-full flex-col items-center justify-center gap-2 rounded-md border border-dashed border-border px-3 text-center">
                    <ImageOff className="size-5 text-muted-foreground" aria-hidden />
                    <span className="text-xs text-muted-foreground text-pretty">
                      Image unavailable. It was captured, but the link could not be created.
                    </span>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}

      <p className="flex items-start gap-2.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm">
        <AlertTriangle
          className="mt-0.5 size-4 shrink-0 text-amber-700 dark:text-amber-400"
          aria-hidden
        />
        <span className="text-pretty">
          A frame shows what the camera saw at one moment, not what it meant. A phone in shot
          may not have been used, and a second person may have been passing through. Treat these
          as the starting point of a conversation with the student, not as a conclusion.
        </span>
      </p>

      {zoomed && (
        <Lightbox
          image={zoomed.image}
          event={zoomed.event}
          onClose={() => setZoomed(null)}
        />
      )}
    </div>
  );
}

function Lightbox({
  image,
  event,
  onClose,
}: {
  image: EvidenceImage;
  event: EvidenceEvent;
  onClose: () => void;
}) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Evidence for ${EVENT_LABELS[event.kind] ?? event.kind}`}
      className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-3 bg-black/80 p-4"
      onClick={onClose}
      // Escape closes it, and the container is focused on mount so the key
      // lands without the viewer having to click first.
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
      }}
      tabIndex={-1}
      ref={(node) => node?.focus()}
    >
      <div
        className="flex max-h-full w-full max-w-4xl flex-col gap-3"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 text-white">
          <div className="flex min-w-0 flex-col">
            <span className="truncate text-sm font-semibold">
              {EVENT_LABELS[event.kind] ?? event.kind}
            </span>
            <span className="text-xs text-white/70">
              {formatDateTime(image.captured_at)}
              {image.confidence !== null &&
                ` · ${Math.round(image.confidence * 100)}% confidence`}
              {image.width && image.height && ` · ${image.width}×${image.height}`}
            </span>
          </div>
          <Button variant="ghost" size="sm" onClick={onClose} aria-label="Close">
            <X className="size-4" aria-hidden />
          </Button>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={image.url ?? ""}
          alt={`Frame captured when ${(EVENT_LABELS[event.kind] ?? event.kind).toLowerCase()}`}
          className="max-h-[75vh] w-full rounded-lg object-contain"
        />
      </div>
    </div>
  );
}
