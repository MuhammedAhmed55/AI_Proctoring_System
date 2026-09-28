import Link from "next/link";
import { ShieldCheck } from "lucide-react";

import { LogoutButton } from "@/components/auth/logout-button";
import { ThemeToggle } from "@/components/theme-toggle";

/**
 * Onboarding has its own shell, deliberately not the auth one.
 *
 * This route used to live inside the (auth) group, so it inherited the
 * split-screen marketing panel built for sign-in — the reader was pitched
 * "Exam integrity, monitored by AI" while filling in their own student ID, and
 * the form was squeezed into the remaining half of the screen. Someone in
 * onboarding has already signed up; they are not being sold to any more, they
 * are doing a task.
 *
 * Moving the directory out of (auth) is what removes that panel. Route groups
 * do not appear in the URL, so /onboarding is unchanged and the proxy rules,
 * which match on pathname, are untouched.
 */
export default function OnboardingLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative flex min-h-full flex-1 flex-col">
      {/*
        The same opt-out the landing page and the auth routes use - see the
        body::before rule in globals.css.

        This route was the only one that did NOT carry it, so it was getting
        the global three-radial ambient wash (tinted with --gradient-from /
        --gradient-to, hence the teal, orange and blue zones) AND a second
        wash of its own on top. Two background systems stacked on one page.
        Removing both leaves the flat --background surface every other public
        route already sits on.
      */}
      <div data-ambient="off" hidden />

      {/*
        Transparent, matching the auth routes: no bar, no fill, no rule. The
        controls read as floating over the page rather than as a navbar with
        the page starting underneath it. Kept in flow rather than absolutely
        placed, because onboarding scrolls - the auth pages can float theirs
        because the form is centred and the page never moves.
      */}
      <header>
        <div className="mx-auto flex h-16 w-full max-w-4xl items-center justify-between px-5 sm:px-8">
          <Link
            href="/"
            className="flex items-center gap-2 rounded-lg text-sm font-semibold tracking-tight outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            <ShieldCheck className="size-5 text-primary" aria-hidden />
            <span>ProctorAI</span>
          </Link>
          <div className="flex items-center gap-1">
            <ThemeToggle />
            <LogoutButton variant="ghost" size="sm" />
          </div>
        </div>
      </header>

      {/*
        Scrolls naturally. A fixed-height centred box clipped the longer steps
        on a laptop — the academic step is six fields and simply does not fit
        in a viewport-height container.
      */}
      <main className="mx-auto w-full max-w-4xl flex-1 px-5 py-10 sm:px-8 sm:py-14">
        {children}
      </main>
    </div>
  );
}
