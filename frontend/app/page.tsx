import type { Metadata } from "next";

import { RevealFallback } from "@/components/marketing/reveal";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { CtaSection } from "@/components/sections/cta-section";
import { FaqSection } from "@/components/sections/faq-section";
import { HeroSection } from "@/components/sections/hero-section";
import { HowItWorksSection } from "@/components/sections/how-it-works-section";
import { ProctoringSection } from "@/components/sections/proctoring-section";
import { ProductShowcaseSection } from "@/components/sections/product-showcase-section";
import { RolesSection } from "@/components/sections/roles-section";
import { SecuritySection } from "@/components/sections/security-section";
import { SITE } from "@/lib/site";

/**
 * The marketing page.
 *
 * Ordered as an argument rather than as a feature list: what it is (hero), who
 * runs it (roles), what it does across a term (showcase), how the watching
 * actually works (proctoring), the sequence end to end (how it works), what
 * holds it (security), what it does not do (FAQ), and then the ask.
 *
 * Two sections were deleted rather than restyled — a strip of invented
 * university logos and three fabricated testimonials. Neither could be made
 * honest, and both were doing the load-bearing credibility work on the old
 * page.
 */

/**
 * The only page that sets its own title rather than taking the template, since
 * "ProctorAI — ProctorAI" is what the template would produce here. It is also
 * the only indexable page: everything else either redirects to sign-in or is
 * an authenticated console, which robots.ts states explicitly.
 */
export const metadata: Metadata = {
  title: {
    absolute: `${SITE.name} — ${SITE.tagline}`,
  },
  alternates: { canonical: "/" },
};
export default function Home() {
  return (
    <>
      {/* Turns off the ambient background wash for this route only - see the
          body::before rule in globals.css. The marketing sections each paint
          their own background and the wash fought them; the console keeps it. */}
      <div data-ambient="off" hidden />
      <RevealFallback />

      <SiteHeader />
      <main className="flex-1">
        <HeroSection />
        <RolesSection />
        <ProductShowcaseSection />
        <ProctoringSection />
        <HowItWorksSection />
        <SecuritySection />
        <FaqSection />
        <CtaSection />
      </main>
      <SiteFooter />
    </>
  );
}
