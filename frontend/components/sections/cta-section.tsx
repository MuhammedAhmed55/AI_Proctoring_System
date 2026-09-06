import { ArrowRight } from "lucide-react";

import { Button } from "@/components/ui/button";

export function CtaSection() {
  return (
    <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:px-8">
      <div className="relative overflow-hidden rounded-3xl bg-[linear-gradient(135deg,var(--cta-start),var(--cta-end))] px-8 py-16 text-center text-primary-foreground shadow-2xl shadow-primary/15 sm:px-16">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,color-mix(in_oklch,white_18%,transparent),transparent_55%)]"
        />
        <h2 className="relative text-3xl font-bold tracking-tight text-balance sm:text-4xl">
          Ready to run exams you can actually trust?
        </h2>
        <p className="relative mx-auto mt-4 max-w-xl text-primary-foreground/80 text-pretty">
          Talk to our team and see ProctorAI catch a live violation in under ten minutes.
        </p>
        <div className="relative mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Button size="lg" variant="secondary" className="gap-2">
            Book a demo <ArrowRight className="size-4" />
          </Button>
          <Button
            size="lg"
            variant="outline"
            className="border-primary-foreground/30 bg-transparent text-primary-foreground hover:bg-primary-foreground/10 hover:text-primary-foreground"
          >
            Talk to sales
          </Button>
        </div>
      </div>
    </section>
  );
}
