"use client";

import { ArrowLeft, ArrowRight, Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";

/**
 * The frame every step shares: a "Step n of m" line, a heading, one line of
 * reason, the content, and the navigation.
 *
 * Having one shell rather than each step drawing its own is what keeps the
 * spacing identical from screen to screen — the thing that makes a wizard feel
 * like one flow instead of four pages.
 *
 * The navigation sits on its own tinted bar at the foot of the card rather
 * than floating under it. On a long step the buttons then arrive as the end of
 * the card instead of as two controls adrift on the page, and Back and
 * Continue land in exactly the same place on every screen.
 */
export function StepShell({
  stepNumber,
  stepCount,
  title,
  description,
  children,
  onBack,
  onNext,
  nextLabel = "Continue",
  backLabel = "Back",
  submitting = false,
  nextDisabled = false,
  /** Role selection advances on click, so it renders no Continue button. */
  hideNext = false,
}: {
  stepNumber: number;
  stepCount: number;
  title: string;
  description: string;
  children: React.ReactNode;
  onBack?: () => void;
  onNext?: () => void;
  nextLabel?: string;
  backLabel?: string;
  submitting?: boolean;
  nextDisabled?: boolean;
  hideNext?: boolean;
}) {
  return (
    <div className="overflow-hidden rounded-2xl border border-border/70 bg-card shadow-raised">
      <div className="flex flex-col gap-6 p-6 sm:p-8">
        <header className="flex flex-col gap-2">
          <p className="font-mono text-[11px] font-medium tracking-[0.14em] text-primary uppercase tabular-nums">
            Step {stepNumber} of {stepCount}
          </p>
          <h1 className="text-xl font-semibold tracking-tight text-balance sm:text-[1.6rem]">
            {title}
          </h1>
          <p className="text-sm leading-relaxed text-muted-foreground text-pretty">
            {description}
          </p>
        </header>

        {children}
      </div>

      {(onBack || !hideNext) && (
        <div className="flex items-center justify-between gap-3 border-t border-border/60 bg-muted/30 px-6 py-4 sm:px-8">
          {onBack ? (
            <Button
              type="button"
              variant="ghost"
              onClick={onBack}
              disabled={submitting}
              className="group/back gap-1.5"
            >
              <ArrowLeft
                className="size-4 transition-transform duration-(--duration-fast) group-hover/back:-translate-x-0.5"
                aria-hidden
              />
              {backLabel}
            </Button>
          ) : (
            // Keeps Continue hard right even on the first step that has one,
            // so the button does not jump position between screens.
            <span />
          )}

          {!hideNext && (
            <Button
              type="button"
              onClick={onNext}
              disabled={submitting || nextDisabled}
              className="group/next gap-1.5"
            >
              {submitting && <Loader2 className="size-4 animate-spin" aria-hidden />}
              {nextLabel}
              {!submitting && (
                <ArrowRight
                  className="size-4 transition-transform duration-(--duration-fast) group-hover/next:translate-x-0.5"
                  aria-hidden
                />
              )}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
