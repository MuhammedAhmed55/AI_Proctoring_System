"use client";

import { createContext, useContext, useEffect, useMemo, useSyncExternalStore } from "react";

export const ACCENTS = [
  { id: "teal", label: "Teal", swatch: "oklch(0.52 0.14 190)" },
  { id: "blue", label: "Blue", swatch: "oklch(0.52 0.16 255)" },
  { id: "violet", label: "Violet", swatch: "oklch(0.52 0.19 295)" },
  { id: "amber", label: "Amber", swatch: "oklch(0.58 0.15 65)" },
] as const;

export type Accent = (typeof ACCENTS)[number]["id"];
export type Density = "comfortable" | "compact";

const ACCENT_KEY = "proctorai:admin:accent";
const DENSITY_KEY = "proctorai:admin:density";

/**
 * A localStorage-backed external store.
 *
 * Reading storage into state inside an effect would fire an extra render on
 * every mount and trips react-hooks/set-state-in-effect. useSyncExternalStore
 * is the supported way to read a value that lives outside React: the server
 * snapshot is the default, and the real value swaps in after hydration.
 */
function createPreferenceStore<T extends string>(
  key: string,
  fallback: T,
  isValid: (value: string | null) => value is T,
) {
  const listeners = new Set<() => void>();
  // getSnapshot must be referentially stable between renders, so the value is
  // cached and only invalidated on a write or a cross-tab storage event.
  let cached: T | null = null;

  function read(): T {
    try {
      const stored = window.localStorage.getItem(key);
      return isValid(stored) ? stored : fallback;
    } catch {
      // Private mode or blocked storage — fall back to the default.
      return fallback;
    }
  }

  return {
    subscribe(onStoreChange: () => void) {
      listeners.add(onStoreChange);
      const onStorage = (event: StorageEvent) => {
        if (event.key !== key) return;
        cached = null;
        onStoreChange();
      };
      window.addEventListener("storage", onStorage);
      return () => {
        listeners.delete(onStoreChange);
        window.removeEventListener("storage", onStorage);
      };
    },
    getSnapshot(): T {
      if (cached === null) cached = read();
      return cached;
    },
    getServerSnapshot(): T {
      return fallback;
    },
    set(value: T) {
      cached = value;
      try {
        window.localStorage.setItem(key, value);
      } catch {
        // The preference still applies for this session.
      }
      listeners.forEach((listener) => listener());
    },
  };
}

const isAccent = (value: string | null): value is Accent =>
  ACCENTS.some((accent) => accent.id === value);

const isDensity = (value: string | null): value is Density =>
  value === "comfortable" || value === "compact";

const accentStore = createPreferenceStore<Accent>(ACCENT_KEY, "teal", isAccent);
const densityStore = createPreferenceStore<Density>(DENSITY_KEY, "comfortable", isDensity);

const emptySubscribe = () => () => {};

interface PreferencesValue {
  accent: Accent;
  density: Density;
  setAccent: (accent: Accent) => void;
  setDensity: (density: Density) => void;
  /** False during SSR and the first client render, so controls don't flash. */
  ready: boolean;
}

const PreferencesContext = createContext<PreferencesValue | null>(null);

export function useAdminPreferences() {
  const context = useContext(PreferencesContext);
  if (!context) {
    throw new Error("useAdminPreferences must be used within AdminPreferences.");
  }
  return context;
}

/**
 * Appearance preferences that have no backing table. Colour scheme stays with
 * next-themes — this only adds the settings it doesn't cover, written to <html>
 * as data attributes that globals.css keys off.
 *
 * Persistence is localStorage because these are per-device display choices;
 * inventing a settings table would mean inventing backend the app doesn't have.
 */
export function AdminPreferences({ children }: { children: React.ReactNode }) {
  const accent = useSyncExternalStore(
    accentStore.subscribe,
    accentStore.getSnapshot,
    accentStore.getServerSnapshot,
  );
  const density = useSyncExternalStore(
    densityStore.subscribe,
    densityStore.getSnapshot,
    densityStore.getServerSnapshot,
  );
  const ready = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );

  // Writing to the DOM is exactly what an effect is for. Teal and comfortable
  // are the stylesheet defaults, so the attribute is removed rather than set —
  // that keeps the DOM honest about what is actually overridden.
  useEffect(() => {
    const root = document.documentElement;
    if (accent === "teal") root.removeAttribute("data-accent");
    else root.setAttribute("data-accent", accent);
  }, [accent]);

  useEffect(() => {
    const root = document.documentElement;
    if (density === "comfortable") root.removeAttribute("data-density");
    else root.setAttribute("data-density", density);
  }, [density]);

  const value = useMemo(
    () => ({
      accent,
      density,
      setAccent: accentStore.set,
      setDensity: densityStore.set,
      ready,
    }),
    [accent, density, ready],
  );

  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>;
}
