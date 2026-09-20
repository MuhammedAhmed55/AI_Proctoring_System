"use client";

import { useMemo, useState } from "react";
import { Check, GraduationCap, Users } from "lucide-react";

import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { OnboardingSection } from "@/lib/types/onboarding";
import { cn } from "@/lib/utils";

/**
 * Choosing a class, rather than describing one.
 *
 * This replaces five free-text boxes (department, programme, session, semester,
 * section). Those produced strings an administrator had to match against the
 * real academic records by eye, one student at a time — and a student who typed
 * "Computer Sciences" instead of "Computer Science" was silently left unplaced
 * until somebody noticed they could not see their exams.
 *
 * The cascade is a filter, not five separate answers. Department narrows
 * programme, programme narrows the sections on offer, and the only value
 * actually KEPT is the section id at the end of it. That is deliberate: it is
 * impossible to submit a section that disagrees with the programme above it,
 * because the programme was never a separate answer — it is a way of finding
 * the section, discarded once one is chosen.
 *
 * The whole list arrives at once. A university's section list is hundreds of
 * rows, not thousands, so filtering in memory is instant and avoids three
 * round trips while somebody is halfway through a form.
 */
export function SectionPicker({
  sections,
  value,
  onChange,
  error,
  disabled,
}: {
  sections: OnboardingSection[];
  value: string;
  onChange: (sectionId: string) => void;
  error?: string;
  disabled?: boolean;
}) {
  const selected = sections.find((s) => s.section_id === value) ?? null;

  // The filters are their own state rather than being read back off the
  // selection. Deriving them meant choosing a department had to select a
  // section to express itself, which silently pinned the programme to whichever
  // one happened to come first — pick "Computer Science" and every Software
  // Engineering section disappeared until you also touched the programme box.
  //
  // Seeded lazily from the current value so returning to this step from Review
  // shows the choice already in place. The step unmounts when the wizard moves
  // on, so a lazy initialiser is all the syncing needed.
  const [departmentId, setDepartmentId] = useState(() => selected?.department_id ?? "");
  const [programId, setProgramId] = useState(() => selected?.program_id ?? "");

  const departments = useMemo(() => {
    const seen = new Map<string, string>();
    for (const s of sections) seen.set(s.department_id, s.department_name);
    return [...seen].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
  }, [sections]);

  const programs = useMemo(() => {
    const seen = new Map<string, { name: string; code: string }>();
    if (!departmentId) return [];
    for (const s of sections) {
      if (s.department_id !== departmentId) continue;
      seen.set(s.program_id, { name: s.program_name, code: s.program_code });
    }
    return [...seen].map(([id, p]) => ({ id, ...p })).sort((a, b) => a.code.localeCompare(b.code));
  }, [sections, departmentId]);

  const matching = useMemo(() => {
    return sections.filter(
      (s) =>
        (!departmentId || s.department_id === departmentId) &&
        (!programId || s.program_id === programId),
    );
  }, [sections, departmentId, programId]);

  /**
   * Narrowing the list clears anything chosen underneath it.
   *
   * Keeping a section selected while changing the department above it would
   * leave the summary line describing a class no longer in the list — so the
   * choice is dropped and made again, deliberately.
   */
  function filterToDepartment(id: string) {
    setDepartmentId(id);
    setProgramId("");
    if (selected && selected.department_id !== id) onChange("");
  }

  function filterToProgram(id: string) {
    setProgramId(id);
    if (selected && selected.program_id !== id) onChange("");
  }

  if (sections.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-border px-5 py-8 text-center">
        <p className="text-sm text-muted-foreground text-pretty">
          No sections have been set up yet. You can finish without choosing one — an
          administrator will place you in the right class when they review your application.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <Chooser
          label="Department"
          value={departmentId}
          disabled={disabled}
          options={departments.map((d) => ({ value: d.id, label: d.name }))}
          onChange={filterToDepartment}
        />
        <Chooser
          label="Programme"
          value={programId}
          disabled={disabled || !departmentId}
          options={programs.map((p) => ({ value: p.id, label: `${p.name} (${p.code})` }))}
          onChange={filterToProgram}
          placeholder={departmentId ? "Select programme" : "Choose a department first"}
        />
      </div>

      <fieldset className="flex flex-col gap-2" disabled={disabled}>
        <legend className="mb-2 flex w-full items-baseline justify-between gap-3 text-sm font-medium">
          <span>Section</span>
          <span className="text-xs font-normal text-muted-foreground tabular-nums">
            {matching.length} available
          </span>
        </legend>

        <div role="radiogroup" aria-label="Section" className="grid gap-2 sm:grid-cols-2">
          {matching.map((section) => {
            const active = section.section_id === value;
            return (
              <button
                key={section.section_id}
                type="button"
                role="radio"
                aria-checked={active}
                disabled={disabled}
                onClick={() => onChange(section.section_id)}
                className={cn(
                  "flex items-start gap-3 rounded-lg border p-3 text-left transition-colors",
                  "outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                  "disabled:cursor-not-allowed disabled:opacity-60",
                  active
                    ? "border-primary bg-primary/5 ring-1 ring-primary"
                    : "border-border hover:border-primary/40 hover:bg-muted/40",
                )}
              >
                <span
                  className={cn(
                    "mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border",
                    active ? "border-primary bg-primary text-primary-foreground" : "border-input",
                  )}
                  aria-hidden
                >
                  {active && <Check className="size-3" strokeWidth={3} />}
                </span>

                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className="text-sm font-medium">
                    Semester {section.semester_number} · Section {section.section_name}
                  </span>
                  <span className="truncate text-xs text-muted-foreground">
                    {section.program_code} · {section.academic_session_name}
                  </span>
                  {/* The consequence of the choice, stated. This is the number
                      of exams that will reach them. */}
                  <span className="mt-0.5 inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Users className="size-3" aria-hidden />
                    {section.subject_count}{" "}
                    {section.subject_count === 1 ? "subject" : "subjects"}
                  </span>
                </span>
              </button>
            );
          })}
        </div>

        {error && <p className="text-xs text-destructive">{error}</p>}
      </fieldset>

      {selected && (
        <p className="flex items-start gap-2.5 rounded-lg border border-border bg-muted/40 px-4 py-3 text-sm">
          <GraduationCap className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
          <span className="text-pretty">
            You will be enrolled in{" "}
            <span className="font-medium text-foreground">
              {selected.department_name} · {selected.program_code}, semester{" "}
              {selected.semester_number}, section {selected.section_name}
            </span>{" "}
            once an administrator approves your account.
            {selected.subject_count === 0 &&
              " No subjects have been added to this semester's curriculum yet."}
          </span>
        </p>
      )}
    </div>
  );
}

