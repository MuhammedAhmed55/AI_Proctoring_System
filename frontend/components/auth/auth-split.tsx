import type { ReactNode } from "react";
import Link from "next/link";
import { LockKeyhole, ShieldCheck } from "lucide-react";

import { AuthShowcase } from "@/components/auth/auth-showcase";
import { ThemeToggle } from "@/components/theme-toggle";
import { cn } from "@/lib/utils";

/**
 * The two-column auth shell.
 *
 * `showcase` decides which side the product preview sits on: right for signing
 * in, left for signing up. The preview carries different copy and starts the
 * session loop at a different moment in each mode, so the two pages are
 * related without being the same page mirrored.
 *
 * There is deliberately NO header. The wordmark and the theme control are two
 * absolutely placed utility controls: they take no space in the layout, they
 * have no bar, no background and no rule beneath them, and nothing else on the
 * page lines up with them.
 *
 * The form is not in a card. A bordered panel on this side would divide the
 * screen into "form" and "illustration"; without it the two halves are one
 * surface with a hairline down the middle, which is what makes them read as a
 * single product rather than a form next to a picture.
 *
 * Column order is set with grid placement rather than by reordering the DOM,
 * so the form stays first in the document for a screen reader and for anyone
 * tabbing in, on both pages and at every width.
 */
export function AuthSplit({
  showcase,
  mode,
  children,
}: {
  showcase: "left" | "right";
  mode: "signIn" | "signUp";
  children: ReactNode;
}) {
  return (
    <div className="relative grid min-h-full flex-1 lg:grid-cols-2">
      {/* Positioned against the whole page, not a column, so the wordmark sits
          at the far left edge and the control at the far right edge on both
          pages - regardless of which side the preview is on. */}
      <Link
        href="/"
        className="absolute top-5 left-5 z-20 flex items-center gap-2 rounded-lg text-sm font-semibold tracking-tight outline-none focus-visible:ring-2 focus-visible:ring-ring/50 sm:top-6 sm:left-8"
      >
        <ShieldCheck className="size-5 text-primary" aria-hidden />
        ProctorAI
      </Link>
      <div className="absolute top-5 right-5 z-20 sm:top-6 sm:right-8">
        <ThemeToggle />
      </div>

      <div
        className={cn(
          "flex flex-col",
          showcase === "left" ? "lg:col-start-2 lg:row-start-1" : "lg:col-start-1 lg:row-start-1",
        )}
      >
        {/* py-24 keeps the content clear of the utility controls above -
            including on the register page, where the content is taller than
            the viewport, the centring collapses, and this padding is the only
            thing holding the gap. Symmetric, so the column's centre is still
            the centre of the viewport. */}
        <main className="flex flex-1 items-center justify-center px-5 py-24 sm:px-8 lg:px-12">
          <div className="w-full max-w-[24rem]">
            <p className="mb-6 inline-flex items-center gap-2 rounded-full border border-border/70 bg-muted/40 py-1 pr-3 pl-1.5 text-[11px] font-medium tracking-[0.1em] text-muted-foreground uppercase">
              <span className="flex size-5 items-center justify-center rounded-full bg-primary/10 text-primary">
                <LockKeyhole className="size-3" aria-hidden />
              </span>
              Secure exam access
            </p>
            {children}
          </div>
        </main>
      </div>

      <AuthShowcase
        mode={mode}
        // A hairline on the edge the form meets, so the two halves read as one
        // surface divided rather than two panels pushed together.
        className={
          showcase === "left"
            ? "lg:col-start-1 lg:row-start-1 lg:border-r"
            : "lg:col-start-2 lg:row-start-1 lg:border-l"
        }
      />
    </div>
  );
}
