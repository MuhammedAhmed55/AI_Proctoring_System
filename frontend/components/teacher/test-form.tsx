"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { SelectField, TextField } from "@/components/shared/field";
import { DateField, TimeField } from "@/components/shared/date-time-field";
import { FormAlert } from "@/components/auth/form-parts";
import type { TeachingAssignment } from "@/lib/types/teacher";

export interface TestFormValues {
  subjectId: string;
  sectionId: string;
  title: string;
  description: string;
  date: string;
  time: string;
  durationMinutes: string;
}

const EMPTY: TestFormValues = {
  subjectId: "",
  sectionId: "",
  title: "",
  description: "",
  date: "",
  time: "",
  durationMinutes: "60",
};

/**
 * Combines the separate date and time inputs into the single timestamp the
 * database stores. Returns "" when either half is missing, which is valid for a
 * draft — teacher_publish_test() is what insists on a complete schedule.
 */
export function toScheduledAt(date: string, time: string): string {
  if (!date || !time) return "";
  const local = new Date(`${date}T${time}`);
  if (Number.isNaN(local.getTime())) return "";
  return local.toISOString();
}

interface TestFormProps {
  assignments: TeachingAssignment[];
  initial?: Partial<TestFormValues>;
  /** Present when editing; the form PATCHes instead of POSTing. */
  testId?: string;
  submitLabel: string;
  cancelHref: string;
  disabled?: boolean;
  disabledReason?: string;
}

/**
 * The subject and section lists only ever contain this teacher's assignments.
 * That is a convenience, not the control: public.tests carries a composite
 * foreign key to teacher_assignments, so a forged id is rejected by the
 * database regardless of what this form offers.
 */
export function TestForm({
  assignments,
  initial,
  testId,
  submitLabel,
  cancelHref,
  disabled,
  disabledReason,
}: TestFormProps) {
  const router = useRouter();
  const [values, setValues] = useState<TestFormValues>({ ...EMPTY, ...initial });
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const set = (key: keyof TestFormValues) => (next: string) =>
    setValues((prev) => ({ ...prev, [key]: next }));

  // One entry per subject, even when it is taught to several sections.
  const subjectOptions = useMemo(() => {
    const seen = new Map<string, string>();
    for (const a of assignments) {
      if (!seen.has(a.subject_id)) seen.set(a.subject_id, `${a.subject_title} (${a.subject_code})`);
    }
    return [...seen].map(([value, label]) => ({ value, label }));
  }, [assignments]);

  // Sections are constrained to the chosen subject, so an unassigned pairing
  // cannot even be expressed.
  const sectionOptions = useMemo(() => {
    if (!values.subjectId) return [];
    return assignments
      .filter((a) => a.subject_id === values.subjectId)
      .map((a) => ({
        value: a.section_id,
        label: `Section ${a.section_name}${a.program_code ? ` · ${a.program_code}` : ""}${
          a.semester_number !== null ? ` · Sem ${a.semester_number}` : ""
        } · ${a.student_count} ${a.student_count === 1 ? "student" : "students"}`,
      }));
  }, [assignments, values.subjectId]);

  function handleSubjectChange(next: string) {
    // The previous section belongs to the previous subject; clear it rather
    // than submitting a pair the teacher never actually chose.
    setValues((prev) => ({ ...prev, subjectId: next, sectionId: "" }));
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);

    // The schedule is mandatory here even though the database still permits a
    // draft without one (tests_schedulable, migration 015). The form is the
    // stricter of the two on purpose: a test with no date is not something
    // anyone sets out to create, and catching it now beats discovering it at
    // publish time.
    const duration = Number(values.durationMinutes);
    if (!values.date || !values.time) {
      setError("Choose a date and a start time.");
      return;
    }
    if (!values.durationMinutes || !Number.isFinite(duration) || duration < 1) {
      setError("Enter how long the test runs, in minutes.");
      return;
    }

    setSubmitting(true);

    const payload = {
      subjectId: values.subjectId,
      sectionId: values.sectionId,
      title: values.title,
      description: values.description,
      scheduledAt: toScheduledAt(values.date, values.time),
      durationMinutes: duration,
    };

    try {
      const res = await fetch(testId ? `/api/teacher/tests/${testId}` : "/api/teacher/tests", {
        method: testId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();

      if (!res.ok) {
        const fieldMsg = json.fieldErrors
          ? Object.values(json.fieldErrors as Record<string, string[]>)
              .flat()
              .join(" ")
          : null;
        setError(fieldMsg || json.message || "Something went wrong. Please try again.");
        return;
      }

      if (testId) {
        toast.success("Test details saved");
        router.refresh();
      } else {
        toast.success("Draft created", { description: "Now add your questions." });
        router.push(`/teacher/tests/${json.data.id}`);
      }
    } catch {
      setError("Network error. Please check your connection and try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">
      {error && <FormAlert message={error} />}
      {disabled && disabledReason && (
        <p className="rounded-lg border border-border bg-muted/40 px-3.5 py-3 text-sm text-muted-foreground">
          {disabledReason}
        </p>
      )}

      <fieldset disabled={disabled || submitting} className="flex flex-col gap-5">
        <div className="grid gap-5 sm:grid-cols-2">
          <SelectField
            label="Subject"
            value={values.subjectId}
            onChange={handleSubjectChange}
            options={subjectOptions}
            required
            emptyHint="You have no assigned subjects yet."
          />
          <SelectField
            label="Section"
            value={values.sectionId}
            onChange={set("sectionId")}
            options={sectionOptions}
            required
            emptyHint={
              values.subjectId ? "No sections for that subject." : "Choose a subject first."
            }
          />
        </div>

        <TextField
          label="Title"
          value={values.title}
          onChange={set("title")}
          placeholder="Database Midterm"
          required
        />

        <TextField
          label="Description"
          value={values.description}
          onChange={set("description")}
          placeholder="What this assessment covers"
        />

        <div className="grid gap-5 sm:grid-cols-3">
          {/* Themed pickers rather than native date/time inputs, which render
              the operating system's own popup and ignore the app entirely. */}
          <DateField
            id="test-date"
            label="Date"
            value={values.date}
            onChange={set("date")}
            minDate={new Date()}
            required
          />
          <TimeField
            id="test-time"
            label="Start time"
            value={values.time}
            onChange={set("time")}
            required
          />
          <TextField
            label="Duration"
            type="number"
            value={values.durationMinutes}
            onChange={set("durationMinutes")}
            placeholder="60"
            hint="Minutes"
            required
          />
        </div>

        <p className="text-sm text-muted-foreground text-pretty">
          Total marks are calculated from the questions you add, so there is nothing to set here.
          The schedule is required: a draft still needs a date, a start time and a duration before
          it can be saved.
        </p>
      </fieldset>

      <div className="flex flex-col-reverse gap-2 border-t border-border pt-5 sm:flex-row sm:justify-end">
        <Button
          nativeButton={false}
          variant="outline"
          size="lg"
          render={<Link href={cancelHref} />}
        >
          Cancel
        </Button>
        <Button type="submit" size="lg" disabled={disabled || submitting} className="gap-2">
          {submitting && <Loader2 className="size-4 animate-spin" aria-hidden />}
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
