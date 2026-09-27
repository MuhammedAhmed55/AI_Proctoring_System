import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Container, Section, SectionIntro } from "@/components/marketing/primitives";
import { Reveal } from "@/components/marketing/reveal";

/**
 * The questions a department actually asks before adopting an exam system.
 *
 * Several answers here are limits rather than features — no audio, no identity
 * matching, no automatic pass or fail. Publishing the boundary is what makes
 * the rest of the page credible, and it is cheaper than a support ticket after
 * someone assumed otherwise.
 */

const FAQS = [
  {
    q: "Does it record the whole exam?",
    a: "No. A confirmed violation keeps a single frame and a timestamp. There is no continuous video recording to store, stream, or scrub through afterwards.",
  },
  {
    q: "Does it listen to the room?",
    a: "No. There is no audio capture or audio analysis anywhere in the system. Everything it detects comes from the webcam image or from the exam session in the browser.",
  },
  {
    q: "Does it verify who the student is?",
    a: "No. It detects that a face is present, whether the person is looking at the screen, and whether more than one person is in frame. It does not match a face against an identity document or a stored photograph.",
  },
  {
    q: "Can it fail a student automatically?",
    a: "No, and that is deliberate. The system flags moments and attaches the evidence; the teacher reads them and decides whether the attempt is accepted or rejected.",
  },
  {
    q: "What happens if the camera or the connection drops mid-exam?",
    a: "The stop is itself a recorded event, and the exam interface tells the student their proctoring status in real time rather than failing silently. Monitoring resumes when the connection does.",
  },
  {
    q: "Why does it calibrate before the exam starts?",
    a: "Because people sit differently. Head pose is measured against how that student actually holds their head at the start, so a naturally angled posture is not read as looking away for the next forty minutes.",
  },
  {
    q: "Who can see a student's results?",
    a: "The student, and the teacher who holds that subject and section. This is enforced by row-level security in the database, not by hiding buttons in the interface.",
  },
];

export function FaqSection() {
  return (
    <Section id="faq" className="border-t border-border/50">
      <Container>
        <div className="grid gap-10 lg:grid-cols-[20rem_1fr] lg:gap-16">
          <SectionIntro
            align="start"
            eyebrow="FAQ"
            title="Including what it does not do"
            lead="The limits are listed alongside the capabilities. Both matter when the result is contested."
            className="lg:sticky lg:top-28 lg:self-start"
          />

          <Reveal delay={80}>
            <Accordion className="w-full">
              {FAQS.map((faq) => (
                <AccordionItem
                  key={faq.q}
                  value={faq.q}
                  className="border-b border-border/60 last:border-b-0"
                >
                  <AccordionTrigger className="py-4 text-left text-base font-medium">
                    {faq.q}
                  </AccordionTrigger>
                  <AccordionContent className="pb-4 text-muted-foreground text-pretty">
                    {faq.a}
                  </AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </Reveal>
        </div>
      </Container>
    </Section>
  );
}
