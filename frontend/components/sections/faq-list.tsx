"use client";

import { useState } from "react";

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { cn } from "@/lib/utils";

/**
 * The FAQ list, filterable by topic.
 *
 * Two things make this more than a styled accordion, and both come from what
 * the content actually is rather than from decoration:
 *
 *   1. Four of the seven answers are a flat "No". Those carry a visible marker
 *      on the closed row, so the boundary of the product is readable by
 *      scanning — without opening anything. A visitor deciding whether this
 *      system records their students can answer that in about a second, which
 *      is the entire point of publishing limits in the first place.
 *   2. The topic filter turns a wall of seven into the three or four that a
 *      given reader came for. A procurement reader wants the limits; a teacher
 *      wants the behaviour; an administrator wants who sees what.
 */

type Topic = "limits" | "behaviour" | "access";

interface Faq {
  q: string;
  a: string;
  topic: Topic;
  /** Set only where the answer genuinely is a flat no. */
  verdict?: "No";
}

const FAQS: Faq[] = [
  {
    q: "Does it record the whole exam?",
    a: "No. A confirmed violation keeps a single frame and a timestamp. There is no continuous video recording to store, stream, or scrub through afterwards.",
    topic: "limits",
    verdict: "No",
  },
  {
    q: "Does it listen to the room?",
    a: "No. There is no audio capture or audio analysis anywhere in the system. Everything it detects comes from the webcam image or from the exam session in the browser.",
    topic: "limits",
    verdict: "No",
  },
  {
    q: "Does it verify who the student is?",
    a: "No. It detects that a face is present, whether the person is looking at the screen, and whether more than one person is in frame. It does not match a face against an identity document or a stored photograph.",
    topic: "limits",
    verdict: "No",
  },
  {
    q: "Can it fail a student automatically?",
    a: "No, and that is deliberate. The system flags moments and attaches the evidence; the teacher reads them and decides whether the attempt is accepted or rejected.",
    topic: "limits",
    verdict: "No",
  },
  {
    q: "What happens if the camera or the connection drops mid-exam?",
    a: "The stop is itself a recorded event, and the exam interface tells the student their proctoring status in real time rather than failing silently. Monitoring resumes when the connection does.",
    topic: "behaviour",
  },
  {
    q: "Why does it calibrate before the exam starts?",
    a: "Because people sit differently. Head pose is measured against how that student actually holds their head at the start, so a naturally angled posture is not read as looking away for the next forty minutes.",
    topic: "behaviour",
  },
  {
    q: "Who can see a student's results?",
    a: "The student, and the teacher who holds that subject and section. This is enforced by row-level security in the database, not by hiding buttons in the interface.",
    topic: "access",
  },
];

const FILTERS: { id: Topic | "all"; label: string }[] = [
  { id: "all", label: "All" },
  { id: "limits", label: "What it doesn't do" },
  { id: "behaviour", label: "How it behaves" },
  { id: "access", label: "Who sees what" },
];

export function FaqList() {
  const [active, setActive] = useState<Topic | "all">("all");

  const countFor = (id: Topic | "all") =>
    id === "all" ? FAQS.length : FAQS.filter((f) => f.topic === id).length;

  const shown = active === "all" ? FAQS : FAQS.filter((f) => f.topic === active);

  return (
    <div>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Filter questions by topic">
        {FILTERS.map((filter) => {
          const selected = filter.id === active;
          return (
            <button
              key={filter.id}
              type="button"
              onClick={() => setActive(filter.id)}
              aria-pressed={selected}
              className={cn(
                "flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[13px] transition-colors duration-(--duration-fast) outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
                selected
                  ? "border-primary/40 bg-primary/10 font-medium text-foreground"
                  : "border-border/70 text-muted-foreground hover:border-border hover:text-foreground",
              )}
            >
              {filter.label}
              <span
                className={cn(
                  "font-mono text-[11px] tabular-nums",
                  selected ? "text-primary" : "text-muted-foreground/70",
                )}
              >
                {countFor(filter.id)}
              </span>
            </button>
          );
        })}
      </div>

      {/* Keyed on the filter so the accordion resets rather than keeping an
          item open that has just been filtered out from under it. */}
      <Accordion key={active} className="mt-6 w-full">
        {shown.map((faq) => (
          <AccordionItem
            key={faq.q}
            value={faq.q}
            className="border-b border-border/60 last:border-b-0"
          >
            <AccordionTrigger className="gap-3 py-4 text-left text-base font-medium hover:no-underline data-[panel-open]:text-foreground">
              {faq.verdict && (
                <span
                  className="mt-0.5 shrink-0 rounded-md bg-muted px-1.5 py-0.5 font-mono text-[10px] font-semibold tracking-[0.08em] text-muted-foreground uppercase"
                  // The chip repeats the first word of the answer, so a screen
                  // reader would hear "No. Does it record the whole exam? No…".
                  aria-hidden
                >
                  {faq.verdict}
                </span>
              )}
              <span className="flex-1 text-pretty">{faq.q}</span>
            </AccordionTrigger>
            <AccordionContent
              className={cn(
                "pb-4 text-[0.9375rem] leading-relaxed text-muted-foreground text-pretty",
                faq.verdict && "sm:pl-[3.25rem]",
              )}
            >
              {faq.a}
            </AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </div>
  );
}
