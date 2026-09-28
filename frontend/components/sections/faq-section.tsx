import { Container, Section, SectionIntro } from "@/components/marketing/primitives";
import { Reveal } from "@/components/marketing/reveal";
import { FaqList } from "@/components/sections/faq-list";

/**
 * The questions a department actually asks before adopting an exam system.
 *
 * Several answers here are limits rather than features — no audio, no identity
 * matching, no automatic pass or fail. Publishing the boundary is what makes
 * the rest of the page credible, and it is cheaper than a support ticket after
 * someone assumed otherwise.
 *
 * The list itself lives in FaqList, which is a client component because it
 * filters. This stays on the server so the questions and answers are in the
 * initial HTML and are indexable, rather than appearing only after hydration.
 */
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
            <FaqList />
          </Reveal>
        </div>
      </Container>
    </Section>
  );
}
