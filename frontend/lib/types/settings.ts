/**
 * Global appearance settings. Mirrors public.app_settings (migration 013),
 * including the allowed value sets — the CHECK constraints there are the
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
    id: "ocean",
    label: "Ocean",
    description: "Cool blues, high clarity",
    swatches: ["oklch(0.98 0.012 240)", "oklch(0.945 0.02 240)", "oklch(0.5 0.16 250)", "oklch(0.2 0.04 250)"],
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
] as const;

export const DARK_THEMES = [
  {
    id: "default",
    label: "Default Dark",
    description: "Deep charcoal, orange accent",
    swatches: ["oklch(0.155 0.006 60)", "oklch(0.2 0.007 60)", "oklch(0.7 0.18 48)", "oklch(0.97 0.005 75)"],
  },
  {
    id: "midnight",
    label: "Midnight",
    description: "Near-black with indigo light",
    swatches: ["oklch(0.07 0.015 275)", "oklch(0.12 0.022 275)", "oklch(0.7 0.16 275)", "oklch(0.96 0.008 275)"],
  },
  {
    id: "ocean",
    label: "Ocean Dark",
    description: "Deep navy, luminous blue",
    swatches: ["oklch(0.11 0.028 245)", "oklch(0.16 0.035 245)", "oklch(0.72 0.15 250)", "oklch(0.96 0.01 240)"],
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
] as const;

export const ACCENTS = [
  // "auto" keeps whatever primary the selected theme preset defines, so a
  // preset and a custom accent compose instead of the accent always winning.
  { id: "auto", label: "Match theme", swatch: "var(--primary)" },
  { id: "teal", label: "Teal", swatch: "oklch(0.52 0.14 190)" },
  { id: "blue", label: "Blue", swatch: "oklch(0.52 0.16 255)" },
  { id: "violet", label: "Violet", swatch: "oklch(0.52 0.19 295)" },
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
] as const;

export const FONTS = [
  { id: "inter", label: "Inter", description: "Neutral, highly legible UI sans" },
  { id: "geist", label: "Geist", description: "Modern geometric, tight rhythm" },
  { id: "jakarta", label: "Plus Jakarta Sans", description: "Friendly with distinct letterforms" },
  { id: "dm-sans", label: "DM Sans", description: "Low contrast, soft geometry" },
  { id: "manrope", label: "Manrope", description: "Semi-condensed, confident" },
  { id: "poppins", label: "Poppins", description: "Round geometric, high presence" },
] as const;

export type LightTheme = (typeof LIGHT_THEMES)[number]["id"];
export type DarkTheme = (typeof DARK_THEMES)[number]["id"];
export type Accent = (typeof ACCENTS)[number]["id"];
export type Gradient = (typeof GRADIENTS)[number]["id"];
export type FontId = (typeof FONTS)[number]["id"];

export interface AppSettings {
  light_theme: LightTheme;
  dark_theme: DarkTheme;
  accent: Accent;
  gradient: Gradient;
  font: FontId;
}

/** Used when the settings row is unreachable, so the app still renders. */
export const DEFAULT_SETTINGS: AppSettings = {
  light_theme: "default",
  dark_theme: "default",
  accent: "auto",
  gradient: "subtle",
  font: "inter",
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
  };
}
