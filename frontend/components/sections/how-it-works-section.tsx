import { ArrowRight } from "lucide-react";

import { cn } from "@/lib/utils";

const STEPS = [
  {
    number: "01",
    title: "Candidate verifies identity",
    description:
      "A quick webcam scan and ID check confirms who's taking the exam before it begins.",
  },
  {
    number: "02",
    title: "AI monitors the live session",
    description:
      "Face, audio, and screen activity are analyzed continuously — no human has to watch every feed.",
  },
  {
    number: "03",
    title: "Violations are flagged instantly",
    description:
      "Suspicious behavior is timestamped and scored the moment it happens, not after review.",
  },
  {
    number: "04",
    title: "You get a clean integrity report",
    description:
      "Every exam ends with a shareable report your team can act on in minutes, not hours.",
  },
];

export function HowItWorksSection() {
  return (
    <section id="how-it-works" className="relative overflow-hidden py-24 sm:py-32">
      {/* Ambient background accent, consistent with other sections */}
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
        <div className="absolute left-1/2 top-0 h-[500px] w-[900px] -translate-x-1/2 rounded-full bg-primary/5 blur-3xl" />
      </div>

      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <span className="inline-flex items-center rounded-full border border-primary/20 bg-primary/5 px-3 py-1 text-xs font-medium tracking-wide text-primary">
            HOW IT WORKS
          </span>
          <h2 className="mt-5 text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
            From identity check to final report
          </h2>
          <p className="mt-4 text-balance text-muted-foreground">
            ProctorAI handles the entire integrity pipeline, end to end, with
            no manual review required.
          </p>
        </div>

        <div className="relative mt-20">
          {/* Connecting line through the step numbers, desktop only */}
          <div
            aria-hidden
            className="absolute inset-x-0 top-6 hidden h-px bg-gradient-to-r from-transparent via-border to-transparent lg:block"
          />

          <div className="grid gap-y-12 lg:grid-cols-4 lg:gap-x-8">
            {STEPS.map((step, i) => (
              <div key={step.number} className="group relative flex flex-col gap-3">
                <div className="relative flex items-center gap-4 lg:flex-col lg:items-start lg:gap-5">
                  <span
                    className={cn(
                      "relative z-10 flex size-12 shrink-0 items-center justify-center rounded-full",
                      "border border-primary/20 bg-background font-mono text-sm font-medium text-primary",
                      "shadow-sm shadow-primary/5 transition-colors duration-300",
                      "group-hover:border-primary/40 group-hover:bg-primary/5"
                    )}
                  >
                    {step.number}
                  </span>

                  {/* Arrow connector between steps, desktop only */}
                  {i < STEPS.length - 1 && (
                    <ArrowRight
                      aria-hidden
                      className="absolute left-full top-1/2 hidden size-4 -translate-y-1/2 translate-x-2 text-muted-foreground/40 lg:block"
                    />
                  )}
                </div>

                <h3 className="font-medium text-foreground">{step.title}</h3>
                <p className="text-sm leading-relaxed text-muted-foreground text-pretty">
                  {step.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}