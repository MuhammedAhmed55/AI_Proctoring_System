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
        One very faint pool of light behind the card, and nothing else. The
        brief asked for texture that is "barely noticeable"; anything stronger
        competes with the form, which is the only thing on this page that
        matters.
      */}
      <div
        aria-hidden
        className="pointer-events-none fixed inset-0 -z-10 bg-[radial-gradient(60rem_40rem_at_50%_-10%,var(--primary),transparent_70%)] opacity-[0.05] dark:opacity-[0.07]"
      />

      <header className="border-b border-border/60">
        <div className="mx-auto flex h-14 w-full max-w-4xl items-center justify-between px-5 sm:px-8">
          <Link
            href="/"
            className="flex items-center gap-2 rounded-md text-sm font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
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
      <main className="mx-auto w-full max-w-2xl flex-1 px-5 py-10 sm:px-8 sm:py-14">
        {children}
      </main>
    </div>
  );
}
