"use client";

import { Check } from "lucide-react";

import type { StepDefinition } from "@/components/onboarding/onboarding-steps";
import { cn } from "@/lib/utils";

/**
 * The stepper.
 *
 * Compact by design: a rail of small numbered dots with connectors that fill
 * as you advance. Labels are hidden below `sm` — on a phone the "Step 2 of 4"
 * line above the title carries that job, and four labels on a 375px screen
 * either wrap into three lines or truncate to nothing useful.
 *
 * Completed steps are clickable so someone can jump back to fix one thing.
 * Steps ahead are not: they have not been validated yet, and letting a person
 * skip to Review with an empty name only to be sent back is worse than not
 * offering it.
 */
export function OnboardingProgress({
  steps,
  currentIndex,
  onStepSelect,
}: {
  steps: StepDefinition[];
  currentIndex: number;
  onStepSelect?: (index: number) => void;
}) {
  return (
    <nav aria-label="Onboarding progress">
      <ol className="flex items-center">
        {steps.map((step, index) => {
          const done = index < currentIndex;
          const active = index === currentIndex;
          const canJump = done && onStepSelect !== undefined;
          const isLast = index === steps.length - 1;

          const marker = (
            <span
              className={cn(
                "flex size-6 shrink-0 items-center justify-center rounded-full border text-[11px] font-medium tabular-nums transition-colors duration-200",
                done && "border-primary bg-primary text-primary-foreground",
                active && "border-primary text-primary",
                !done && !active && "border-border text-muted-foreground",
              )}
            >
              {done ? <Check className="size-3" strokeWidth={3} aria-hidden /> : index + 1}
            </span>
          );

          const label = (
            <span
              className={cn(
                "hidden text-xs font-medium whitespace-nowrap transition-colors duration-200 sm:inline",
                active ? "text-foreground" : "text-muted-foreground",
              )}
            >
              {step.label}
            </span>
          );

          return (
            <li
              key={step.id}
              className={cn("flex items-center gap-2", !isLast && "flex-1")}
              aria-current={active ? "step" : undefined}
            >
              {canJump ? (
                <button
                  type="button"
                  onClick={() => onStepSelect(index)}
                  className="flex items-center gap-2 rounded-full outline-none transition-opacity hover:opacity-80 focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  {marker}
                  {label}
                  <span className="sr-only">Go back to {step.label}</span>
                </button>
              ) : (
                <span className="flex items-center gap-2">
                  {marker}
                  {label}
                </span>
              )}

              {!isLast && (
                <span
                  aria-hidden
                  className={cn(
                    "h-px min-w-3 flex-1 transition-colors duration-300",
                    done ? "bg-primary" : "bg-border",
                  )}
                />
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
