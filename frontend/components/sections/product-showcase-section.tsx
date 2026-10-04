import type { ReactNode } from "react";
import { Check } from "lucide-react";

import { cn } from "@/lib/utils";

import { Container, Eyebrow, Section } from "@/components/marketing/primitives";
import { Reveal } from "@/components/marketing/reveal";
import {
  ReviewPreview,
  SchedulePreview,
  StructurePreview,
} from "@/components/marketing/previews/console-previews";

/**
 * The product, shown three times in the order a term actually runs.
 *
 * This replaces a nine-card feature grid. A grid of cards asks the visitor to
 * read nine equal-weight claims and decide which matter; an alternating
 * sequence tells them what happens first, next and last, and shows the screen
 * each step happens on. The alternation also breaks the vertical rhythm, which
 * is what stops a long page feeling like one repeated block.
 */

function FeatureRow({
  eyebrow,
  title,
  body,
  points,
  visual,
  flip = false,
}: {
  eyebrow: string;
  title: string;
  body: string;
  points: string[];
  visual: ReactNode;
  /** Visual first on desktop. Ignored on mobile, where reading order wins. */
  flip?: boolean;
}) {
  return (
    <div className="grid items-center gap-10 lg:grid-cols-2 lg:gap-14">
      <Reveal className={cn("min-w-0", flip && "lg:order-2")}>
        <Eyebrow>{eyebrow}</Eyebrow>
        {/* h2: set at display size and the most important thing in the
            block, so the markup should say so too. */}
        <h2 className="mt-4 text-2xl font-semibold tracking-tight text-balance sm:text-3xl">
          {title}
        </h2>
        <p className="mt-4 text-muted-foreground text-pretty">{body}</p>
        <ul className="mt-6 flex flex-col gap-3">
          {points.map((point) => (
            <li key={point} className="flex items-start gap-2.5 text-sm">
              <Check
                className="mt-0.5 size-4 shrink-0 text-primary"
                strokeWidth={2.25}
                aria-hidden
              />
              <span className="text-muted-foreground text-pretty">{point}</span>
            </li>
          ))}
        </ul>
      </Reveal>

      <Reveal delay={120} distance="md" className={cn("min-w-0", flip && "lg:order-1")}>
        {visual}
      </Reveal>
    </div>
  );
}

export function ProductShowcaseSection() {
  return (
    <Section id="platform">
      <Container className="flex flex-col gap-14 sm:gap-20">
        <FeatureRow
          eyebrow="Assessments"
          title="Build the paper once, schedule it to a section"
          body="A test belongs to a subject and a section, not to a mailing list. Pick both, set the date, start time and duration, add the questions and marks, and publish — the students enrolled in that section are the ones who see it."
          points={[
            "Multiple-choice questions with per-question marks",
            "Date, start time and duration set at creation",
            "Publishing notifies exactly the section it was scheduled for",
          ]}
          visual={<SchedulePreview />}
        />

        <FeatureRow
          flip
          eyebrow="Review"
          title="Read the flags, not the footage"
          body="The session produces a timeline of confirmed violations with a timestamp on each, and one captured frame for the moment that caused it. The teacher accepts or rejects the attempt — the system never decides that for them."
          points={[
            "Phone, book, extra person, face missing, looking away, tab switch",
            "One evidence frame per confirmed violation, not a stored recording",
            "The accept or reject decision, and the result, go back to the student",
          ]}
          visual={<ReviewPreview />}
        />

        <FeatureRow
          eyebrow="Administration"
          title="Model the institution, then stop repeating yourself"
          body="Departments, programmes, sessions, semesters and sections are set up once. Curriculum is defined per semester, one teacher holds each subject-and-section slot, and student placement flows from that structure instead of being retyped per exam."
          points={[
            "Semester curriculum drives which subjects a section actually studies",
            "One teacher per subject per section, with handover supported",
            "Account approval, role changes and edits recorded in the audit log",
          ]}
          visual={<StructurePreview />}
        />
      </Container>
    </Section>
  );
}
