import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Compass, ShieldCheck } from "lucide-react";

import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "Page not found",
  robots: { index: false, follow: false },
};

/**
 * The 404.
 *
 * Next's built-in one is a bare line of text on a white page with no
 * navigation, and it is reachable from real code — notFound() is called when
 * an attempt id does not resolve to one of the teacher's own results, which
 * is the normal response to a stale link, not an exotic failure.
 *
 * Framed exactly like /pending-approval and the auth routes, because it is the
 * same kind of page: a standalone message outside any console. That means the
 * ambient opt-out and a transparent header, not a bare block — without them it
 * inherited the global three-radial wash meant for console pages, which is
 * where the teal and blue zones across the background came from.
 *
 * It offers a way out for each of the three roles rather than one generic
 * "go home", because someone who lands here is often already signed in as one
 * of them and home means a different page for each. A signed-out visitor
 * following a console link is redirected to sign in, which is the correct
 * outcome and not an error.
 */
export default function NotFound() {
  return (
    <div className="flex min-h-full flex-1 flex-col">
      {/* The same opt-out the landing, auth, onboarding and pending-approval
          routes carry — see the body::before rule in globals.css. */}
      <div data-ambient="off" hidden />

      <header>
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between px-5 sm:px-8">
          <Link
            href="/"
            className="flex items-center gap-2 rounded-lg text-sm font-semibold tracking-tight outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            <ShieldCheck className="size-5 text-primary" aria-hidden />
            <span>ProctorAI</span>
          </Link>
          <ThemeToggle />
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-lg flex-1 flex-col items-center justify-center gap-6 px-5 py-12 text-center sm:px-8">
        <span className="flex size-14 items-center justify-center rounded-full bg-muted text-muted-foreground ring-1 ring-foreground/10">
          <Compass className="size-7" strokeWidth={1.75} aria-hidden />
        </span>

        <div className="flex flex-col gap-2.5">
          <span className="mx-auto w-fit rounded-full bg-muted px-2.5 py-1 font-mono text-xs font-medium tracking-[0.14em] text-muted-foreground uppercase">
            Error 404
          </span>
          <h1 className="text-xl font-bold tracking-tight text-balance">
            This page does not exist
          </h1>
          <p className="text-sm leading-relaxed text-muted-foreground text-pretty">
            The link may be out of date, or the record it pointed to may have been removed.
            Nothing has gone wrong with your account.
          </p>
        </div>

        <Button nativeButton={false} render={<Link href="/" />}>
          <ArrowLeft className="size-4" aria-hidden />
          Back to the home page
        </Button>

        <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-sm text-muted-foreground">
          <span>Go to your console:</span>
          <NotFoundLink href="/admin">Admin</NotFoundLink>
          <NotFoundLink href="/teacher">Teacher</NotFoundLink>
          <NotFoundLink href="/student">Student</NotFoundLink>
        </div>
      </main>
    </div>
  );
}

function NotFoundLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="rounded-md font-medium text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      {children}
    </Link>
  );
}
