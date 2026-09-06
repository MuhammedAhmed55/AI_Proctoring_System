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
    <section id="how-it-works" className="bg-muted/30 py-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">How it works</h2>
          <p className="mt-4 text-muted-foreground text-pretty">
            From identity check to final report, ProctorAI handles the entire integrity pipeline.
          </p>
        </div>

        <div className="mt-14 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((step) => (
            <div key={step.number} className="flex flex-col gap-3">
              <span className="text-sm font-semibold text-primary">{step.number}</span>
              <h3 className="font-medium">{step.title}</h3>
              <p className="text-sm text-muted-foreground text-pretty">{step.description}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
