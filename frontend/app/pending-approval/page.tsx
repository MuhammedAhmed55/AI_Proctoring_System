import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Clock3, ShieldAlert, ShieldCheck, ShieldX } from "lucide-react";

import { LogoutButton } from "@/components/auth/logout-button";
import { ThemeToggle } from "@/components/theme-toggle";
import { getAuthState } from "@/lib/services/session.service";

export const metadata: Metadata = {
  title: "Account Status — ProctorAI",
};

const COPY = {
  PENDING_APPROVAL: {
    icon: Clock3,
    tone: "text-primary bg-primary/10 ring-primary/20",
    label: "Pending review",
    title: "Your application has been submitted",
    description:
      "Your account is currently waiting for administrator approval. You'll be able to access the platform as soon as it's approved.",
  },
  REJECTED: {
    icon: ShieldX,
    tone: "text-destructive bg-destructive/10 ring-destructive/20",
    label: "Not approved",
    title: "Your application was not approved",
    description:
      "An administrator reviewed your application and it was not approved. Contact your institution's administrator if you believe this is a mistake.",
  },
  INACTIVE: {
    icon: ShieldAlert,
    tone: "text-amber-600 dark:text-amber-400 bg-amber-500/10 ring-amber-500/20",
    label: "Inactive",
    title: "Your account is inactive",
    description:
      "This account has been deactivated. Contact your institution's administrator for more information.",
  },
} as const;

export default async function PendingApprovalPage() {
  const state = await getAuthState();

  if (!state.isAuthenticated) {
    redirect("/login");
  }
  if (!state.profile || state.profile.status === "ONBOARDING_REQUIRED") {
    redirect("/onboarding");
  }
  if (state.profile.status === "APPROVED") {
    redirect("/");
  }

  const profile = state.profile;
  const copy = COPY[profile.status as keyof typeof COPY];
  const Icon = copy.icon;

  return (
    <div className="flex min-h-full flex-1 flex-col">
      {/*
        The same opt-out the landing, auth and onboarding routes carry - see
        the body::before rule in globals.css. Without it this page picked up
        the global three-radial ambient wash, tinted with --gradient-from /
        --gradient-to, which is where the teal and blue zones came from.
      */}
      <div data-ambient="off" hidden />

      {/*
        Transparent, matching the other signed-out routes: no fill and no rule,
        so the controls read as floating over the page rather than as a navbar
        with the page starting beneath it.
      */}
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

      <main className="mx-auto flex w-full max-w-lg flex-1 items-center px-5 py-12 sm:px-8">
        <div className="flex w-full flex-col items-center gap-6 rounded-xl bg-card p-8 text-center ring-1 ring-foreground/10 sm:p-10">
          <span
            className={`flex size-14 items-center justify-center rounded-full ring-1 ${copy.tone}`}
          >
            <Icon className="size-7" strokeWidth={1.75} />
          </span>

          <div className="flex flex-col gap-2.5">
            <span className="mx-auto w-fit rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground">
              {copy.label}
            </span>
            <h1 className="text-xl font-bold tracking-tight text-balance">{copy.title}</h1>
            <p className="text-sm text-muted-foreground text-pretty">{copy.description}</p>
          </div>

          <dl className="flex w-full flex-col gap-2 rounded-lg bg-muted/50 p-4 text-sm">
            <div className="flex items-center justify-between gap-4">
              <dt className="text-muted-foreground">Email</dt>
              <dd className="truncate font-medium">{profile.email}</dd>
            </div>
            {profile.requested_role && (
              <div className="flex items-center justify-between gap-4">
                <dt className="text-muted-foreground">Requested role</dt>
                <dd className="font-medium capitalize">{profile.requested_role.toLowerCase()}</dd>
              </div>
            )}
          </dl>

          <LogoutButton variant="outline" className="h-10 w-full text-sm" />
        </div>
      </main>
    </div>
  );
}
