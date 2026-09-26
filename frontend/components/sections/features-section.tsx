import {
  AudioLines,
  Ban,
  Fingerprint,
  MonitorSmartphone,
  ScanFace,
  Users,
} from "lucide-react";

const FEATURES = [
  {
    icon: ScanFace,
    title: "Face & identity verification",
    description:
      "Matches the candidate's live face against their ID before the exam starts and continuously throughout the session.",
  },
  {
    icon: Users,
    title: "Multiple-person detection",
    description:
      "Flags the moment a second person enters the frame, so nothing slips past your review team.",
  },
  {
    icon: MonitorSmartphone,
    title: "Tab & window tracking",
    description:
      "Detects tab switches, split screens, and unauthorized apps in real time, not after the exam is over.",
  },
  {
    icon: AudioLines,
    title: "Audio anomaly detection",
    description:
      "Listens for background voices, whispering, and unusual noise patterns during the exam.",
  },
  {
    icon: Ban,
    title: "Browser lockdown",
    description:
      "Disables copy-paste, right-click, and new tabs so candidates stay inside the exam environment.",
  },
  {
    icon: Fingerprint,
    title: "Automated flag reports",
    description:
      "Every violation is timestamped and scored, giving reviewers a clear, evidence-backed summary in minutes.",
  },
];

export function FeaturesSection() {
  return (
    <section id="features" className="relative overflow-hidden py-24 sm:py-32">
      {/* Ambient background accents */}
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
        <div className="absolute left-1/2 top-0 h-[500px] w-[900px] -translate-x-1/2 rounded-full bg-primary/5 blur-3xl" />
        <div
          className="absolute inset-0 opacity-[0.03]"
          style={{
            backgroundImage:
              "linear-gradient(to right, currentColor 1px, transparent 1px), linear-gradient(to bottom, currentColor 1px, transparent 1px)",
            backgroundSize: "48px 48px",
          }}
        />
      </div>

      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <span className="inline-flex items-center rounded-full border border-primary/20 bg-primary/5 px-3 py-1 text-xs font-medium tracking-wide text-primary">
            FEATURES
          </span>
          <h2 className="mt-5 text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
            Everything you need to run a fair exam
          </h2>
          <p className="mt-4 text-balance text-muted-foreground">
            ProctorAI combines computer vision, audio analysis, and behavioral
            signals into one proctoring layer that runs quietly in the
            background.
          </p>
        </div>

        <div className="mt-16 grid gap-px overflow-hidden rounded-2xl border border-border/60 bg-border/60 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((feature, i) => (
            <div
              key={feature.title}
              className="group relative bg-background p-8 transition-colors duration-300 hover:bg-muted/40"
            >
              {/* Corner glow on hover */}
              <div
                aria-hidden
                className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100"
                style={{
                  background:
                    "radial-gradient(180px circle at 0% 0%, hsl(var(--primary)/0.06), transparent 70%)",
                }}
              />

              <div className="relative flex items-start justify-between">
                <div className="flex size-11 items-center justify-center rounded-xl border border-primary/15 bg-primary/5 transition-colors duration-300 group-hover:border-primary/30 group-hover:bg-primary/10">
                  <feature.icon
                    className="size-5 text-primary"
                    strokeWidth={1.75}
                  />
                </div>
                <span className="font-mono text-xs text-muted-foreground/40">
                  {String(i + 1).padStart(2, "0")}
                </span>
              </div>

              <h3 className="relative mt-5 font-medium text-foreground">
                {feature.title}
              </h3>
              <p className="relative mt-2 text-sm leading-relaxed text-muted-foreground text-pretty">
                {feature.description}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}