"use client";

import { useState } from "react";
import { ImageOff, Info, X, ZoomIn } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { eventIcon, eventLabel, severityStyle } from "@/lib/proctoring-events";
import type { EvidenceEvent, EvidenceImage } from "@/lib/types/teacher";
import { cn, formatDateTime } from "@/lib/utils";

/**
 * The frames kept when violations were confirmed.
 *
 * The frames are the subject here, so they are what the layout is built
 * around: each event is a heading and a row of images, not a card with images
 * inside it. Boxing every event made the chrome compete with the photographs,
 * which are the only thing on this tab a teacher actually needs to look at.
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
      <div className="flex flex-col gap-6">
        <EmptyState
          icon={ImageOff}
          title="No evidence images were stored"
          description={`${events.length} ${events.length === 1 ? "event was" : "events were"} recorded for this attempt, but no frame was kept ${events.length === 1 ? "for it" : "for any of them"}.`}
          variant="block"
        />
        <div className="flex max-w-prose flex-col gap-2 text-sm text-muted-foreground">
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
    <div className="flex flex-col gap-8">
      <p className="max-w-prose text-sm leading-relaxed text-muted-foreground">
        {totalImages} {totalImages === 1 ? "frame" : "frames"} kept across {withImages.length}{" "}
        {withImages.length === 1 ? "event" : "events"}. One frame is stored when a violation is
        confirmed — not one per video frame — so these are moments, not a recording.
      </p>

      <div className="flex flex-col divide-y divide-border/70">
        {withImages.map((event, index) => {
          const Icon = eventIcon(event.kind);
          const label = eventLabel(event.kind);

          return (
            <section
              key={event.event_id}
              style={{ animationDelay: `${Math.min(index, 10) * 60}ms` }}
              className="flex flex-col gap-4 py-6 first:pt-0 last:pb-0 motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-bottom-2 motion-safe:duration-300 motion-safe:fill-mode-backwards"
            >
              <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                    <Icon className="size-3.5" strokeWidth={1.75} aria-hidden />
                  </span>
                  <div className="flex min-w-0 flex-col">
                    <h3 className="truncate text-sm font-semibold">{label}</h3>
                    <span className="text-xs text-muted-foreground">
                      {formatDateTime(event.occurred_at)}
                      {event.duration_seconds !== null &&
                        ` · ${event.duration_seconds.toFixed(1)}s`}
                      {` · ${event.evidence.length} ${event.evidence.length === 1 ? "frame" : "frames"}`}
                    </span>
                  </div>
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
                        severityStyle(event.severity),
                      )}
                    >
                      {event.severity.toLowerCase()}
                    </span>
                  )}
                </div>
              </header>

              <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {event.evidence.map((image) => (
                  <li key={image.id} className="flex flex-col gap-1.5">
                    {image.url ? (
                      <>
                        <button
                          type="button"
                          onClick={() => setZoomed({ image, event })}
                          aria-label={`Enlarge the frame captured at ${formatDateTime(image.captured_at)}`}
                          className={cn(
                            "group relative block w-full overflow-hidden rounded-lg border border-border/70 bg-muted",
                            "transition-[border-color,box-shadow] duration-(--duration-base) ease-(--ease-entrance)",
                            "outline-none hover:border-primary/40 hover:shadow-raised focus-visible:ring-3 focus-visible:ring-ring/50",
                          )}
                        >
                          {/* A plain <img>, not next/image: these are signed URLs on
                              a private bucket that expire in minutes, so the image
                              optimiser has nothing stable to cache and would only
                              add a proxy hop for a photograph of a student. */}
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={image.url}
                            alt={`Frame captured when ${label.toLowerCase()} at ${formatDateTime(image.captured_at)}`}
                            loading="lazy"
                            className="aspect-video w-full object-cover"
                          />
                          <span className="absolute inset-0 flex items-center justify-center bg-black/0 transition-colors duration-(--duration-base) group-hover:bg-black/40">
                            <ZoomIn className="size-6 text-white opacity-0 transition-opacity duration-(--duration-base) group-hover:opacity-100" />
                          </span>
                        </button>
                        <span className="flex items-baseline justify-between gap-2 text-xs text-muted-foreground">
                          <span className="truncate">{formatDateTime(image.captured_at)}</span>
                          {image.confidence !== null && (
                            <span className="shrink-0 tabular-nums">
                              {Math.round(image.confidence * 100)}%
                            </span>
                          )}
                        </span>
                      </>
                    ) : (
                      <div className="flex aspect-video w-full flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border px-3 text-center">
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
          );
        })}
      </div>

      <div className="flex items-start gap-3 border-l-2 border-amber-500/60 py-1 pl-4">
        <Info
          className="mt-0.5 size-4 shrink-0 text-amber-700 dark:text-amber-400"
          strokeWidth={1.75}
          aria-hidden
        />
        <p className="max-w-prose text-sm leading-relaxed text-muted-foreground text-pretty">
          A frame shows what the camera saw at one moment, not what it meant. A phone in shot may
          not have been used, and a second person may have been passing through. Treat these as
          the starting point of a conversation with the student, not as a conclusion.
        </p>
      </div>

      {zoomed && (
        <Lightbox image={zoomed.image} event={zoomed.event} onClose={() => setZoomed(null)} />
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
  const label = eventLabel(event.kind);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Evidence for ${label}`}
      className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-3 bg-black/85 p-4 motion-safe:animate-in motion-safe:fade-in-0 motion-safe:duration-150"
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
        className="flex max-h-full w-full max-w-4xl flex-col gap-3 motion-safe:animate-in motion-safe:zoom-in-95 motion-safe:duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 text-white">
          <div className="flex min-w-0 flex-col">
            <span className="truncate text-sm font-semibold">{label}</span>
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
          alt={`Frame captured when ${label.toLowerCase()}`}
          className="max-h-[75vh] w-full rounded-lg object-contain"
        />
      </div>
    </div>
  );
}
