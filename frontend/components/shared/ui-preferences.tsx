"use client";

import { createContext, useContext, useEffect, useMemo, useSyncExternalStore } from "react";

export type Density = "comfortable" | "compact";

const DENSITY_KEY = "proctorai:ui:density";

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

const isDensity = (value: string | null): value is Density =>
  value === "comfortable" || value === "compact";

const densityStore = createPreferenceStore<Density>(DENSITY_KEY, "comfortable", isDensity);

const emptySubscribe = () => () => {};

interface PreferencesValue {
  density: Density;
  setDensity: (density: Density) => void;
  /** False during SSR and the first client render, so controls don't flash. */
  ready: boolean;
}

const PreferencesContext = createContext<PreferencesValue | null>(null);

export function useUiPreferences() {
  const context = useContext(PreferencesContext);
  if (!context) {
    throw new Error("useUiPreferences must be used within UiPreferences.");
  }
  return context;
}

/**
 * Per-device console preferences, shared by the admin and teacher shells.
 *
 * Only density lives here now. Theme, accent, gradient, and font are GLOBAL
 * application settings owned by the administrator and stored in
 * public.app_settings — they are rendered onto <html> by the root layout so
 * every visitor sees them, which localStorage could never do.
 *
 * Density stays local on purpose: how tightly one person wants tables packed
 * on their own screen is not a decision to impose on the whole institution.
 */
export function UiPreferences({ children }: { children: React.ReactNode }) {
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

  // Writing to the DOM is exactly what an effect is for. "comfortable" is the
  // stylesheet default, so the attribute is removed rather than set — that
  // keeps the DOM honest about what is actually overridden.
  useEffect(() => {
    const root = document.documentElement;
    if (density === "comfortable") root.removeAttribute("data-density");
    else root.setAttribute("data-density", density);
  }, [density]);

  const value = useMemo(
    () => ({ density, setDensity: densityStore.set, ready }),
    [density, ready],
  );

  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>;
}
