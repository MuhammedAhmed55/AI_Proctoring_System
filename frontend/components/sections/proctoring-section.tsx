import {
  BookOpen,
  Camera,
  CameraOff,
  Eye,
  Focus,
  ImageDown,
  Maximize2,
  ScanFace,
  Smartphone,
  SquareArrowOutUpRight,
  Users,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { Container, Section, SectionIntro } from "@/components/marketing/primitives";
import { Reveal } from "@/components/marketing/reveal";
import { cn } from "@/lib/utils";

/**
 * How the proctoring actually works.
 *
 * The centre of the page, and the section that has to be specific or it is
 * worth nothing. The four stages are the real pipeline — capture, analyse,
 * confirm, keep evidence — and the confirmation stage is the honest part most
 * proctoring marketing leaves out: a single frame is never a violation here,
 * which is exactly why the flags are short enough for a human to read.
 *
 * The signals listed are the complete set this build detects. There is no
 * audio analysis and no identity matching, so neither is claimed.
 */

const STAGES: { icon: LucideIcon; title: string; body: string }[] = [
  {
    icon: Camera,
    title: "Capture",
    body: "Frames stream from the student's webcam over a single connection for the length of the attempt.",
  },
  {
    icon: ScanFace,
    title: "Analyse",
    body: "Face landmarks and head pose run alongside object detection, on every frame the budget allows.",
  },
  {
    icon: Focus,
    title: "Confirm",
    body: "A signal has to persist across separate frames before it counts. One blurred frame is not a violation.",
  },
  {
    icon: ImageDown,
    title: "Evidence",
    body: "A confirmed violation keeps one frame and a timestamp — enough to judge it, far less than a recording.",
  },
];

const CAMERA_SIGNALS: { icon: LucideIcon; label: string }[] = [
  { icon: Smartphone, label: "Phone in frame" },
  { icon: BookOpen, label: "Book or notes in frame" },
  { icon: Users, label: "More than one person" },
  { icon: ScanFace, label: "Face not visible" },
  { icon: Eye, label: "Looking away from the screen" },
  { icon: CameraOff, label: "Camera stopped" },
];

const BROWSER_SIGNALS: { icon: LucideIcon; label: string }[] = [
  { icon: SquareArrowOutUpRight, label: "Tab or window switch" },
  { icon: Maximize2, label: "Fullscreen exited" },
];

function SignalList({
  title,
  note,
  signals,
}: {
  title: string;
  note: string;
  signals: { icon: LucideIcon; label: string }[];
}) {
  return (
    <div className="min-w-0">
      <h3 className="text-sm font-medium">{title}</h3>
      <p className="mt-1 text-xs text-muted-foreground">{note}</p>
      <ul className="mt-4 divide-y divide-border/60 border-y border-border/60">
        {signals.map((signal) => (
          <li
            key={signal.label}
            className="group flex items-center gap-3 py-2.5 transition-colors duration-(--duration-fast) hover:bg-muted/40"
          >
            <signal.icon
              className="size-4 shrink-0 text-muted-foreground transition-colors duration-(--duration-fast) group-hover:text-primary"
              strokeWidth={1.75}
              aria-hidden
            />
            <span className="min-w-0 flex-1 truncate text-sm">{signal.label}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function ProctoringSection() {
  return (
    <Section id="proctoring" className="border-y border-border/50 bg-muted/20">
      <Container>
        <SectionIntro
          eyebrow="Proctoring"
          title="It watches for specific things, and says which one it saw"
          lead="Not a confidence score and not a recording to review later. Each flag names the behaviour, when it happened, and keeps the frame it happened in."
        />

        {/* The pipeline. A connected row on desktop, a plain stack on mobile —
            a four-across strip squeezed onto a phone is unreadable. */}
        <div className="relative mt-12 grid gap-8 sm:grid-cols-2 lg:grid-cols-4 lg:gap-6">
          <div
            aria-hidden
            className="absolute inset-x-0 top-5 hidden h-px bg-gradient-to-r from-transparent via-border to-transparent lg:block"
          />
          {STAGES.map((stage, i) => (
            <Reveal key={stage.title} delay={i * 90} className="relative">
              <span className="relative flex size-10 items-center justify-center rounded-xl border border-border bg-background text-primary shadow-raised">
                <stage.icon className="size-4.5" strokeWidth={1.75} aria-hidden />
              </span>
              <p className="mt-4 flex items-baseline gap-2 text-sm font-medium">
                <span className="font-mono text-[11px] text-muted-foreground">
                  {String(i + 1).padStart(2, "0")}
                </span>
                {stage.title}
              </p>
              <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground text-pretty">
                {stage.body}
              </p>
            </Reveal>
          ))}
        </div>

        <Reveal
          delay={80}
          className={cn(
            "mt-12 grid gap-10 rounded-2xl border border-border/70 bg-card p-6 shadow-raised sm:p-8",
            "lg:grid-cols-2 lg:gap-14",
          )}
        >
          <SignalList
            title="From the camera"
            note="Computer vision, running on the exam server."
            signals={CAMERA_SIGNALS}
          />
          <SignalList
            title="From the browser"
            note="Reported by the exam session itself."
            signals={BROWSER_SIGNALS}
          />
        </Reveal>

        <Reveal delay={140}>
          <p className="mx-auto mt-6 max-w-2xl text-center text-sm text-muted-foreground text-pretty">
            The student sees the same checks live while they sit the exam. Nothing is analysed that
            they are not told about, and the session ends the moment they submit.
          </p>
        </Reveal>
      </Container>
    </Section>
  );
}
