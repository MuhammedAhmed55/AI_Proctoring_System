import type { Metadata } from "next";
import "./globals.css";

import { ThemeProvider } from "@/components/theme-provider";
import { Toaster } from "@/components/ui/sonner";
import { FONT_CLASS, HEADING_FONT_CLASS, geistMono } from "@/lib/fonts";
import { getAppSettings } from "@/lib/services/settings.service";

export const metadata: Metadata = {
  title: "ProctorAI — AI-Powered Online Exam Proctoring",
  description:
    "ProctorAI monitors face, audio, and browser activity in real time so your team can run exams you can trust.",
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
