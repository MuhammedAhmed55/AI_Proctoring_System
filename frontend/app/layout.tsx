import type { Metadata } from "next";
import "./globals.css";

import { ThemeProvider } from "@/components/theme-provider";
import { Toaster } from "@/components/ui/sonner";
import { FONT_CLASS, HEADING_FONT_CLASS, geistMono } from "@/lib/fonts";
import { getAppSettings } from "@/lib/services/settings.service";
import { SITE, absoluteUrl } from "@/lib/site";

/**
 * Site-wide metadata.
 *
 * The description used to say the product monitors "face, audio, and browser
 * activity". It does not listen: there is no audio capture anywhere in the
 * pipeline, and the footer of the marketing page says so explicitly. A meta
 * description is the first thing a search result and a shared link show, so
 * that one word was the most widely-read false claim in the product.
 *
 * `metadataBase` is what makes every relative URL below — the social image,
 * the canonical — resolve to an absolute one. Without it Next cannot build
 * them and silently drops the lot.
 */
export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title: {
    default: `${SITE.name} — ${SITE.tagline}`,
    // Pages set only their own name; the suffix is applied here so it can
    // never drift between one page and the next.
    template: `%s — ${SITE.name}`,
  },
  description: SITE.description,
  applicationName: SITE.name,
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    siteName: SITE.name,
    title: `${SITE.name} — ${SITE.tagline}`,
    description: SITE.description,
    url: absoluteUrl("/"),
    locale: "en",
  },
  twitter: {
    card: "summary_large_image",
    title: `${SITE.name} — ${SITE.tagline}`,
    description: SITE.description,
  },
  // Crawling is decided in app/robots.ts rather than here. A root-level
  // `robots: { index: false }` would also apply to the marketing page, which
  // is the one page that must be indexable — and a page silently de-indexed by
  // an inherited default is very hard to notice.
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  // Global appearance, set by an administrator. Read server-side and rendered
  // straight onto <html>, so there is no flash of the default theme and no
  // hydration mismatch — the markup the client receives is already correct.
  // The read is cached and tag-invalidated, so this is not a per-request query.
  const settings = await getAppSettings();

  return (
    <html
      lang="en"
      className={`${FONT_CLASS[settings.font]} ${HEADING_FONT_CLASS[settings.heading_font]} ${geistMono.variable} h-full antialiased`}
      // Only the light/dark class is applied by next-themes on the client;
      // everything below comes from the server and matches on both sides.
      data-light-theme={settings.light_theme}
      data-dark-theme={settings.dark_theme}
      data-accent={settings.accent}
      data-gradient={settings.gradient}
      data-font={settings.font}
      data-heading-font={settings.heading_font}
      data-motion={settings.motion}
      suppressHydrationWarning
    >
      <body className="min-h-full flex flex-col">
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
          {children}
          <Toaster position="bottom-right" />
        </ThemeProvider>
      </body>
    </html>
  );
}
