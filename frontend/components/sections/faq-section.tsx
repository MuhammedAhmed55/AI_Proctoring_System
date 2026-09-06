import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";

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
    <section id="faq" className="bg-muted/30 py-20">
      <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
            Frequently asked questions
          </h2>
          <p className="mt-4 text-muted-foreground text-pretty">
            Everything you need to know before rolling ProctorAI out to your candidates.
          </p>
        </div>

        <Accordion className="mt-10 w-full">
          {FAQS.map((faq, i) => (
            <AccordionItem key={faq.question} value={`item-${i}`}>
              <AccordionTrigger className="text-left">{faq.question}</AccordionTrigger>
              <AccordionContent className="text-muted-foreground text-pretty">
                {faq.answer}
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </div>
    </section>
  );
}
