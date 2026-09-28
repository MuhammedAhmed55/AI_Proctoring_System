"use client";

import { Check } from "lucide-react";

import type { StepDefinition } from "@/components/onboarding/onboarding-steps";
import { cn } from "@/lib/utils";

/**
 * The stepper, in two orientations.
 *
 * Vertical from `lg` up, where it sits beside the form as a standing table of
 * contents: the whole journey is visible at once, so "three more screens after
 * this" is answered without counting dots. Horizontal below that, where a
 * column of four labels would eat a third of a phone screen.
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
  orientation = "horizontal",
}: {
  steps: StepDefinition[];
  currentIndex: number;
  onStepSelect?: (index: number) => void;
  orientation?: "horizontal" | "vertical";
}) {
  const vertical = orientation === "vertical";

  return (
    <nav aria-label="Onboarding progress">
      <ol className={cn(vertical ? "flex flex-col" : "flex items-center")}>
        {steps.map((step, index) => {
          const done = index < currentIndex;
          const active = index === currentIndex;
          const canJump = done && onStepSelect !== undefined;
          const isLast = index === steps.length - 1;

          const marker = (
            <span
              className={cn(
                "relative flex size-7 shrink-0 items-center justify-center rounded-full border text-[11px] font-medium tabular-nums",
                "transition-[background-color,border-color,color,box-shadow] duration-(--duration-base) ease-(--ease-entrance)",
                done && "border-primary bg-primary text-primary-foreground",
                // A ring rather than a fill: the active step is where you are,
                // not something you have finished, and filling it the same way
                // as a completed step says the opposite.
                active && "border-primary text-primary ring-4 ring-primary/15",
                !done && !active && "border-border text-muted-foreground",
              )}
            >
              {done ? <Check className="size-3.5" strokeWidth={3} aria-hidden /> : index + 1}
            </span>
          );

          const label = (
            <span
              className={cn(
                "text-xs font-medium whitespace-nowrap transition-colors duration-(--duration-base)",
                !vertical && "hidden sm:inline",
                active ? "text-foreground" : done ? "text-muted-foreground" : "text-muted-foreground/60",
              )}
            >
              {step.label}
            </span>
          );

          const body = (
            <>
              {marker}
              {label}
            </>
          );

          return (
            <li
              key={step.id}
              className={cn(
                vertical ? "flex flex-col" : "flex items-center gap-2",
                !vertical && !isLast && "flex-1",
              )}
              aria-current={active ? "step" : undefined}
            >
              {canJump ? (
                <button
                  type="button"
                  onClick={() => onStepSelect(index)}
                  className="flex items-center gap-3 rounded-full text-left outline-none transition-opacity hover:opacity-75 focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  {body}
                  <span className="sr-only">Go back to {step.label}</span>
                </button>
              ) : (
                <span className={cn("flex items-center", vertical ? "gap-3" : "gap-2")}>{body}</span>
              )}

              {!isLast &&
                (vertical ? (
                  // The rail is inset to sit under the marker's centre, so the
                  // column reads as one line threaded through the steps rather
                  // than as separate rows.
                  <span
                    aria-hidden
                    className={cn(
                      "my-1 ml-[13px] h-6 w-px transition-colors duration-(--duration-slow)",
                      done ? "bg-primary" : "bg-border",
                    )}
                  />
                ) : (
                  <span
                    aria-hidden
                    className={cn(
                      "mx-1 h-px min-w-3 flex-1 transition-colors duration-(--duration-slow)",
                      done ? "bg-primary" : "bg-border",
                    )}
                  />
                ))}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
