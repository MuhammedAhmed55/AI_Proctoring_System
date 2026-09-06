import {
  DM_Sans,
  Geist,
  Geist_Mono,
  Inter,
  Manrope,
  Plus_Jakarta_Sans,
  Poppins,
} from "next/font/google";

import type { FontId } from "@/lib/types/settings";

/**
 * The curated font set, declared once. next/font self-hosts and preloads each
 * family, but only for the routes whose markup actually renders its className
 * — so the root layout applies exactly one (the administrator's choice) and
 * every page loads a single webfont.
 *
 * The one exception is Admin → Settings, which applies PREVIEW_FONT_CLASSES so
 * the font picker can show each option in its real typeface. That extra cost
 * is scoped to that one admin page.
 */
export const inter = Inter({ variable: "--font-inter", subsets: ["latin"], display: "swap" });
export const geist = Geist({ variable: "--font-geist", subsets: ["latin"], display: "swap" });
export const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
  display: "swap",
});
export const dmSans = DM_Sans({ variable: "--font-dm-sans", subsets: ["latin"], display: "swap" });
export const manrope = Manrope({ variable: "--font-manrope", subsets: ["latin"], display: "swap" });
// Poppins has no variable font on Google Fonts, so weights are explicit.
export const poppins = Poppins({
  variable: "--font-poppins",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

export const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

/** The className that defines each family's CSS variable. */
export const FONT_CLASS: Record<FontId, string> = {
  inter: inter.variable,
  geist: geist.variable,
  jakarta: jakarta.variable,
  "dm-sans": dmSans.variable,
  manrope: manrope.variable,
  poppins: poppins.variable,
};

/**
 * Every family at once. Applied only on the settings screen, so a preview row
 * marked data-font="poppins" genuinely renders in Poppins instead of silently
 * falling back to the inherited font.
 */
export const PREVIEW_FONT_CLASSES = Object.values(FONT_CLASS).join(" ");
