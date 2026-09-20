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
 */
export function SuccessStep({ roleLabel }: { roleLabel: string }) {
  return (
    <div className="flex animate-in flex-col items-center gap-6 py-6 text-center duration-300 fade-in-0 zoom-in-95">
      <span className="flex size-14 items-center justify-center rounded-full bg-primary/10 text-primary ring-1 ring-primary/20">
        <Check className="size-7" strokeWidth={2.5} aria-hidden />
      </span>

      <div className="flex flex-col gap-2">
        <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">
          Application submitted
        </h1>
        <p className="max-w-md text-sm text-muted-foreground text-pretty">
          Your {roleLabel.toLowerCase()} application has been sent to your administrator for
          review. You will be able to sign in to ProctorAI once it has been approved.
        </p>
      </div>

      {/* items-center on the card and justify-center on the row: the card
          inherits text-center from the page, which centred the label but left
          the status itself packed against the left edge, because a flex row
          does not follow text-align. */}
      <div className="flex w-full max-w-xs flex-col items-center gap-2 rounded-xl border border-border px-4 py-3">
        <span className="text-xs text-muted-foreground">Application status</span>
        <span className="flex items-center justify-center gap-2 text-sm font-medium">
          <span aria-hidden className="relative flex size-2">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-primary opacity-60" />
            <span className="relative inline-flex size-2 rounded-full bg-primary" />
          </span>
          Pending review
        </span>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row">
        <Button nativeButton={false} render={<Link href="/pending-approval" />}>
          View application status
        </Button>
      </div>

      <p className="text-xs text-muted-foreground">
        It is safe to close this page — nothing else is needed from you.
      </p>
    </div>
  );
}
