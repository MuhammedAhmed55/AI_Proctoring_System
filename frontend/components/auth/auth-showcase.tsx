import type { CSSProperties } from "react";
import { Check, ImageDown, ScanFace, ShieldAlert, Smartphone } from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { LandmarkMesh } from "@/components/marketing/previews/session-preview";
import { cn } from "@/lib/utils";

/**
 * The product preview beside the auth forms.
 *
 * It runs the real pipeline as a loop — calibrate, monitor, flag, keep
 * evidence — in this system's own vocabulary. Nothing here is a capability the
 * build does not have: the checks are the ones the proctoring panel actually
 * reports, the flag is a real violation kind, and the evidence step is the
 * single frame the engine keeps per confirmed violation. There is no identity
 * matching and no audio anywhere in the product, so neither appears.
 *
 * All of it is CSS on one shared 16s timeline, four equal phases. Elements
 * differ only by animation-delay, which is what stops the phases drifting
 * apart. Reduced motion is handled centrally in globals.css via the
 * data-auth-cycle hooks below, because an inline animation cannot be
 * overridden by a utility class.
 */

const CYCLE = "16s";

const PHASES: { icon: LucideIcon; label: string; dot: string }[] = [
  { icon: ScanFace, label: "Calibrating head pose", dot: "bg-amber-500" },
  { icon: Check, label: "Session monitoring", dot: "bg-emerald-500" },
  { icon: ShieldAlert, label: "Phone detected", dot: "bg-destructive" },
  { icon: ImageDown, label: "Evidence frame kept", dot: "bg-primary" },
];

const CHECKS = ["Face visible", "Looking at screen", "One person in frame"];

const MODES = {
  signIn: {
    heading: "Signing in opens your console, not everyone’s.",
    body: "Administrators see the institution. Teachers see their own sections. Students see their own results — enforced in the database, not by hiding buttons.",
    /** Offsets the loop so the two pages show the same system at different moments. */
    offset: "0s",
  },
  signUp: {
    heading: "Registering starts a request, not a session.",
    body: "Your account waits in pending approval until an administrator approves it and assigns your role. You will choose the role you are requesting in the next step.",
    offset: "-8s",
  },
} as const;

/** One quarter of the cycle, positioned by phase index. */
function phaseSlot(index: number): CSSProperties {
  return {
    animation: `auth-slot ${CYCLE} ease-in-out infinite both`,
    animationDelay: `calc(var(--phase-offset) + ${index * 4}s)`,
  };
}

/** The two halves of a row that swaps state once per cycle. */
function phaseSwap(name: "auth-swap-out" | "auth-swap-in"): CSSProperties {
  return {
    animation: `${name} ${CYCLE} ease-in-out infinite both`,
    animationDelay: "var(--phase-offset)",
  };
}

/** Runs from the flag through the evidence phase, or flashes once at capture. */
function phaseSustain(name: "auth-sustain" | "auth-capture"): CSSProperties {
  return {
    animation: `${name} ${CYCLE} ease-in-out infinite both`,
    animationDelay: "var(--phase-offset)",
  };
}

export function AuthShowcase({
  mode,
  className,
}: {
  mode: keyof typeof MODES;
  /** Grid placement, set by AuthSplit. */
  className?: string;
}) {
  const copy = MODES[mode];

  return (
    <aside
      style={{ "--phase-offset": copy.offset } as CSSProperties}
      className={cn(
        "relative hidden overflow-hidden border-border/60 bg-muted/20 lg:flex",
        // Sized to the VIEWPORT and pinned, not to the grid row. A row is as
        // tall as its tallest column, so while this sized itself to the row,
        // the register form's height pushed its content down.
        "lg:sticky lg:top-0 lg:h-svh",
        className,
      )}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 motion-safe:animate-[auth-drift_16s_ease-in-out_infinite]"
        style={{
          background:
            "radial-gradient(70% 55% at 50% 22%, color-mix(in oklch, var(--primary) 13%, transparent), transparent 72%)",
        }}
      />

      <div className="relative m-auto w-full max-w-xl px-10 py-[clamp(2rem,6vh,6rem)] xl:px-14">
        <h2 className="min-h-16 text-2xl font-semibold tracking-tight text-balance">
          {copy.heading}
        </h2>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground text-pretty">
          {copy.body}
        </p>
        <SessionCard className="mt-7" />
      </div>
    </aside>
  );
}

