"use client";

import { useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { Check, Laptop, Loader2, Moon, Sun } from "lucide-react";
import { toast } from "sonner";

import { cn } from "@/lib/utils";
import {
  ACCENTS,
  DARK_THEMES,
  FONTS,
  GRADIENTS,
  HEADING_FONTS,
  LIGHT_THEMES,
  MOTIONS,
  type AppSettings,
} from "@/lib/types/settings";

/**
 * Every control here writes one field of public.app_settings and then calls
 * router.refresh(), which re-renders the root layout and swaps the data-*
 * attributes on <html>. That is what makes a change apply to the whole
 * application rather than just this page — nothing here touches a colour
 * directly, it only picks which token block is active.
 */
export function AppearanceSettings({ settings }: { settings: AppSettings }) {
  const router = useRouter();
  const [saving, setSaving] = useState<keyof AppSettings | null>(null);
  // Choices made in this session that the server hasn't confirmed yet.
  //
  // These controls are radios driven by `settings`, which is server state. On
  // click React re-renders before the request finishes, forcing `checked` back
  // to the previous value — so the option you just picked appears to jump back
  // to the old one. Overlaying the pending choice keeps the selection where the
  // user put it; a failed save removes it again so the control reverts to what
  // is actually stored.
  const [pending, setPending] = useState<Partial<AppSettings>>({});

  // Once the refresh lands, `settings` already carries these values, so the
  // overlay becomes a no-op rather than something that has to be cleared.
  const current: AppSettings = { ...settings, ...pending };

  function discard(field: keyof AppSettings) {
    setPending((prev) => {
      const next = { ...prev };
      delete next[field];
      return next;
    });
  }

  async function save(patch: Partial<AppSettings>, label: string) {
    const field = Object.keys(patch)[0] as keyof AppSettings;
    setPending((prev) => ({ ...prev, ...patch }));
    setSaving(field);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const json = await res.json();
      if (!res.ok) {
        discard(field);
        toast.error(json.message ?? "Could not save that setting.");
        return;
      }
      toast.success(`${label} updated`, { description: "Applied across the application." });
      router.refresh();
    } catch {
      discard(field);
      toast.error("Network error. Please check your connection and try again.");
    } finally {
      setSaving(null);
    }
  }

  // Only the group actually being saved is disabled. Folding the refresh in
  // here too would freeze every picker on the page after each change.
  const busy = (field: keyof AppSettings) => saving === field;

  return (
    <div className="flex flex-col gap-6">
      <ModeSetting />

      <ThemePresetGroup
        title="Light themes"
        description="Used whenever the interface is in light mode."
        themes={LIGHT_THEMES}
        selected={current.light_theme}
        busy={busy("light_theme")}
        scheme="light"
        onSelect={(id) => save({ light_theme: id as AppSettings["light_theme"] }, "Light theme")}
      />

      <ThemePresetGroup
        title="Dark themes"
        description="Used whenever the interface is in dark mode."
        themes={DARK_THEMES}
        selected={current.dark_theme}
        busy={busy("dark_theme")}
        scheme="dark"
        onSelect={(id) => save({ dark_theme: id as AppSettings["dark_theme"] }, "Dark theme")}
      />

      <AccentPicker
        selected={current.accent}
        busy={busy("accent")}
        onSelect={(id) => save({ accent: id as AppSettings["accent"] }, "Accent colour")}
      />

      <GradientPicker
        selected={current.gradient}
        busy={busy("gradient")}
        onSelect={(id) => save({ gradient: id as AppSettings["gradient"] }, "Gradient")}
      />

      <FontPicker
        selected={current.font}
        busy={busy("font")}
        onSelect={(id) => save({ font: id as AppSettings["font"] }, "Font")}
      />

      <HeadingFontPicker
        selected={current.heading_font}
        busy={busy("heading_font")}
        onSelect={(id) =>
          save({ heading_font: id as AppSettings["heading_font"] }, "Heading font")
        }
      />

      <MotionPicker
        selected={current.motion}
        busy={busy("motion")}
        onSelect={(id) => save({ motion: id as AppSettings["motion"] }, "Motion")}
      />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Appearance mode — per viewer, not global                            */
/* ------------------------------------------------------------------ */

/** next-themes has no value during SSR, so nothing is marked active until the
 *  client has mounted. Rendering the stored theme straight away would make the
 *  server and client markup disagree — a real hydration mismatch, which is why
 *  this mirrors the guard in components/theme-toggle.tsx. */
const emptySubscribe = () => () => {};

function ModeSetting() {
  const { theme, setTheme } = useTheme();
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );

  const options = [
    { value: "light", label: "Light", icon: Sun },
    { value: "dark", label: "Dark", icon: Moon },
    { value: "system", label: "System", icon: Laptop },
  ];

  return (
    <FieldBlock
      title="Appearance mode"
      description="Whether the light or dark preset is shown. This one is per person, saved in your own browser."
    >
      <div
        role="radiogroup"
        aria-label="Appearance mode"
        className={cn(
          "inline-flex items-center gap-1 rounded-lg bg-muted p-1",
          !mounted && "opacity-60",
        )}
      >
        {options.map((option) => {
          const active = mounted && (theme ?? "system") === option.value;
          return (
            <label
              key={option.value}
              className={cn(
                "inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md px-3 text-sm font-medium transition-colors",
                "has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
                active
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <input
                type="radio"
                name="appearance-mode"
                value={option.value}
                checked={active}
                onChange={() => setTheme(option.value)}
                className="sr-only"
              />
              <option.icon className="size-4" strokeWidth={1.75} aria-hidden />
              {option.label}
            </label>
          );
        })}
      </div>
    </FieldBlock>
  );
}

/* ------------------------------------------------------------------ */
/* Theme presets                                                       */
/* ------------------------------------------------------------------ */

interface PresetTheme {
  id: string;
  label: string;
  description: string;
  swatches: readonly string[];
}

function ThemePresetGroup({
  title,
  description,
  themes,
  selected,
  scheme,
  busy,
  onSelect,
}: {
  title: string;
  description: string;
  themes: readonly PresetTheme[];
  selected: string;
  scheme: "light" | "dark";
  busy: boolean;
  onSelect: (id: string) => void;
}) {
  return (
    <FieldBlock title={title} description={description} busy={busy}>
      <div
        role="radiogroup"
        aria-label={title}
        className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4"
      >
        {themes.map((theme) => {
          const active = theme.id === selected;
          const [bg, surface, primary, text] = theme.swatches;

          return (
            <label
              key={theme.id}
              className={cn(
                "group relative flex cursor-pointer flex-col gap-2 rounded-lg border p-2 transition-colors",
                "has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
                active ? "border-primary" : "border-border hover:border-primary/40",
              )}
            >
              <input
                type="radio"
                name={`${scheme}-theme`}
                value={theme.id}
                checked={active}
                disabled={busy}
                onChange={() => onSelect(theme.id)}
                className="sr-only"
              />

              {/* A miniature of the real interface: page ground, a surface
                  card, a primary block, and text lines. */}
              <span
                aria-hidden
                className="flex h-16 flex-col justify-between overflow-hidden rounded-md border border-black/5 p-1.5 dark:border-white/10"
                style={{ backgroundColor: bg }}
              >
                <span className="flex items-center gap-1">
                  <span className="size-2 rounded-full" style={{ backgroundColor: primary }} />
                  <span
                    className="h-1.5 w-8 rounded-full opacity-70"
                    style={{ backgroundColor: text }}
                  />
                </span>
                <span
                  className="flex h-7 items-end gap-1 rounded-sm p-1"
                  style={{ backgroundColor: surface }}
                >
                  <span className="h-3 w-4 rounded-xs" style={{ backgroundColor: primary }} />
                  <span
                    className="h-1.5 w-6 rounded-full opacity-45"
                    style={{ backgroundColor: text }}
                  />
                </span>
              </span>

              <span className="flex items-center justify-between gap-1">
                <span className="truncate text-xs font-medium">{theme.label}</span>
                {active && (
                  <span className="flex size-4 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
                    <Check className="size-2.5" strokeWidth={3} aria-hidden />
                  </span>
                )}
              </span>
              <span className="sr-only">{theme.description}</span>
            </label>
          );
        })}
      </div>
    </FieldBlock>
  );
}

/* ------------------------------------------------------------------ */
/* Accent                                                              */
/* ------------------------------------------------------------------ */

function AccentPicker({
  selected,
  busy,
  onSelect,
}: {
  selected: string;
  busy: boolean;
  onSelect: (id: string) => void;
}) {
  return (
    <FieldBlock
      title="Accent colour"
      description="Drives primary buttons, links, focus rings, and the active navigation item. Surfaces stay with the theme, so any combination stays readable."
      busy={busy}
    >
      <div role="radiogroup" aria-label="Accent colour" className="flex flex-wrap items-center gap-2">
        {ACCENTS.map((accent) => {
          const active = accent.id === selected;
          return (
            <label
              key={accent.id}
              className={cn(
                "flex cursor-pointer items-center gap-2 rounded-full border py-1 pr-3 pl-1 text-xs font-medium transition-colors",
                "has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
                active ? "border-primary" : "border-border hover:border-primary/40",
              )}
            >
              <input
                type="radio"
                name="accent"
                value={accent.id}
                checked={active}
                disabled={busy}
                onChange={() => onSelect(accent.id)}
                className="sr-only"
              />
              <span
                aria-hidden
                className="flex size-6 items-center justify-center rounded-full"
                style={{ backgroundColor: accent.swatch }}
              >
                {active && <Check className="size-3 text-white" strokeWidth={3} />}
              </span>
              {accent.label}
            </label>
          );
        })}
      </div>
    </FieldBlock>
  );
}

/* ------------------------------------------------------------------ */
/* Gradient                                                            */
/* ------------------------------------------------------------------ */

function GradientPicker({
  selected,
  busy,
  onSelect,
}: {
  selected: string;
  busy: boolean;
  onSelect: (id: string) => void;
}) {
  return (
    <FieldBlock
      title="Gradient style"
      description="Applied to highlights only — the brand mark, a flagged metric, the marketing call to action. Never to page backgrounds or text surfaces."
      busy={busy}
    >
      <div
        role="radiogroup"
        aria-label="Gradient style"
        className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6"
      >
        {GRADIENTS.map((gradient) => {
          const active = gradient.id === selected;
          return (
            <label
              key={gradient.id}
              title={gradient.description}
              className={cn(
                "flex cursor-pointer flex-col gap-2 rounded-lg border p-2 transition-colors",
                "has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
                active ? "border-primary" : "border-border hover:border-primary/40",
              )}
            >
              <input
                type="radio"
                name="gradient"
                value={gradient.id}
                checked={active}
                disabled={busy}
                onChange={() => onSelect(gradient.id)}
                className="sr-only"
              />
              {/* Previews the option itself, not the saved value, so the
                  admin can compare before committing. */}
              <span
                aria-hidden
                data-gradient={gradient.id}
                className="bg-gradient-accent h-10 rounded-md border border-black/5 dark:border-white/10"
              />
              <span className="flex items-center justify-between gap-1">
                <span className="truncate text-xs font-medium">{gradient.label}</span>
                {active && (
                  <span className="flex size-4 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
                    <Check className="size-2.5" strokeWidth={3} aria-hidden />
                  </span>
                )}
              </span>
            </label>
          );
        })}
      </div>
    </FieldBlock>
  );
}

/* ------------------------------------------------------------------ */
/* Font                                                                */
/* ------------------------------------------------------------------ */

function FontPicker({
  selected,
  busy,
  onSelect,
}: {
  selected: string;
  busy: boolean;
  onSelect: (id: string) => void;
}) {
  return (
    <FieldBlock
      title="Application font"
      description="Applies everywhere, including the public site and sign-in pages. Only the selected family is downloaded."
      busy={busy}
    >
      <div role="radiogroup" aria-label="Application font" className="grid gap-2 sm:grid-cols-2">
        {FONTS.map((font) => {
          const active = font.id === selected;
          return (
            <label
              key={font.id}
              className={cn(
                "flex cursor-pointer items-center justify-between gap-3 rounded-lg border px-3 py-2.5 transition-colors",
                "has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
                active ? "border-primary" : "border-border hover:border-primary/40",
              )}
            >
              <input
                type="radio"
                name="font"
                value={font.id}
                checked={active}
                disabled={busy}
                onChange={() => onSelect(font.id)}
                className="sr-only"
              />
              <span className="flex min-w-0 flex-col gap-0.5">
                {/* data-font on the row itself re-points --font-app for this
                    subtree, so the sample is genuinely set in that family. */}
                <span data-font={font.id} className="truncate font-sans text-base font-medium">
                  {font.label}
                </span>
                <span className="truncate text-xs text-muted-foreground">{font.description}</span>
              </span>
              {active && (
                <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
                  <Check className="size-3" strokeWidth={3} aria-hidden />
                </span>
              )}
            </label>
          );
        })}
      </div>
    </FieldBlock>
  );
}

/* ------------------------------------------------------------------ */
/* Heading font                                                        */
/* ------------------------------------------------------------------ */

/**
 * The display face, chosen separately from the body font.
 *
 * Each sample is set in the face it names, at heading size — a specimen of the
 * alphabet would show the typeface but not the decision. "Match body font" is
 * first because it is the default and, for a dense administrative product,
 * often the right answer.
 */
function HeadingFontPicker({
  selected,
  busy,
  onSelect,
}: {
  selected: string;
  busy: boolean;
  onSelect: (id: string) => void;
}) {
  return (
    <FieldBlock
      title="Heading font"
      description="Used for page titles, section headlines and card titles. Body text, tables and forms keep the font above, so a display face never has to stay readable at 13px."
      busy={busy}
    >
      <div role="radiogroup" aria-label="Heading font" className="grid gap-2 sm:grid-cols-2">
        {HEADING_FONTS.map((font) => {
          const active = font.id === selected;
          return (
            <label
              key={font.id}
              className={cn(
                "flex cursor-pointer items-center justify-between gap-3 rounded-lg border px-3 py-2.5 transition-colors",
                "has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
                active ? "border-primary" : "border-border hover:border-primary/40",
              )}
            >
              <input
                type="radio"
                name="heading-font"
                value={font.id}
                checked={active}
                disabled={busy}
                onChange={() => onSelect(font.id)}
                className="sr-only"
              />
              <span className="flex min-w-0 flex-col gap-0.5">
                {/* data-heading-font on the row re-points --font-display for
                    this subtree, so font-heading genuinely resolves to that
                    family instead of the one currently applied globally. */}
                <span
                  data-heading-font={font.id}
                  className="truncate font-heading text-xl leading-tight font-medium"
                >
                  {font.label}
                </span>
                <span className="truncate text-xs text-muted-foreground">{font.description}</span>
              </span>
              {active && (
                <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
                  <Check className="size-3" strokeWidth={3} aria-hidden />
                </span>
              )}
            </label>
          );
        })}
      </div>
    </FieldBlock>
  );
}

/* ------------------------------------------------------------------ */
/* Motion                                                              */
/* ------------------------------------------------------------------ */

/**
 * How much the interface moves.
 *
 * Each option carries a working sample rather than a description alone: the
 * bar reads the duration and easing tokens that option sets, so hovering an
 * option shows what choosing it would feel like. A written promise about
 * motion is the one kind of setting you cannot evaluate by reading it.
 */
function MotionPicker({
  selected,
  busy,
  onSelect,
}: {
  selected: string;
  busy: boolean;
  onSelect: (id: string) => void;
}) {
  return (
    <FieldBlock
      title="Motion"
      description="Applies to transitions across the whole application. It can only reduce motion — anyone whose system asks for less motion already gets it, whatever is set here."
      busy={busy}
    >
      <div role="radiogroup" aria-label="Motion" className="grid gap-3 sm:grid-cols-3">
        {MOTIONS.map((motion) => {
          const active = motion.id === selected;
          return (
            <label
              key={motion.id}
              data-motion={motion.id}
              className={cn(
                "group flex cursor-pointer flex-col gap-2.5 rounded-lg border p-3 transition-colors",
                "has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
                active ? "border-primary" : "border-border hover:border-primary/40",
              )}
            >
              <input
                type="radio"
                name="motion"
                value={motion.id}
                checked={active}
                disabled={busy}
                onChange={() => onSelect(motion.id)}
                className="sr-only"
              />

              {/* The sample. It moves on the option's own tokens, so the
                  movement IS the setting rather than an imitation of it. */}
              <span aria-hidden className="block h-8 rounded-md bg-muted p-1.5">
                <span className="flex h-full w-full items-center">
                  <span
                    className={cn(
                      "block h-1.5 w-1/3 rounded-full bg-primary",
                      "transition-[translate,width] duration-(--duration-base) ease-(--ease-entrance)",
                      "group-hover:w-2/3 group-hover:translate-x-1/2",
                    )}
                  />
                </span>
              </span>

              <span className="flex items-center justify-between gap-1">
                <span className="truncate text-xs font-medium">{motion.label}</span>
                {active && (
                  <span className="flex size-4 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
                    <Check className="size-2.5" strokeWidth={3} aria-hidden />
                  </span>
                )}
              </span>
              <span className="text-[11px] leading-relaxed text-muted-foreground text-pretty">
                {motion.description}
              </span>
            </label>
          );
        })}
      </div>
    </FieldBlock>
  );
}

/* ------------------------------------------------------------------ */

function FieldBlock({
  title,
  description,
  busy,
  children,
}: {
  title: string;
  description: string;
  busy?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h3 className="flex items-center gap-2 text-sm font-medium">
            {title}
            {busy && <Loader2 className="size-3.5 animate-spin text-muted-foreground" aria-hidden />}
          </h3>
          <p className="text-sm text-muted-foreground text-pretty">{description}</p>
        </div>
      </div>
      {children}
    </section>
  );
}
