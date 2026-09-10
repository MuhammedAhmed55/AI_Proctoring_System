import { NextResponse, type NextRequest } from "next/server";

import { updateSession } from "@/lib/supabase/middleware";
import { resolveDestination } from "@/lib/services/session.service";
import type { AuthState } from "@/lib/types/auth";

// Public auth pages: bounce an already-signed-in user onward instead of
// showing them the login/register form again.
const AUTH_PATHS = ["/login", "/register"];
const ONBOARDING_PATH = "/onboarding";
const PENDING_PATH = "/pending-approval";

// Role-gated app areas. /exam is included per the spec even though no exam
// pages exist yet in this phase — the protection rule is in place ahead of
// that module.
const ROLE_PREFIXES: Record<string, "ADMIN" | "TEACHER" | "STUDENT"> = {
  "/admin": "ADMIN",
  "/teacher": "TEACHER",
  "/student": "STUDENT",
  "/exam": "STUDENT",
};

// ONBOARDING_PATH belongs here: without it `isGated` is false for /onboarding
// and this function returns before reaching the rule below that handles it, so
// a signed-out visitor saw the onboarding form and an already-approved user was
// never bounced back to their dashboard.
const GATED_PREFIXES = [
  "/auth",
  ONBOARDING_PATH,
  PENDING_PATH,
  ...Object.keys(ROLE_PREFIXES),
];

function matchesPrefix(pathname: string, prefix: string) {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

/** Redirects while preserving any session cookies refreshed this request. */
function redirectTo(request: NextRequest, sessionResponse: NextResponse, path: string) {
  const redirect = NextResponse.redirect(new URL(path, request.url));
  sessionResponse.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
  return redirect;
}

let warnedMissingEnv = false;

export async function proxy(request: NextRequest) {
  // Local-dev safety net: without Supabase configured yet, don't take the
  // public marketing site down with an unhandled crash — just skip auth
  // gating entirely. Production deployments must have these set; nothing
  // here weakens RLS or any other real enforcement.
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    if (!warnedMissingEnv) {
      warnedMissingEnv = true;
      console.warn(
        "[proxy] NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY are not set — " +
          "auth route protection is disabled until they're configured. See .env.local.example.",
      );
    }
    return NextResponse.next();
  }

  const { pathname } = request.nextUrl;
  const { response, user, supabase } = await updateSession(request);

  // Only the specific app areas below need a profile lookup + redirect
  // decision. Every other route (the public marketing site) just gets its
  // session cookie refreshed and passes through untouched.
  const isGated = GATED_PREFIXES.some((prefix) => matchesPrefix(pathname, prefix));
  if (!isGated) {
    return response;
  }

  let state: AuthState;
  if (!user) {
    state = { isAuthenticated: false, userId: null, email: null, profile: null };
  } else {
    const { data: profile } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", user.id)
      .single();
    state = {
      isAuthenticated: true,
      userId: user.id,
      email: user.email ?? null,
      profile: profile ?? null,
    };
  }

  if (AUTH_PATHS.includes(pathname)) {
    if (state.isAuthenticated) {
      return redirectTo(request, response, resolveDestination(state));
    }
    return response;
  }

  if (!state.isAuthenticated) {
    return redirectTo(request, response, "/login");
  }

  const destination = resolveDestination(state);

  if (pathname === ONBOARDING_PATH) {
    return pathname === destination ? response : redirectTo(request, response, destination);
  }

  if (pathname === PENDING_PATH) {
    return destination === PENDING_PATH ? response : redirectTo(request, response, destination);
  }

  const matchedPrefix = Object.keys(ROLE_PREFIXES).find((prefix) => matchesPrefix(pathname, prefix));
  if (matchedPrefix) {
    const requiredRole = ROLE_PREFIXES[matchedPrefix];
    const approved = state.profile?.status === "APPROVED" && state.profile.role === requiredRole;
    if (!approved) {
      return redirectTo(request, response, destination);
    }
  }

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
