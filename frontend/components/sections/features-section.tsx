import {
  AudioLines,
  Ban,
  Fingerprint,
  MonitorSmartphone,
  ScanFace,
  Users,
} from "lucide-react";

import { Card } from "@/components/ui/card";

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
    <section id="features" className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-2xl text-center">
        <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
          Everything you need to run a fair exam
        </h2>
        <p className="mt-4 text-muted-foreground text-pretty">
          ProctorAI combines computer vision, audio analysis, and behavioral signals into one
          proctoring layer that runs quietly in the background.
        </p>
      </div>

      <div className="mt-14 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {FEATURES.map((feature) => (
          <Card key={feature.title} className="gap-3 p-6">
            <div className="flex size-10 items-center justify-center rounded-lg bg-primary/10">
              <feature.icon className="size-5 text-primary" strokeWidth={1.75} />
            </div>
            <h3 className="font-medium">{feature.title}</h3>
            <p className="text-sm text-muted-foreground text-pretty">{feature.description}</p>
          </Card>
        ))}
      </div>
    </section>
  );
}
