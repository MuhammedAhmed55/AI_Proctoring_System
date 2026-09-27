import Link from "next/link";
import { ArrowRight } from "lucide-react";

import { Container, Dot } from "@/components/marketing/primitives";
import { Reveal } from "@/components/marketing/reveal";
import {
  SessionAnnotations,
  SessionPreview,
} from "@/components/marketing/previews/session-preview";
import { Button } from "@/components/ui/button";

/**
 * The hero.
 *
 * Centred type over a full-width product shot, rather than the text-left /
 * picture-right split it replaces. The split treats the product as decoration
 * beside the pitch; this puts the actual exam session under the headline at the
 * width it deserves, which is the only thing on the page that proves the claim.
 *
 * Everything asserted here is something the system does. The previous version
 * advertised identity matching, audio analysis, "68-point" tracking, a 99.6%
 * accuracy figure and 2M exams proctored — none of which exist in this build.
 */

const TRUST = [
  "Role-based access",
  "Row-level security in Postgres",
  "Every action audited",
];

export function HeroSection() {
  return (
    <section className="relative overflow-hidden">
      {/* One ambient wash, behind the product shot, where the eye lands. Not a
          full-bleed gradient across the section — that is the effect that makes
          a page read as a template. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[38rem]"
        style={{
          background:
            "radial-gradient(60% 55% at 50% 0%, color-mix(in oklch, var(--primary) 12%, transparent), transparent 70%)",
        }}
      />

      <Container className="pt-12 pb-14 sm:pt-16 sm:pb-20">
        <div className="mx-auto flex max-w-3xl flex-col items-center gap-6 text-center">
          <Reveal>
            <span className="inline-flex items-center gap-2 rounded-full border border-border/80 bg-background/60 py-1 pr-3.5 pl-2.5 text-xs text-muted-foreground backdrop-blur">
              <Dot tone="ok" pulse />
              Live proctoring, evidence-backed flags
            </span>
          </Reveal>

          <Reveal delay={80} distance="md">
            <h1 className="text-4xl leading-[1.05] font-semibold tracking-tight text-balance sm:text-5xl lg:text-6xl">
              Online exams your department can actually trust.
            </h1>
          </Reveal>

          <Reveal delay={160}>
            <p className="max-w-xl text-base text-muted-foreground text-pretty sm:text-lg">
              ProctorAI schedules the assessment, locks the session, and watches it with computer
              vision — then hands the teacher a short list of flagged moments instead of an hour of
              footage to scrub through.
            </p>
          </Reveal>

          <Reveal delay={220} className="flex flex-col gap-3 sm:flex-row">
            <Button size="lg" nativeButton={false} render={<Link href="/register" />} className="gap-2 px-5">
              Get started
              <ArrowRight className="size-4" aria-hidden />
            </Button>
            <Button
              size="lg"
              variant="outline"
              nativeButton={false}
              render={<a href="#how-it-works" />}
              className="px-5"
            >
              See how it works
            </Button>
          </Reveal>

          <Reveal
            delay={280}
            className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs text-muted-foreground"
          >
            {TRUST.map((item, i) => (
              <span key={item} className="flex items-center gap-5">
                {i > 0 && <span className="hidden h-3 w-px bg-border sm:block" aria-hidden />}
                {item}
              </span>
            ))}
          </Reveal>
        </div>

        {/* The product shot. `distance="md"` and a longer delay so it arrives
            last, after the sentence that explains it. */}
        <Reveal delay={340} distance="md" className="relative mt-10 sm:mt-12">
          <SessionPreview />
          <SessionAnnotations />
        </Reveal>
      </Container>
    </section>
  );
}
