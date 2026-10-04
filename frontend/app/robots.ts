import type { MetadataRoute } from "next";

import { absoluteUrl } from "@/lib/site";

/**
 * What a crawler may look at.
 *
 * Only the marketing page and the two auth pages are public; everything else
 * either redirects to sign-in or is a JSON endpoint. Those redirects already
 * keep the contents out of an index, but listing the paths here stops crawlers
 * spending their budget discovering that for themselves — and keeps internal
 * route names out of search engines' logs.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/api/", "/admin", "/teacher", "/student", "/onboarding", "/pending-approval"],
    },
    sitemap: absoluteUrl("/sitemap.xml"),
  };
}
