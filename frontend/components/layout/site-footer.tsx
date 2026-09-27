import Link from "next/link";

import { Container } from "@/components/marketing/primitives";

/**
 * The footer.
 *
 * Only destinations that exist. The version this replaces listed Pricing,
 * Integrations, About, Careers, Blog, Support, Privacy policy, Terms of service
 * and Security — nine links, all of them href="#". A dead link in a footer is a
 * small lie, and nine of them tell a visitor the site is a shell.
 */

const SECTIONS = [
  {
    heading: "Platform",
    links: [
      { label: "Assessments", href: "#platform" },
      { label: "Proctoring", href: "#proctoring" },
      { label: "How it works", href: "#how-it-works" },
      { label: "Security", href: "#security" },
      { label: "FAQ", href: "#faq" },
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="border-t border-border/50">
      <Container className="py-12">
        <div className="flex flex-col justify-between gap-10 sm:flex-row sm:gap-16">
          <div className="max-w-sm">
            <Link href="/" className="text-[15px] font-semibold tracking-tight">
              ProctorAI
            </Link>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground text-pretty">
              AI-assisted proctoring for university assessments. Flags with evidence, decisions that
              stay with the teacher.
            </p>
          </div>

          <div className="flex gap-16">
            {SECTIONS.map((section) => (
              <div key={section.heading}>
                <h2 className="text-sm font-medium">{section.heading}</h2>
                <ul className="mt-3 flex flex-col gap-2.5">
                  {section.links.map((link) => (
                    <li key={link.href}>
                      <a
                        href={link.href}
                        className="text-sm text-muted-foreground transition-colors duration-(--duration-fast) hover:text-foreground"
                      >
                        {link.label}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ))}

            <div>
              <h2 className="text-sm font-medium">Account</h2>
              <ul className="mt-3 flex flex-col gap-2.5">
                <li>
                  <Link
                    href="/login"
                    className="text-sm text-muted-foreground transition-colors duration-(--duration-fast) hover:text-foreground"
                  >
                    Log in
                  </Link>
                </li>
                <li>
                  <Link
                    href="/register"
                    className="text-sm text-muted-foreground transition-colors duration-(--duration-fast) hover:text-foreground"
                  >
                    Create an account
                  </Link>
                </li>
              </ul>
            </div>
          </div>
        </div>

        <div className="mt-12 flex flex-col gap-2 border-t border-border/50 pt-6 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} ProctorAI</p>
          <p>No audio capture. No identity matching. No continuous recording.</p>
        </div>
      </Container>
    </footer>
  );
}
