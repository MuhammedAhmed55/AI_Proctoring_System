import {
  Bricolage_Grotesque,
  DM_Sans,
  Figtree,
  Geist,
  Geist_Mono,
  Instrument_Serif,
  Inter,
  Manrope,
  Outfit,
  Playfair_Display,
  Plus_Jakarta_Sans,
  Poppins,
  Sora,
  Space_Grotesk,
  Syne,
} from "next/font/google";

import type { FontId, HeadingFontId } from "@/lib/types/settings";

/**
 * The curated font set, declared once.
 *
 * `preload: false` on every family, and it matters more than it looks.
 *
 * next/font emits a <link rel="preload"> for each family reachable from a
 * route's module graph — not for each one the markup actually renders. Because
 * the root layout imports FONT_CLASS from this file, and this file imports
 * every family, the public landing page was preloading all of them: measured
 * at 18 woff2 files, 454 KB, on a page that renders exactly one of them. A
 * marketing page that spends half a megabyte on fonts it will never draw is
 * slow for the one reason a visitor notices immediately.
 *
 * With preload off, the browser fetches a family only when the CSS it parses
 * actually references one — which is the administrator's chosen body font, and
 * their display face if they picked one. The cost is losing the preload hint
 * for those one or two files; `display: "swap"` already covers that, and text
 * paints in the fallback either way.
 *
 * Admin → Settings is the one page that applies PREVIEW_FONT_CLASSES, so every
 * family is referenced there and genuinely downloads. That is the point of
 * that screen, and it is scoped to it.
 */

/* --- Body families -------------------------------------------------- */
/* Interface text: tables, forms, labels, paragraphs. Every one of these is a
   sans with a large x-height, because the product is mostly dense data. */

export const inter = Inter({ variable: "--font-inter", subsets: ["latin"], display: "swap", preload: false });
export const geist = Geist({ variable: "--font-geist", subsets: ["latin"], display: "swap", preload: false });
export const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
  display: "swap",
  preload: false,
});
export const dmSans = DM_Sans({ variable: "--font-dm-sans", subsets: ["latin"], display: "swap", preload: false });
export const manrope = Manrope({ variable: "--font-manrope", subsets: ["latin"], display: "swap", preload: false });
// Poppins has no variable font on Google Fonts, so weights are explicit.
export const poppins = Poppins({
  variable: "--font-poppins",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
  preload: false,
});
export const outfit = Outfit({ variable: "--font-outfit", subsets: ["latin"], display: "swap", preload: false });
export const figtree = Figtree({ variable: "--font-figtree", subsets: ["latin"], display: "swap", preload: false });

/* --- Display families ------------------------------------------------ */
/* Headings only. These are chosen for character rather than for legibility at
   13px, which is exactly why they are a separate setting: a high-contrast
   serif makes a page title feel considered and makes a table of marks
   unreadable. */

export const playfair = Playfair_Display({
  variable: "--font-playfair",
  subsets: ["latin"],
  display: "swap",
  preload: false,
});
// Instrument Serif ships a single weight; next/font requires it explicitly.
export const instrumentSerif = Instrument_Serif({
  variable: "--font-instrument-serif",
  subsets: ["latin"],
  weight: "400",
  display: "swap",
  preload: false,
});
export const bricolage = Bricolage_Grotesque({
  variable: "--font-bricolage",
  subsets: ["latin"],
  display: "swap",
  preload: false,
});
export const syne = Syne({ variable: "--font-syne", subsets: ["latin"], display: "swap", preload: false });
export const sora = Sora({ variable: "--font-sora", subsets: ["latin"], display: "swap", preload: false });
export const spaceGrotesk = Space_Grotesk({
  variable: "--font-space-grotesk",
  subsets: ["latin"],
  display: "swap",
  preload: false,
});

export const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  preload: false,
});

/** The className that defines each body family's CSS variable. */
export const FONT_CLASS: Record<FontId, string> = {
  inter: inter.variable,
  geist: geist.variable,
  jakarta: jakarta.variable,
  "dm-sans": dmSans.variable,
  manrope: manrope.variable,
  poppins: poppins.variable,
  outfit: outfit.variable,
  figtree: figtree.variable,
};

/**
 * The className for each display family. "match" is empty on purpose: it means
 * headings inherit the body face, so no second webfont is requested at all.
 */
export const HEADING_FONT_CLASS: Record<HeadingFontId, string> = {
  match: "",
  playfair: playfair.variable,
  instrument: instrumentSerif.variable,
  bricolage: bricolage.variable,
  syne: syne.variable,
  sora: sora.variable,
  "space-grotesk": spaceGrotesk.variable,
};

/**
 * Every family at once. Applied only on the settings screen, so a preview row
 * marked data-font="poppins" genuinely renders in Poppins instead of silently
 * falling back to the inherited font.
 */
export const PREVIEW_FONT_CLASSES = [
  ...Object.values(FONT_CLASS),
  ...Object.values(HEADING_FONT_CLASS),
]
  .filter(Boolean)
  .join(" ");
