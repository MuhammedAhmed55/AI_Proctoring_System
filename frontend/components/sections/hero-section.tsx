import { ArrowRight, Eye, ScanFace, ShieldAlert } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export function HeroSection() {
  return (
    <section className="relative overflow-hidden bg-background">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 -top-40 -z-10 h-[620px] bg-[radial-gradient(closest-side,color-mix(in_oklch,var(--color-primary)_16%,transparent),transparent)] dark:bg-[radial-gradient(closest-side,color-mix(in_oklch,var(--color-primary)_34%,transparent),transparent)]"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 -top-40 -z-10 hidden h-[620px] [mask-image:radial-gradient(closest-side,black,transparent)] bg-[repeating-linear-gradient(90deg,color-mix(in_oklch,var(--color-primary)_10%,transparent)_0px,transparent_2px,transparent_64px)] dark:block"
      />

      <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-20 sm:px-6 lg:grid-cols-2 lg:py-28 lg:px-8">
        <div className="flex flex-col items-start gap-6">
          <Badge variant="secondary" className="rounded-full border border-border px-3 py-1">
            Trusted by 500+ institutions worldwide
          </Badge>

          <h1 className="text-4xl font-bold tracking-tight text-balance sm:text-5xl lg:text-6xl">
            Exam integrity, monitored by AI. Not guesswork.
          </h1>

          <p className="max-w-xl text-lg text-muted-foreground text-pretty">
            ProctorAI watches every face, tab, and sound during an online exam so your team
            doesn&apos;t have to. Real-time flags, automatic reports, and zero setup for candidates.
          </p>

          <div className="flex flex-col gap-3 sm:flex-row">
            <Button size="lg" className="gap-2">
              Book a demo <ArrowRight className="size-4" />
            </Button>
            <Button size="lg" variant="secondary">
              Explore features
            </Button>
          </div>

          <div className="flex items-center gap-6 pt-2 text-sm text-muted-foreground">
            <div>
              <span className="font-semibold text-foreground">99.6%</span> flag accuracy
            </div>
            <div>
              <span className="font-semibold text-foreground">2M+</span> exams proctored
            </div>
          </div>
        </div>

        <div className="relative">
          <Card className="gap-4 border-border/60 p-4 shadow-xl sm:p-6">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-medium">
                <span className="relative flex size-2">
                  <span className="absolute inline-flex size-full animate-ping rounded-full bg-red-500/70" />
                  <span className="relative inline-flex size-2 rounded-full bg-red-500" />
                </span>
                Live session — Candidate #4821
              </div>
              <Badge variant="outline" className="gap-1 text-xs">
                <Eye className="size-3" /> Monitoring
              </Badge>
            </div>

            <div className="flex aspect-video items-center justify-center rounded-lg bg-muted">
              <ScanFace className="size-16 text-muted-foreground/40" strokeWidth={1} />
            </div>

            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between rounded-md bg-muted/60 px-3 py-2 text-sm">
                <span className="flex items-center gap-2">
                  <span className="size-1.5 rounded-full bg-emerald-500" /> Face match verified
                </span>
                <span className="text-muted-foreground">0:02:14</span>
              </div>
              <div className="flex items-center justify-between rounded-md bg-muted/60 px-3 py-2 text-sm">
                <span className="flex items-center gap-2">
                  <span className="size-1.5 rounded-full bg-emerald-500" /> Single face in frame
                </span>
                <span className="text-muted-foreground">0:02:14</span>
              </div>
              <div className="flex items-center justify-between rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm">
                <span className="flex items-center gap-2 text-amber-600 dark:text-amber-400">
                  <ShieldAlert className="size-3.5" /> Tab switch detected
                </span>
                <span className="text-muted-foreground">0:01:58</span>
              </div>
            </div>
          </Card>
        </div>
      </div>
    </section>
  );
}
