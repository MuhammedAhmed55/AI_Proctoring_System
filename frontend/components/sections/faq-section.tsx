"use client";

import { Plus } from "lucide-react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { cn } from "@/lib/utils";

const FAQS = [
  {
    question: "What does ProctorAI actually monitor during an exam?",
    answer:
      "ProctorAI monitors the candidate's webcam feed, microphone, and browser activity. It verifies identity, tracks face presence, listens for anomalous audio, and detects tab switches or unauthorized applications.",
  },
  {
    question: "Do candidates need to install anything?",
    answer:
      "No. ProctorAI runs entirely in the browser. Candidates just grant camera and microphone permissions when the exam starts — no downloads or plugins required.",
  },
  {
    question: "How accurate is the flagging?",
    answer:
      "Our models flag with 99.6% accuracy on production traffic. Every flag is timestamped and scored, and reviewers can watch the exact moment in the recording before making a decision.",
  },
  {
    question: "Can we integrate ProctorAI with our existing exam platform?",
    answer:
      "Yes. ProctorAI exposes a REST API and webhooks so you can trigger sessions, pull reports, and sync results with your LMS or assessment platform.",
  },
  {
    question: "Is candidate data stored securely?",
    answer:
      "All video and audio are encrypted in transit and at rest, with configurable retention policies so recordings are automatically deleted after your chosen review window.",
  },
  {
    question: "What happens if a candidate has a technical issue mid-exam?",
    answer:
      "ProctorAI detects connection drops and camera/mic failures, pauses the session, and logs the interruption so reviewers have full context instead of an unexplained gap.",
  },
];

export function FaqSection() {
  return (
    <section id="faq" className="relative overflow-hidden py-24 sm:py-32">
      {/* Ambient background accents */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10"
      >
        <div className="absolute left-1/2 top-0 h-[500px] w-[800px] -translate-x-1/2 rounded-full bg-primary/5 blur-3xl" />
      </div>

      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="grid gap-12 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:gap-16">
          {/* Left: sticky heading column */}
          <div className="lg:sticky lg:top-24 lg:self-start">
            <span className="inline-flex items-center rounded-full border border-primary/20 bg-primary/5 px-3 py-1 text-xs font-medium tracking-wide text-primary">
              FAQ
            </span>

            <h2 className="mt-5 text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
              Frequently asked
              <br className="hidden sm:block" /> questions
            </h2>

            <p className="mt-4 max-w-sm text-balance text-muted-foreground">
              Everything you need to know before rolling ProctorAI out to
              your candidates.
            </p>

            <div className="mt-8 border-t border-border/60 pt-6">
              <p className="text-sm text-muted-foreground">
                Still have questions?{" "}
                <a
                  href="#contact"
                  className="font-medium text-foreground underline underline-offset-4 decoration-border hover:decoration-foreground transition-colors"
                >
                  Talk to our team
                </a>
              </p>
            </div>
          </div>

          {/* Right: accordion */}
          <Accordion className="w-full">
            {FAQS.map((faq, i) => (
              <AccordionItem
                key={faq.question}
                value={`item-${i}`}
                className={cn(
                  "group border-border/60 py-1.5",
                  i === 0 && "border-t"
                )}
              >
                <AccordionTrigger
                  className={cn(
                    "gap-4 py-5 text-left text-base font-medium text-foreground",
                    "hover:no-underline",
                    "[&>svg]:hidden" // hide the default chevron; we render our own
                  )}
                >
                  <span className="flex items-start gap-4">
                    <span className="mt-0.5 shrink-0 font-mono text-xs text-muted-foreground/60">
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    <span className="text-pretty">{faq.question}</span>
                  </span>
                  <Plus
                    className="size-4 shrink-0 text-muted-foreground transition-transform duration-200 group-data-[state=open]:rotate-45"
                    strokeWidth={2}
                  />
                </AccordionTrigger>
                <AccordionContent className="pl-9 pr-8 text-muted-foreground text-pretty">
                  {faq.answer}
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </div>
      </div>
    </section>
  );
}