import { GraduationCap, ShieldCheck, UserCog } from "lucide-react";

import { Container, Section } from "@/components/marketing/primitives";
import { Reveal } from "@/components/marketing/reveal";
import { cn } from "@/lib/utils";

/**
 * Who the product is for, answered in one screen.
 *
 * This replaces a strip of invented university logos. A fabricated customer
 * list is the single least defensible thing a landing page can carry, and it
 * was buying credibility the project has not earned. Three real consoles,
 * described by what they actually contain, does the same job honestly.
 *
 * Laid out as columns divided by hairlines rather than three cards — the page
 * already has enough boxes, and this is a definition, not a feature grid.
 */

const ROLES = [
  {
    icon: UserCog,
    role: "Administrators",
    body: "Set up departments, programmes, sessions and sections, approve who gets an account, and assign one teacher per subject and section.",
  },
  {
    icon: GraduationCap,
    role: "Teachers",
    body: "Build a paper, schedule it for a section, then review flagged attempts with the evidence attached and decide whether each one stands.",
  },
  {
    icon: ShieldCheck,
    role: "Students",
    body: "See the subjects you are actually enrolled in, sit the exam in a locked session, and get results and review decisions as they land.",
  },
];

export function RolesSection() {
  return (
    <Section className="border-y border-border/50 py-10 sm:py-12">
      <Container>
        <Reveal>
          <p className="text-sm text-muted-foreground">
            One platform, three consoles — each one only shows what that role is allowed to touch.
          </p>
        </Reveal>

        <div className="mt-8 grid gap-8 md:grid-cols-3 md:gap-0">
          {ROLES.map((item, i) => (
            <Reveal
              key={item.role}
              delay={i * 90}
              // Hairlines between, not around: the first column has no left
              // rule and the last no right padding, so the group reads as one
              // divided band rather than three detached blocks.
              className={cn(
                "md:px-8",
                i === 0 && "md:pl-0",
                i > 0 && "md:border-l md:border-border/60",
                i === ROLES.length - 1 && "md:pr-0",
              )}
            >
              <item.icon className="size-5 text-primary" strokeWidth={1.75} aria-hidden />
              {/* h2, not h3: this band has no heading of its own, so these three are
                  its top level. As h3 the page jumped straight from the hero h1
                  to h3 with nothing in between. */}
              <h2 className="mt-3 text-sm font-medium">{item.role}</h2>
              <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground text-pretty">
                {item.body}
              </p>
            </Reveal>
          ))}
        </div>
      </Container>
    </Section>
  );
}