/**
 * A labelled select, on the project's own Select rather than a native one.
 *
 * These were native `<select>` elements, with a note arguing that a filter over
 * a list rendered directly below it did not need a themed popup. That was wrong
 * in practice for the same reason the native date and time inputs were: the
 * operating system draws the option list, so a dark ProctorAI form opened a
 * white system menu in a system font, and there is no hook to style it.
 */
function Chooser({
  label,
  value,
  options,
  onChange,
  disabled,
  placeholder,
}: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
  disabled?: boolean;
  placeholder?: string;
}) {
  const id = `picker-${label.toLowerCase()}`;

  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id} className="text-foreground/90">
        {label}
      </Label>
      <Select
        items={options}
        value={value === "" ? null : value}
        onValueChange={(next) => onChange((next as string | null) ?? "")}
      >
        <SelectTrigger
          id={id}
          disabled={disabled}
          // The trigger sets its height through a data-size variant, so a plain
          // h-11 loses to it. Matching the variant keeps it level with the
          // text fields either side.
          className="h-11 w-full rounded-lg px-3.5 data-[size=default]:h-11"
        >
          <SelectValue placeholder={placeholder ?? `Select ${label.toLowerCase()}`} />
        </SelectTrigger>
        {/* Base UI otherwise aligns the selected item over the trigger text,
            which offsets the popup from the trigger box. */}
        <SelectContent align="start" alignItemWithTrigger={false} className="max-h-64">
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
