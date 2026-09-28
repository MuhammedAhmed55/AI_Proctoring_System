"use client";

import Link from "next/link";
import { Check } from "lucide-react";

import { Button } from "@/components/ui/button";

/**
 * The end of the flow.
 *
 * A screen rather than a toast: submitting an application is the last thing
 * this person does here, and the two facts they need — it arrived, and they
 * cannot sign in yet — should still be on screen a minute later, not gone in
 * four seconds.
 *
 * The status line is deliberately literal. "Pending review" is the account's
 * real state, and /pending-approval will keep reporting it until an
 * administrator acts.
 *
 * The reveal is staged rather than simultaneous — mark, then headline, then
 * the status and the way out. It reads as an outcome arriving instead of a
 * page appearing, and the whole sequence is over in about 400ms so it never
 * becomes something to wait through. No confetti: an application entering a
 * review queue is not a celebration, and pretending otherwise would oversell
 * what just happened.
 */

/** One shared entrance, offset per element. */
function stagger(delayMs: number) {
  return {
    animationDelay: `${delayMs}ms`,
  };
}

const ENTER =
  "motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-bottom-2 motion-safe:duration-500 motion-safe:fill-mode-backwards";

export function SuccessStep({ roleLabel }: { roleLabel: string }) {
  return (
    <div className="mx-auto max-w-lg overflow-hidden rounded-2xl border border-border/70 bg-card p-8 text-center shadow-raised sm:p-10">
      <div className="flex flex-col items-center gap-6">
        <span
          style={stagger(0)}
          className={`relative flex size-16 items-center justify-center rounded-full bg-primary/10 text-primary ring-1 ring-primary/20 ${ENTER}`}
        >
          <Check className="size-8" strokeWidth={2.5} aria-hidden />
        </span>

        <div style={stagger(90)} className={`flex flex-col gap-2 ${ENTER}`}>
          <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">
            Application submitted
          </h1>
          <p className="text-sm leading-relaxed text-muted-foreground text-pretty">
            Your {roleLabel.toLowerCase()} application has been sent to your administrator for
            review. You will be able to sign in to ProctorAI once it has been approved.
          </p>
        </div>

        {/* items-center on the card and justify-center on the row: the card
            inherits text-center from the page, which centred the label but left
            the status itself packed against the left edge, because a flex row
            does not follow text-align. */}
        <div
          style={stagger(180)}
          className={`flex w-full max-w-xs flex-col items-center gap-2 rounded-xl border border-border/70 bg-muted/30 px-4 py-3 ${ENTER}`}
        >
          <span className="font-mono text-[10px] tracking-[0.14em] text-muted-foreground uppercase">
            Application status
          </span>
          <span className="flex items-center justify-center gap-2 text-sm font-medium">
            <span aria-hidden className="relative flex size-2">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-primary opacity-60 motion-reduce:hidden" />
              <span className="relative inline-flex size-2 rounded-full bg-primary" />
            </span>
            Pending review
          </span>
        </div>

        <div style={stagger(260)} className={`flex flex-col items-center gap-3 ${ENTER}`}>
          <Button nativeButton={false} render={<Link href="/pending-approval" />}>
            View application status
          </Button>
          <p className="text-xs text-muted-foreground">
            It is safe to close this page — nothing else is needed from you.
          </p>
        </div>
      </div>
    </div>
  );
}
