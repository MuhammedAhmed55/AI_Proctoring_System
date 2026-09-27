import Link from "next/link";
import { ArrowRight } from "lucide-react";

import { Container, Section } from "@/components/marketing/primitives";
import { Reveal } from "@/components/marketing/reveal";
import { Button } from "@/components/ui/button";

/**
 * The close.
 *
 * One panel, one sentence, one primary action — and a line of honest
 * expectation-setting underneath it, because registering here does not grant
 * access. A visitor who signs up expecting an instant dashboard and lands in
 * "pending approval" has been misled by the button they just pressed.
 */
export function CtaSection() {
  return (
    <Section className="pb-16 sm:pb-24">
      <Container>
        <Reveal distance="md">
          <div className="relative overflow-hidden rounded-2xl border border-border/70 bg-card px-6 py-12 text-center shadow-raised sm:px-12 sm:py-16">
            {/* A single wash, anchored low and centred, so the panel has a
                light source instead of a printed-on gradient. */}
            <div
              aria-hidden
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  "radial-gradient(70% 90% at 50% 115%, color-mix(in oklch, var(--primary) 14%, transparent), transparent 70%)",
              }}
            />

            <div className="relative mx-auto flex max-w-xl flex-col items-center gap-5">
              <h2 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
                Run the next exam with a record you can defend
              </h2>
              <p className="text-muted-foreground text-pretty">
                Set up your department, schedule a paper, and see exactly what the session produces
                — the flags, the evidence, and the decision that stays with the teacher.
              </p>

              <div className="mt-1 flex flex-col gap-3 sm:flex-row">
                <Button
                  size="lg"
                  nativeButton={false}
                  render={<Link href="/register" />}
                  className="gap-2 px-5"
                >
                  Create an account
                  <ArrowRight className="size-4" aria-hidden />
                </Button>
                <Button
                  size="lg"
                  variant="outline"
                  nativeButton={false}
                  render={<Link href="/login" />}
                  className="px-5"
                >
                  Sign in
                </Button>
              </div>

              <p className="text-xs text-muted-foreground">
                New accounts start in pending approval — an administrator assigns your role before
                your console opens.
              </p>
            </div>
          </div>
        </Reveal>
      </Container>
    </Section>
  );
}