function SessionCard({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "rounded-2xl border border-border/60 bg-card/70 p-3 shadow-overlay backdrop-blur-sm",
        className,
      )}
    >
      {/* The four phase labels are stacked and cross-faded — that is how a
          CSS-only sequence changes text. */}
      <div className="flex items-center justify-between gap-3 px-1 pb-2.5">
        <div className="relative h-4 min-w-0 flex-1 overflow-hidden">
          {PHASES.map((phase, i) => (
            <span
              key={phase.label}
              data-auth-cycle
              data-auth-phase={i}
              style={phaseSlot(i)}
              className="absolute inset-0 flex items-center gap-2 text-xs font-medium"
            >
              <span className={cn("size-2 shrink-0 rounded-full", phase.dot)} aria-hidden />
              <span className="truncate">{phase.label}</span>
            </span>
          ))}
        </div>
        <span className="shrink-0 font-mono text-[10px] tracking-[0.14em] text-muted-foreground">
          LIVE
        </span>
      </div>

      <div className="relative h-[clamp(9rem,26vh,15rem)] overflow-hidden rounded-xl bg-gradient-to-b from-muted/70 to-muted/30 ring-1 ring-border/60 ring-inset">
        <div className="absolute inset-0 flex items-center justify-center text-primary">
          <LandmarkMesh className="h-[78%] w-auto" />
        </div>

        {/* The detection, where a phone would be held. Arrives with the flag
            and stays through the evidence phase, as the real engine does. */}
        <span
          aria-hidden
          data-auth-cycle="off"
          style={phaseSustain("auth-sustain")}
          className="absolute right-[16%] bottom-[14%] h-[28%] w-[13%] rounded-[3px] border border-destructive"
        >
          <span className="absolute -top-4 left-0 font-mono text-[8px] whitespace-nowrap text-destructive">
            phone
          </span>
        </span>

        {/* The frame being kept: one flash, not a strobe. */}
        <span
          aria-hidden
          data-auth-cycle="off"
          style={phaseSustain("auth-capture")}
          className="absolute inset-0 bg-foreground"
        />

        <span
          aria-hidden
          className="pointer-events-none absolute inset-x-0 h-px bg-gradient-to-r from-transparent via-primary to-transparent motion-safe:animate-[sweep_4.5s_ease-in-out_infinite] motion-reduce:top-1/2 motion-reduce:opacity-60"
        />

        {(
          [
            "left-2.5 top-2.5 border-l border-t",
            "right-2.5 top-2.5 border-r border-t",
            "bottom-2.5 left-2.5 border-b border-l",
            "bottom-2.5 right-2.5 border-b border-r",
          ] as const
        ).map((corner) => (
          <span
            key={corner}
            aria-hidden
            className={cn("absolute size-3.5 rounded-[2px] border-primary/50", corner)}
          />
        ))}

        <span
          aria-hidden
          className="absolute inset-x-0 bottom-0 h-0.5 origin-left bg-primary/60 motion-safe:animate-[auth-meter_4.5s_ease-in-out_infinite] motion-reduce:scale-x-75"
        />
      </div>

      <ul className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 px-1">
        {CHECKS.map((check) => (
          <li key={check} className="flex h-4 items-center gap-1.5 text-[11px]">
            <Check className="size-3 shrink-0 text-emerald-500" strokeWidth={2.5} aria-hidden />
            <span className="truncate text-muted-foreground">{check}</span>
          </li>
        ))}

        {/* The check that changes.
            
            Previously this was a translucent overlay fading in on top of the
            text it replaced, so mid-transition both lines were readable
            through each other. Now the two states are siblings in a clipped
            slot, sliding through it like the status label above - one leaves
            as the other arrives, and neither is ever legible on top of the
            other. */}
        <li className="relative h-4 overflow-hidden text-[11px]">
          <span
            data-auth-cycle
            style={phaseSwap("auth-swap-out")}
            className="absolute inset-0 flex items-center gap-1.5"
          >
            <Check className="size-3 shrink-0 text-emerald-500" strokeWidth={2.5} aria-hidden />
            <span className="truncate text-muted-foreground">No phone or book</span>
          </span>
          <span
            data-auth-cycle
            style={phaseSwap("auth-swap-in")}
            className="absolute inset-0 flex items-center gap-1.5"
          >
            <Smartphone className="size-3 shrink-0 text-destructive" strokeWidth={2.5} aria-hidden />
            <span className="truncate text-destructive">Phone in frame</span>
          </span>
        </li>
      </ul>
    </div>
  );
}
