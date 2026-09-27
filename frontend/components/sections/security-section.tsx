import { Database, FileClock, Lock, UserCheck } from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { Container, Section, SectionIntro } from "@/components/marketing/primitives";
import { Reveal } from "@/components/marketing/reveal";

/**
 * Security, stated as mechanisms rather than adjectives.
 *
 * This replaces a testimonials section whose quotes, names and institutions
 * were all invented. Fabricated praise is worse than no praise: it is the
 * detail a careful reader checks first. What is here instead is how access is
 * actually enforced, which is the thing a department evaluating an exam system
 * genuinely needs to know.
 *
 * Nothing here is a certification claim. The project holds none, so none is
 * displayed.
 */

const CONTROLS: { icon: LucideIcon; title: string; body: string }[] = [
  {
    icon: Database,
    title: "The database decides, not the interface",
    body: "Every table is governed by row-level security, so a request for another student's results returns nothing even if the interface asked for it.",
  },
  {
    icon: UserCheck,
    title: "Access is granted, never assumed",
    body: "Registering creates a pending account. An administrator approves it and sets the role before any console opens.",
  },
  {
    icon: FileClock,
    title: "Administrative changes are recorded",
    body: "Approvals, role changes and structural edits are written to an audit log that administrators can read back.",
  },
  {
    icon: Lock,
    title: "Monitoring stops when the exam does",
    body: "The camera connection belongs to the attempt. It opens when the session starts and closes on submission — there is no background monitoring.",
  },
];

/** Three enforcement layers, drawn as what they are: nested, not parallel. */
function LayerDiagram() {
  return (
    <div className="rounded-2xl border border-border/70 bg-card p-5 shadow-raised sm:p-6">
      <p className="font-mono text-[10px] tracking-[0.16em] text-muted-foreground uppercase">
        Every request passes through
      </p>

      <div className="mt-5 rounded-xl border border-border bg-background p-3">
        <p className="text-xs font-medium">Route protection</p>
        <p className="mt-0.5 text-[11px] text-muted-foreground">
          Redirects anyone without a session or the right role.
        </p>

        <div className="mt-3 rounded-lg border border-border bg-muted/40 p-3">
          <p className="text-xs font-medium">Page-level role gate</p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            Re-checked when the page renders, so a routing mistake cannot expose a console.
          </p>

          <div className="mt-3 rounded-lg border border-primary/40 bg-primary/5 p-3">
            <p className="text-xs font-medium text-primary">Row-level security</p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              The final authority. Enforced in Postgres, and it does not care which client asked.
            </p>
          </div>
        </div>
      </div>

      <p className="mt-4 text-[11px] leading-relaxed text-muted-foreground text-pretty">
        The outer two layers are convenience — they send people somewhere sensible. The inner one is
        the guarantee.
      </p>
    </div>
  );
}

export function SecuritySection() {
  return (
    <Section id="security">
      <Container>
        <SectionIntro
          eyebrow="Security"
          title="Secure because of how it is built, not because of a badge"
          lead="Exam data is the kind that gets contested months later. These are the controls it is held under."
        />

        <div className="mt-12 grid items-start gap-10 lg:grid-cols-[1fr_24rem] lg:gap-16">
          <ul className="divide-y divide-border/60 border-y border-border/60">
            {CONTROLS.map((control, i) => (
              <Reveal key={control.title} as="li" delay={i * 70} className="flex gap-4 py-5">
                <control.icon
                  className="mt-0.5 size-5 shrink-0 text-primary"
                  strokeWidth={1.6}
                  aria-hidden
                />
                <div className="min-w-0">
                  <h3 className="font-medium">{control.title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-muted-foreground text-pretty">
                    {control.body}
                  </p>
                </div>
              </Reveal>
            ))}
          </ul>

          <Reveal delay={120} distance="md">
            <LayerDiagram />
          </Reveal>
        </div>
      </Container>
    </Section>
  );
}
