"use client";

import { useSyncExternalStore } from "react";
import { useTheme } from "next-themes";
import { Check, Laptop, Moon, Rows3, Rows4, Sun } from "lucide-react";
import type { LucideIcon } from "lucide-react";

import {
  ACCENTS,
  useAdminPreferences,
  type Accent,
  type Density,
} from "@/components/admin/admin-preferences";
import { useSidebar } from "@/components/ui/sidebar";
import { cn } from "@/lib/utils";

const emptySubscribe = () => () => {};

/** One labelled row inside a settings group. */
export function SettingRow({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
      <div className="flex min-w-0 flex-col gap-0.5">
        <p className="text-sm font-medium">{title}</p>
        {description && (
          <p className="text-sm text-muted-foreground text-pretty">{description}</p>
        )}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

export function SettingGroup({ children }: { children: React.ReactNode }) {
  return (
    <div className="divide-y divide-border rounded-lg border border-border bg-card">{children}</div>
  );
}

interface ChoiceOption<T extends string> {
  value: T;
  label: string;
  icon?: LucideIcon;
}

/** Radio group styled as a segmented control — real radios, so arrows work. */
function ChoiceGroup<T extends string>({
  name,
  label,
  value,
  options,
  onChange,
  disabled,
}: {
  name: string;
  label: string;
  value: T;
  options: ChoiceOption<T>[];
  onChange: (value: T) => void;
  disabled?: boolean;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn(
        "inline-flex items-center gap-1 rounded-lg bg-muted p-1",
        disabled && "pointer-events-none opacity-60",
      )}
    >
      {options.map((option) => {
        const active = option.value === value;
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
              name={name}
              value={option.value}
              checked={active}
              onChange={() => onChange(option.value)}
              className="sr-only"
            />
            {option.icon && <option.icon className="size-4" strokeWidth={1.75} aria-hidden />}
            {option.label}
          </label>
        );
      })}
    </div>
  );
}

export function ThemeSetting() {
  const { theme, setTheme } = useTheme();
  // next-themes has no value until mounted; render the stored choice only then.
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );

  return (
    <ChoiceGroup
      name="admin-theme"
      label="Colour scheme"
      value={mounted ? ((theme as string) ?? "system") : "system"}
      onChange={setTheme}
      disabled={!mounted}
      options={[
        { value: "light", label: "Light", icon: Sun },
        { value: "dark", label: "Dark", icon: Moon },
        { value: "system", label: "System", icon: Laptop },
      ]}
    />
  );
}

export function AccentSetting() {
  const { accent, setAccent, ready } = useAdminPreferences();

  return (
    <div
      role="radiogroup"
      aria-label="Accent colour"
      className={cn("flex items-center gap-2", !ready && "opacity-60")}
    >
      {ACCENTS.map((option) => {
        const active = option.id === accent;
        return (
          <label
            key={option.id}
            title={option.label}
            className={cn(
              "relative flex size-8 cursor-pointer items-center justify-center rounded-full transition-transform",
              "has-focus-visible:ring-3 has-focus-visible:ring-ring/50 hover:scale-105",
              active && "ring-2 ring-foreground/60 ring-offset-2 ring-offset-card",
            )}
            style={{ backgroundColor: option.swatch }}
          >
            <input
              type="radio"
              name="admin-accent"
              value={option.id}
              checked={active}
              onChange={() => setAccent(option.id as Accent)}
              className="sr-only"
            />
            {active && <Check className="size-4 text-white" strokeWidth={3} aria-hidden />}
            <span className="sr-only">{option.label}</span>
          </label>
        );
      })}
    </div>
  );
}

export function DensitySetting() {
  const { density, setDensity, ready } = useAdminPreferences();

  return (
    <ChoiceGroup
      name="admin-density"
      label="Interface density"
      value={density}
      onChange={(next) => setDensity(next as Density)}
      disabled={!ready}
      options={[
        { value: "comfortable", label: "Comfortable", icon: Rows3 },
        { value: "compact", label: "Compact", icon: Rows4 },
      ]}
    />
  );
}

export function SidebarSetting() {
  const { state, toggleSidebar, isMobile } = useSidebar();

  return (
    <ChoiceGroup
      name="admin-sidebar"
      label="Sidebar"
      value={state}
      disabled={isMobile}
      onChange={(next) => {
        if (next !== state) toggleSidebar();
      }}
      options={[
        { value: "expanded", label: "Expanded" },
        { value: "collapsed", label: "Icons only" },
      ]}
    />
  );
}
