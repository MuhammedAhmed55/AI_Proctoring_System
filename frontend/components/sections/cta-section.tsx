import { ArrowRight, ShieldCheck } from "lucide-react";

import { Button } from "@/components/ui/button";

export function CtaSection() {
  return (
    <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:px-8">
      <div className="relative overflow-hidden rounded-3xl bg-[linear-gradient(135deg,var(--cta-start),var(--cta-end))] px-8 py-20 text-center text-primary-foreground shadow-2xl shadow-primary/20 sm:px-16">
        {/* Radial glow, top right */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,color-mix(in_oklch,white_18%,transparent),transparent_55%)]"
        />
        {/* Secondary glow, bottom left, for depth */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_bottom_left,color-mix(in_oklch,white_10%,transparent),transparent_50%)]"
        />
        {/* Faint grid texture */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-[0.06]"
          style={{
            backgroundImage:
              "linear-gradient(to right, white 1px, transparent 1px), linear-gradient(to bottom, white 1px, transparent 1px)",
            backgroundSize: "40px 40px",
            maskImage:
              "radial-gradient(ellipse at center, black 40%, transparent 80%)",
          }}
        />
        {/* Top border highlight for a glassy edge */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-primary-foreground/40 to-transparent"
        />

        <div className="relative inline-flex items-center gap-1.5 rounded-full border border-primary-foreground/20 bg-primary-foreground/10 px-3 py-1 text-xs font-medium tracking-wide backdrop-blur-sm">
          <ShieldCheck className="size-3.5" strokeWidth={2} />
          Trusted by exam teams worldwide
        </div>

        <h2 className="relative mt-6 text-3xl font-semibold tracking-tight text-balance sm:text-5xl">
          Ready to run exams you can actually trust?
        </h2>
        <p className="relative mx-auto mt-4 max-w-xl text-primary-foreground/80 text-pretty">
          Talk to our team and see ProctorAI catch a live violation in under
          ten minutes.
        </p>

        <div className="relative mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Button
            size="lg"
            variant="secondary"
            className="group gap-2 shadow-lg shadow-black/10 transition-transform duration-200 hover:-translate-y-0.5"
          >
            Book a demo
            <ArrowRight className="size-4 transition-transform duration-200 group-hover:translate-x-0.5" />
          </Button>
          <Button
            size="lg"
            variant="outline"
            className="border-primary-foreground/30 bg-transparent text-primary-foreground transition-colors duration-200 hover:bg-primary-foreground/10 hover:text-primary-foreground"
          >
            Talk to sales
          </Button>
        </div>

        <p className="relative mt-8 text-xs text-primary-foreground/60">
          No credit card required · Setup in under a day
        </p>
      </div>
    </section>
  );
}