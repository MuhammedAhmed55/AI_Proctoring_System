/**
 * The facts about this deployment that metadata, the sitemap and the social
 * cards all have to agree on.
 *
 * `url` comes from the environment because a canonical URL that is wrong is
 * worse than one that is absent: it tells search engines and link unfurlers
 * that every page lives somewhere it does not. Locally it is the dev server;
 * in a deployment NEXT_PUBLIC_SITE_URL must be set to the real origin, with no
 * trailing slash — Vercel, for instance, does not provide this automatically
 * under a custom domain.
 */
export const SITE = {
  name: "ProctorAI",
  /** Used as the title template's suffix and in the social card. */
  tagline: "AI-Powered Online Exam Proctoring",
  description:
    "ProctorAI schedules the assessment, locks the session, and watches it with computer vision — then hands the teacher a short list of flagged moments instead of an hour of footage to scrub through.",
  url: process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000",
} as const;

/** Absolute URL for a path, for canonicals and the sitemap. */
export function absoluteUrl(path = "/"): string {
  return new URL(path, SITE.url).toString();
}
