import type { Metadata } from "next";
import Link from "next/link";

import { AuthSplit } from "@/components/auth/auth-split";
import { RegisterForm } from "@/components/auth/register-form";

export const metadata: Metadata = {
  title: "Create Account — ProctorAI",
};

export default function RegisterPage() {
  return (
    <AuthSplit showcase="left" mode="signUp">
      {/* data-auth-enter staggers these three children on load - see the
          nth-child rule in globals.css. */}
      <div data-auth-enter className="flex flex-col gap-6">
        <header className="flex flex-col gap-2">
          <h1 className="text-[1.75rem] leading-tight font-semibold tracking-[-0.03em]">
            Create your account
          </h1>
          <p className="text-sm leading-relaxed text-muted-foreground text-pretty">
            Register to get started. You&apos;ll choose your role in the next step.
          </p>
        </header>

        <RegisterForm />

        <p className="text-sm text-muted-foreground">
          Already have an account?{" "}
          <Link
            href="/login"
            className="font-medium text-foreground underline-offset-4 transition-colors hover:text-primary hover:underline"
          >
            Sign in
          </Link>
        </p>
      </div>
    </AuthSplit>
  );
}
