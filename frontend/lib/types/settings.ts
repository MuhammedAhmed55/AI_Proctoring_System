/**
 * Global appearance settings. Mirrors public.app_settings (migrations 013 and
 * 035), including the allowed value sets — the CHECK constraints there are the
 * source of truth, and these lists must stay in step with them.
 *
 * Each id is written into a `data-*` attribute on <html>, where a token block
 * in globals.css picks it up. Nothing here is a colour: components read the
 * design tokens, never a theme name.
 */

export const LIGHT_THEMES = [
  {
    id: "default",
    label: "Clean",
    description: "Warm off-white with an orange accent",
    swatches: ["oklch(0.982 0.006 75)", "oklch(0.962 0.008 70)", "oklch(0.64 0.19 45)", "oklch(0.2 0.012 60)"],
  },
  {
    id: "graphite",
    label: "Graphite",
    description: "Pure neutral, ink-black accent",
    swatches: ["oklch(0.985 0 0)", "oklch(0.955 0 0)", "oklch(0.28 0 0)", "oklch(0.18 0 0)"],
  },
  {
    id: "ocean",
    label: "Ocean",
    description: "Cool blues, high clarity",
    swatches: ["oklch(0.98 0.012 240)", "oklch(0.945 0.02 240)", "oklch(0.5 0.16 250)", "oklch(0.2 0.04 250)"],
  },
  {
    id: "indigo",
    label: "Indigo",
    description: "Deep blue-violet on cool paper",
    swatches: ["oklch(0.982 0.01 275)", "oklch(0.95 0.018 275)", "oklch(0.48 0.19 274)", "oklch(0.19 0.035 275)"],
  },
  {
    id: "teal",
    label: "Teal",
    description: "Blue-green, quiet and technical",
    swatches: ["oklch(0.982 0.01 195)", "oklch(0.95 0.018 195)", "oklch(0.5 0.12 192)", "oklch(0.19 0.03 200)"],
  },
  {
    id: "emerald",
    label: "Emerald",
    description: "Fresh green, calm surfaces",
    swatches: ["oklch(0.985 0.01 150)", "oklch(0.95 0.018 155)", "oklch(0.52 0.13 158)", "oklch(0.19 0.03 160)"],
  },
  {
    id: "violet",
    label: "Violet",
    description: "Soft purple with warm neutrals",
    swatches: ["oklch(0.985 0.008 300)", "oklch(0.955 0.015 300)", "oklch(0.52 0.19 295)", "oklch(0.19 0.03 300)"],
  },
  {
    id: "rose",
    label: "Rose",
    description: "Warm blush, editorial feel",
    swatches: ["oklch(0.988 0.008 15)", "oklch(0.955 0.016 15)", "oklch(0.55 0.19 15)", "oklch(0.2 0.03 15)"],
  },
  {
    id: "amber",
    label: "Amber",
    description: "Warm sand and gold",
    swatches: ["oklch(0.99 0.012 80)", "oklch(0.96 0.02 80)", "oklch(0.54 0.14 65)", "oklch(0.21 0.03 70)"],
  },
  {
    id: "cocoa",
    label: "Cocoa",
    description: "Warm paper and roasted brown",
    swatches: ["oklch(0.982 0.012 60)", "oklch(0.952 0.018 55)", "oklch(0.45 0.09 45)", "oklch(0.22 0.025 50)"],
  },
] as const;

