import type { Metadata } from "next";
import Link from "next/link";

import { AuthSplit } from "@/components/auth/auth-split";
import { LoginForm } from "@/components/auth/login-form";

export const metadata: Metadata = {
  title: "Sign In — ProctorAI",
};

export default function LoginPage() {
  return (
    <AuthSplit showcase="right" mode="signIn">
      {/* data-auth-enter staggers these three children on load - see the
          nth-child rule in globals.css. */}
      <div data-auth-enter className="flex flex-col gap-6">
        <header className="flex flex-col gap-2">
          <h1 className="text-[1.75rem] leading-tight font-semibold tracking-[-0.03em]">
            Welcome back
          </h1>
          <p className="text-sm leading-relaxed text-muted-foreground text-pretty">
            Sign in to continue to your ProctorAI workspace.
          </p>
        </header>

        <LoginForm />

        <p className="text-sm text-muted-foreground">
          Don&apos;t have an account?{" "}
          <Link
            href="/register"
            className="font-medium text-foreground underline-offset-4 transition-colors hover:text-primary hover:underline"
          >
            Create one
          </Link>
        </p>
      </div>
    </AuthSplit>
  );
}
