"use client";

import { Check, GraduationCap, UserRound } from "lucide-react";

import type { RequestedRole } from "@/lib/types/auth";
import { cn } from "@/lib/utils";

const OPTIONS = [
  {
    role: "STUDENT" as const,
    icon: UserRound,
    title: "Student",
    description: "Sit proctored exams assigned to your section and track your own results.",
  },
  {
    role: "TEACHER" as const,
    icon: GraduationCap,
    title: "Teacher",
    description: "Create and schedule assessments, then review the integrity report for each.",
  },
];

/**
 * Role selection.
 *
 * A real radio group, not two buttons that navigate: the choice is shown as
 * selected, arrow keys move between the options, and Continue is a separate
 * act. Advancing on click would mean the selected state existed for one frame,
 * and a keyboard user arrowing through the list would be thrown to the next
 * step before reaching the second option.
 *
 * Side by side from `sm`, stacked below it. Two choices presented as a pair
 * read as a decision between equals; stacked, the first looks like the default
 * and the second like an afterthought.
 */
export function RoleStep({
  value,
  onChange,
}: {
  value: RequestedRole | null;
  onChange: (role: RequestedRole) => void;
}) {
  function handleKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    const keys = ["ArrowDown", "ArrowRight", "ArrowUp", "ArrowLeft"];
    if (!keys.includes(event.key)) return;
    event.preventDefault();

    const index = OPTIONS.findIndex((option) => option.role === value);
    const forward = event.key === "ArrowDown" || event.key === "ArrowRight";
    const next =
      index === -1
        ? 0
        : (index + (forward ? 1 : -1) + OPTIONS.length) % OPTIONS.length;
    onChange(OPTIONS[next].role);
  }

  return (
    <div
      role="radiogroup"
      aria-label="Your role"
      onKeyDown={handleKeyDown}
      className="grid gap-3 sm:grid-cols-2"
    >
      {OPTIONS.map((option) => {
        const Icon = option.icon;
        const selected = value === option.role;

        return (
          <button
            key={option.role}
            type="button"
            role="radio"
            aria-checked={selected}
            // Roving tabindex: one stop for the whole group, as a radio group
            // should be, rather than one per option.
            tabIndex={selected || (value === null && option.role === "STUDENT") ? 0 : -1}
            onClick={() => onChange(option.role)}
            className={cn(
              "group relative flex flex-col items-start gap-3 rounded-xl border p-5 text-left",
              "transition-[border-color,background-color,box-shadow] duration-(--duration-base) ease-(--ease-entrance)",
              "outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
              selected
                ? "border-primary bg-primary/5 shadow-raised"
                : "border-border hover:border-primary/40 hover:bg-muted/40",
            )}
          >
            {/* Reserved space, not conditional rendering — a tick that appears
                from nothing shifts the layout beside it. */}
            <span
              aria-hidden
              className={cn(
                "absolute top-4 right-4 flex size-5 items-center justify-center rounded-full border",
                "transition-[opacity,scale,background-color,border-color] duration-(--duration-base) ease-(--ease-entrance)",
                selected
                  ? "scale-100 border-primary bg-primary text-primary-foreground opacity-100"
                  : "scale-75 border-border opacity-0",
              )}
            >
              <Check className="size-3" strokeWidth={3} />
            </span>

            <span
              className={cn(
                "flex size-11 shrink-0 items-center justify-center rounded-xl border",
                "transition-colors duration-(--duration-base)",
                selected
                  ? "border-primary/40 bg-primary/10 text-primary"
                  : "border-border bg-muted/50 text-muted-foreground group-hover:text-foreground",
              )}
            >
              <Icon className="size-5" strokeWidth={1.75} aria-hidden />
            </span>

            <span className="flex min-w-0 flex-col gap-1.5">
              <span className="text-[15px] font-semibold">{option.title}</span>
              <span className="text-xs leading-relaxed text-muted-foreground text-pretty">
                {option.description}
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
