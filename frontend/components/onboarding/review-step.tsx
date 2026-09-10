"use client";

import { GraduationCap, Pencil, UserRound } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { OnboardingValues, StepId } from "@/components/onboarding/onboarding-steps";
import type { RequestedRole } from "@/lib/types/auth";

/**
 * The last screen before submitting.
 *
 * Read-only rows rather than a second copy of the form: the point of a review
 * is to be scannable, and a page of populated inputs looks exactly like the
 * page you just filled in, which invites you to skim past it. Each section
 * carries an Edit that returns to the step that owns those fields, so a wrong
 * value costs one click rather than a walk back through the wizard.
 *
 * Fields left blank are shown as "Not provided" rather than omitted. A row that
 * silently disappears makes it impossible to tell what was skipped from what
 * was never asked.
 */

interface Row {
  label: string;
  value: string;
}

function Section({
  title,
  icon: Icon,
  rows,
  onEdit,
  editLabel,
}: {
  title: string;
  icon?: typeof UserRound;
  rows: Row[];
  onEdit: () => void;
  editLabel: string;
}) {
  return (
    <section className="rounded-xl border border-border">
      <header className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          {Icon && <Icon className="size-4 text-muted-foreground" aria-hidden />}
          {title}
        </h2>
        <Button type="button" variant="ghost" size="sm" onClick={onEdit} className="gap-1.5">
          <Pencil className="size-3.5" aria-hidden />
          Edit
          <span className="sr-only"> {editLabel}</span>
        </Button>
      </header>

      <dl className="divide-y divide-border">
        {rows.map((row) => (
          <div
            key={row.label}
            className="flex flex-col gap-0.5 px-4 py-2.5 sm:flex-row sm:items-baseline sm:gap-4"
          >
            <dt className="text-xs text-muted-foreground sm:w-44 sm:shrink-0">{row.label}</dt>
            <dd
              className={
                row.value
                  ? "min-w-0 text-sm break-words"
                  : "min-w-0 text-sm text-muted-foreground/70 italic"
              }
            >
              {row.value || "Not provided"}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function ReviewStep({
  role,
  values,
  onEditStep,
}: {
  role: RequestedRole;
  values: OnboardingValues;
  onEditStep: (step: StepId) => void;
}) {
  const isStudent = role === "STUDENT";

  return (
    <div className="flex flex-col gap-4">
      <Section
        title="Role"
        icon={isStudent ? UserRound : GraduationCap}
        editLabel="your role"
        onEdit={() => onEditStep("role")}
        rows={[{ label: "Applying as", value: isStudent ? "Student" : "Teacher" }]}
      />

      <Section
        title="About you"
        editLabel="your personal details"
        onEdit={() => onEditStep("personal")}
        rows={[
          { label: "Full name", value: values.fullName },
          { label: "Phone", value: values.phone },
        ]}
      />

      {isStudent ? (
        <Section
          title="Academic details"
          editLabel="your academic details"
          onEdit={() => onEditStep("academic")}
          rows={[
            { label: "Student ID", value: values.studentId },
            { label: "Department", value: values.department },
            { label: "Program", value: values.program },
            { label: "Academic session", value: values.academicSession },
            { label: "Semester", value: values.semester },
            { label: "Section", value: values.section },
          ]}
        />
      ) : (
        <Section
          title="Teaching details"
          editLabel="your teaching details"
          onEdit={() => onEditStep("teaching")}
          rows={[
            { label: "Employee ID", value: values.employeeId },
            { label: "Department", value: values.department },
            { label: "Qualification", value: values.qualification },
          ]}
        />
      )}

      <p className="text-xs text-muted-foreground text-pretty">
        Submitting sends this to your administrator. You will not be able to sign in until they
        approve it.
      </p>
    </div>
  );
}