export const DARK_THEMES = [
  {
    id: "default",
    label: "Default Dark",
    description: "Deep charcoal, orange accent",
    swatches: ["oklch(0.155 0.006 60)", "oklch(0.2 0.007 60)", "oklch(0.7 0.18 48)", "oklch(0.97 0.005 75)"],
  },
  {
    id: "carbon",
    label: "Carbon",
    description: "True neutral, no colour cast",
    swatches: ["oklch(0.13 0 0)", "oklch(0.18 0 0)", "oklch(0.92 0 0)", "oklch(0.97 0 0)"],
  },
  {
    id: "midnight",
    label: "Midnight",
    description: "Near-black with indigo light",
    swatches: ["oklch(0.07 0.015 275)", "oklch(0.12 0.022 275)", "oklch(0.7 0.16 275)", "oklch(0.96 0.008 275)"],
  },
  {
    id: "slate",
    label: "Slate",
    description: "Cool grey-blue, lifted surfaces",
    swatches: ["oklch(0.17 0.012 250)", "oklch(0.22 0.015 250)", "oklch(0.76 0.12 245)", "oklch(0.96 0.006 245)"],
  },
  {
    id: "ocean",
    label: "Ocean Dark",
    description: "Deep navy, luminous blue",
    swatches: ["oklch(0.11 0.028 245)", "oklch(0.16 0.035 245)", "oklch(0.72 0.15 250)", "oklch(0.96 0.01 240)"],
  },
  {
    id: "teal",
    label: "Teal Dark",
    description: "Deep petrol with bright cyan",
    swatches: ["oklch(0.11 0.022 200)", "oklch(0.16 0.026 200)", "oklch(0.76 0.12 192)", "oklch(0.96 0.01 195)"],
  },
  {
    id: "emerald",
    label: "Emerald Dark",
    description: "Forest depth, bright green",
    swatches: ["oklch(0.1 0.022 160)", "oklch(0.15 0.028 160)", "oklch(0.74 0.15 158)", "oklch(0.96 0.01 155)"],
  },
  {
    id: "violet",
    label: "Violet Dark",
    description: "Rich plum with soft light",
    swatches: ["oklch(0.1 0.025 300)", "oklch(0.15 0.032 300)", "oklch(0.74 0.16 295)", "oklch(0.96 0.01 300)"],
  },
  {
    id: "rose",
    label: "Rose Dark",
    description: "Warm ink with a blush accent",
    swatches: ["oklch(0.13 0.018 10)", "oklch(0.18 0.022 10)", "oklch(0.74 0.16 12)", "oklch(0.965 0.008 15)"],
  },
  {
    id: "amber",
    label: "Amber Dark",
    description: "Espresso ground, gold light",
    swatches: ["oklch(0.135 0.014 65)", "oklch(0.185 0.018 65)", "oklch(0.78 0.15 70)", "oklch(0.965 0.008 75)"],
  },
] as const;

export const ACCENTS = [
  // "auto" keeps whatever primary the selected theme preset defines, so a
  // preset and a custom accent compose instead of the accent always winning.
  { id: "auto", label: "Match theme", swatch: "var(--primary)" },
  { id: "teal", label: "Teal", swatch: "oklch(0.52 0.14 190)" },
  { id: "cyan", label: "Cyan", swatch: "oklch(0.56 0.13 215)" },
  { id: "blue", label: "Blue", swatch: "oklch(0.52 0.16 255)" },
  { id: "indigo", label: "Indigo", swatch: "oklch(0.48 0.19 274)" },
  { id: "violet", label: "Violet", swatch: "oklch(0.52 0.19 295)" },
  { id: "fuchsia", label: "Fuchsia", swatch: "oklch(0.55 0.23 330)" },
  { id: "emerald", label: "Emerald", swatch: "oklch(0.52 0.13 158)" },
  { id: "amber", label: "Orange", swatch: "oklch(0.64 0.19 45)" },
  { id: "rose", label: "Rose", swatch: "oklch(0.55 0.19 15)" },
] as const;

export const GRADIENTS = [
  { id: "none", label: "None", description: "Flat accent colour" },
  { id: "subtle", label: "Subtle", description: "A gentle lift of the accent" },
  { id: "ocean", label: "Ocean", description: "Teal into deep blue" },
  { id: "aurora", label: "Aurora", description: "Green into violet" },
  { id: "sunset", label: "Sunset", description: "Amber into rose" },
  { id: "violet", label: "Violet", description: "Indigo into magenta" },
  { id: "nebula", label: "Nebula", description: "Violet into cyan" },
  { id: "ember", label: "Ember", description: "Rose into deep orange" },
] as const;

export const FONTS = [
  { id: "inter", label: "Inter", description: "Neutral, highly legible UI sans" },
  { id: "geist", label: "Geist", description: "Modern geometric, tight rhythm" },
  { id: "jakarta", label: "Plus Jakarta Sans", description: "Friendly with distinct letterforms" },
  { id: "dm-sans", label: "DM Sans", description: "Low contrast, soft geometry" },
  { id: "manrope", label: "Manrope", description: "Semi-condensed, confident" },
  { id: "poppins", label: "Poppins", description: "Round geometric, high presence" },
  { id: "outfit", label: "Outfit", description: "Clean geometric, even colour" },
  { id: "figtree", label: "Figtree", description: "Warm humanist, easy at small sizes" },
] as const;

