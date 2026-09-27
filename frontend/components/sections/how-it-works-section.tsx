import { Container, Eyebrow, Section } from "@/components/marketing/primitives";
import { Reveal } from "@/components/marketing/reveal";

/**
 * The term, end to end.
 *
 * A sticky heading beside a single continuous rail, rather than four numbered
 * cards in a row. The rail is the point: these steps are sequential and owned
 * by different people, and a row of equal boxes hides both facts.
 *
 * The steps describe what this application does. The version this replaces
 * opened with an ID check and closed with an automatic integrity score, and the
 * system performs neither.
 */

const STEPS = [
  {
    actor: "Administrator",
    title: "Model the institution once",
    body: "Departments, programmes, sessions, semesters and sections are created, curriculum is set per semester, and each subject in a section gets exactly one teacher.",
  },
  {
    actor: "Administrator",
    title: "Approve who gets in",
    body: "Registration does not grant access. An account waits in pending approval until an administrator approves it and assigns a role.",
  },
  {
    actor: "Teacher",
    title: "Schedule the assessment",
    body: "Pick the subject and section, set the date, start time and duration, write the questions and their marks, then publish it to that section.",
  },
  {
    actor: "Student",
    title: "Start the session",
    body: "The attempt opens in fullscreen, the camera connects, and head pose calibrates to how that student actually sits before anything is judged.",
  },
  {
    actor: "System",
    title: "Watch while it runs",
    body: "Face, gaze, people and objects are analysed continuously, alongside tab switches and fullscreen exits. Confirmed violations are timestamped and keep a frame.",
  },
  {
    actor: "Teacher",
    title: "Review, decide, release",
    body: "The flagged moments are read with their evidence, the attempt is accepted or rejected, and the result reaches the student with the decision attached.",
  },
];

export function HowItWorksSection() {
  return (
    <Section id="how-it-works">
      <Container>
        <div className="grid gap-10 lg:grid-cols-[22rem_1fr] lg:gap-16">
          {/* Sticky on desktop so the question stays on screen while the
              answer scrolls past it. Plain block on mobile, where sticky
              headings just eat the viewport. */}
          <div className="lg:sticky lg:top-28 lg:self-start">
            <Reveal>
              <Eyebrow>How it works</Eyebrow>
            </Reveal>
            <Reveal delay={60}>
              <h2 className="mt-4 text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
                From an empty department to a released result
              </h2>
            </Reveal>
            <Reveal delay={120}>
              <p className="mt-4 text-muted-foreground text-pretty">
                Six steps, three roles, one record of what happened. Each step below is a screen
                that exists rather than a stage in a pitch.
              </p>
            </Reveal>
          </div>

          <ol className="relative">
            {/* One continuous rail behind every marker, stopping at the last
                one instead of running off the end of the list. */}
            <span
              aria-hidden
              className="absolute top-2 bottom-8 left-[15px] w-px bg-gradient-to-b from-border via-border to-transparent"
            />
            {STEPS.map((step, i) => (
              <Reveal key={step.title} as="li" delay={i * 70} className="relative flex gap-5 pb-8 last:pb-0">
                <span className="relative z-10 flex size-8 shrink-0 items-center justify-center rounded-full border border-border bg-background font-mono text-[11px] text-muted-foreground">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <div className="min-w-0 flex-1 pt-1">
                  <p className="font-mono text-[10px] tracking-[0.16em] text-primary uppercase">
                    {step.actor}
                  </p>
                  <h3 className="mt-2 font-medium">{step.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground text-pretty">
                    {step.body}
                  </p>
                </div>
              </Reveal>
            ))}
          </ol>
        </div>
      </Container>
    </Section>
  );
}
