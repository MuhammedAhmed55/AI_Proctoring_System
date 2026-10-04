import type { MetadataRoute } from "next";

import { absoluteUrl } from "@/lib/site";

/**
 * The sitemap lists the three pages a signed-out visitor can actually reach.
 *
 * It is deliberately short. Every console route is behind an auth redirect, so
 * listing them would publish the application's internal structure and point
 * crawlers at URLs that can only ever answer with a redirect to /login — a
 * sitemap full of those is worse than no sitemap, because it reads as one
 * generated without looking at the site.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();

  return [
    { url: absoluteUrl("/"), lastModified: now, changeFrequency: "monthly", priority: 1 },
    { url: absoluteUrl("/login"), lastModified: now, changeFrequency: "yearly", priority: 0.3 },
    { url: absoluteUrl("/register"), lastModified: now, changeFrequency: "yearly", priority: 0.5 },
  ];
}