/**
 * Display faces for headings, chosen separately from the body font.
 *
 * They are separate because they do different jobs. A body face has to stay
 * readable at 13px in a table of marks; a display face only has to look like
 * something, at 32px, once per page. Forcing one family to do both is what
 * makes an interface feel either bland or unreadable.
 */
export const HEADING_FONTS = [
  {
    id: "match",
    label: "Match body font",
    description: "Headings use the same family as the rest of the interface",
  },
  {
    id: "playfair",
    label: "Playfair Display",
    description: "High-contrast editorial serif — fashion and long-form",
  },
  {
    id: "instrument",
    label: "Instrument Serif",
    description: "Elegant, slightly condensed display serif",
  },
  {
    id: "bricolage",
    label: "Bricolage Grotesque",
    description: "Contemporary editorial sans with real character",
  },
  { id: "syne", label: "Syne", description: "Wide and graphic — gallery and runway" },
  { id: "sora", label: "Sora", description: "Geometric and technical, squared terminals" },
  {
    id: "space-grotesk",
    label: "Space Grotesk",
    description: "Quirky grotesque, strong at large sizes",
  },
] as const;

/**
 * How much motion the interface uses.
 *
 * "reduced" is a hard stop applied by globals.css, not a suggestion — it is
 * for deployments where an institution decides animation is inappropriate for
 * everyone. A viewer's own `prefers-reduced-motion` is honoured regardless of
 * what is set here; this can only remove motion, never force it on.
 */
export const MOTIONS = [
  {
    id: "standard",
    label: "Standard",
    description: "Short, functional transitions. The default.",
  },
  {
    id: "expressive",
    label: "Expressive",
    description: "Longer, softer easing — more noticeable movement on every surface.",
  },
  {
    id: "reduced",
    label: "Reduced",
    description: "Motion is removed for everyone, as if each viewer had asked for it.",
  },
] as const;

export type LightTheme = (typeof LIGHT_THEMES)[number]["id"];
export type DarkTheme = (typeof DARK_THEMES)[number]["id"];
export type Accent = (typeof ACCENTS)[number]["id"];
export type Gradient = (typeof GRADIENTS)[number]["id"];
export type FontId = (typeof FONTS)[number]["id"];
export type HeadingFontId = (typeof HEADING_FONTS)[number]["id"];
export type MotionId = (typeof MOTIONS)[number]["id"];

export interface AppSettings {
  light_theme: LightTheme;
  dark_theme: DarkTheme;
  accent: Accent;
  gradient: Gradient;
  font: FontId;
  heading_font: HeadingFontId;
  motion: MotionId;
}

/** Used when the settings row is unreachable, so the app still renders. */
export const DEFAULT_SETTINGS: AppSettings = {
  light_theme: "default",
  dark_theme: "default",
  accent: "auto",
  gradient: "subtle",
  font: "inter",
  heading_font: "match",
  motion: "standard",
};

const ids = <T extends readonly { id: string }[]>(list: T) => list.map((item) => item.id);

/**
 * Narrows a value read from the database (or a form) to a known id. An
 * unrecognised value would select no CSS block and silently render the
 * default, so it is normalised here instead.
 */
export function normalizeSettings(raw: Partial<Record<keyof AppSettings, unknown>>): AppSettings {
  const pick = <K extends keyof AppSettings>(
    key: K,
    allowed: string[],
  ): AppSettings[K] =>
    (typeof raw[key] === "string" && allowed.includes(raw[key] as string)
      ? raw[key]
      : DEFAULT_SETTINGS[key]) as AppSettings[K];

  return {
    light_theme: pick("light_theme", ids(LIGHT_THEMES)),
    dark_theme: pick("dark_theme", ids(DARK_THEMES)),
    accent: pick("accent", ids(ACCENTS)),
    gradient: pick("gradient", ids(GRADIENTS)),
    font: pick("font", ids(FONTS)),
    heading_font: pick("heading_font", ids(HEADING_FONTS)),
    motion: pick("motion", ids(MOTIONS)),
  };
}
