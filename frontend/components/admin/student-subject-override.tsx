"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { BookOpen, Loader2, Wrench } from "lucide-react";

import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { FormAlert } from "@/components/auth/form-parts";
import type { SetStudentSubjectResult, StudentSubjectRow } from "@/lib/types/admin";
import { cn } from "@/lib/utils";

/**
 * One student's subjects, and the ability to correct them by hand.
 *
 * THE EXCEPTION, NOT THE WORKFLOW
 *
 * Subject enrolments are derived from the curriculum when a student is placed
 * in a section. That is the normal path and it covers every ordinary case; an
 * admin who finds themselves ticking boxes here for a whole class has a
 * curriculum problem, not an enrolment problem.
 *
 * This screen exists for what a rule cannot express — a transfer credit, a
 * repeat, a documented exemption. Rows say whether they came from the
 * curriculum or from someone's hand, so an exception is visible AS an
 * exception rather than blending into the derived set.
 *
 * Every toggle goes through public.admin_set_student_subject(), which is
 * idempotent in both directions. That is what stops a double-click creating a
 * duplicate enrolment.
 */
export function StudentSubjectOverride({
  studentId,
  rows,
}: {
  studentId: string;
  rows: StudentSubjectRow[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [repairing, setRepairing] = useState(false);

  const missingFromCurriculum = useMemo(
    () => rows.filter((r) => r.from_curriculum && !r.enrolled).length,
    [rows],
  );

  async function toggle(row: StudentSubjectRow) {
    setBusy(row.subject_id);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/students/subjects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId,
          subjectId: row.subject_id,
          enrolled: !row.enrolled,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.message ?? "Could not change that enrolment.");
        return;
      }
      const result = json.data as SetStudentSubjectResult;
      setNotice(
        result.action === "UNCHANGED"
          ? `${row.subject_code} was already ${row.enrolled ? "removed" : "enrolled"}.`
          : result.action === "ADDED"
            ? `${row.subject_code} added.`
            : `${row.subject_code} removed.`,
      );
      startTransition(() => router.refresh());
    } catch {
      setError("Network error. Please check your connection and try again.");
    } finally {
      setBusy(null);
    }
  }

  async function repair() {
    setRepairing(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/enrollment/repair", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentId }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.message ?? "Could not repair this student's enrolments.");
        return;
      }
      const added = (json.data as { subjects_added: number }).subjects_added;
      setNotice(
        added === 0
          ? "Nothing to repair — they already hold every subject their curriculum lists."
          : `Repair added ${added} subject(s) from the curriculum. Nothing was removed.`,
      );
      startTransition(() => router.refresh());
    } catch {
      setError("Network error. Please check your connection and try again.");
    } finally {
      setRepairing(false);
    }
  }

  if (rows.length === 0) {
    return (
      <EmptyState
        icon={BookOpen}
        title="No subjects"
        description="This student has no subjects, and their semester has no curriculum to derive any from. Configure the curriculum, then repair their enrolment."
      />
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-xs text-muted-foreground text-pretty">
        Subjects come from the curriculum when a student is placed in a section. Change them here
        only for exceptions — a transfer credit, a repeat, a documented exemption. Every change is
        recorded in the audit log.
      </p>

      {error && <FormAlert message={error} />}

      {notice && (
        <p role="status" className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm">
          {notice}
        </p>
      )}

      {missingFromCurriculum > 0 && (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-muted/30 px-3 py-2">
          <span className="text-sm text-pretty">
            {missingFromCurriculum} subject(s) from their curriculum are not enrolled.
          </span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="ms-auto gap-2"
            onClick={repair}
            disabled={repairing || isPending}
          >
            {repairing ? (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            ) : (
              <Wrench className="size-4" aria-hidden />
            )}
            Repair enrolment
          </Button>
        </div>
      )}

      <ul className="flex flex-col gap-2">
        {rows.map((row) => (
          <li
            key={row.subject_id}
            className={cn(
              "flex flex-wrap items-center gap-3 rounded-lg border p-3",
              row.enrolled ? "border-primary/40 bg-primary/5" : "border-border",
            )}
          >
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-sm font-medium">{row.subject_title}</span>
              <span className="truncate font-mono text-xs text-muted-foreground">
                {row.subject_code}
                {row.credit_hours !== null && ` · ${row.credit_hours} cr`}
              </span>
            </div>

            <span
              className={cn(
                "inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium",
                row.from_curriculum
                  ? "bg-muted text-muted-foreground"
                  : "bg-amber-500/12 text-amber-700 dark:text-amber-400",
              )}
              title={
                row.from_curriculum
                  ? "Listed in this student's curriculum."
                  : "Not in their curriculum — added by hand."
              }
            >
              {row.from_curriculum ? "Curriculum" : "Manual"}
            </span>

            <Button
              type="button"
              size="sm"
              variant={row.enrolled ? "outline" : "default"}
              className="gap-2"
              onClick={() => void toggle(row)}
              disabled={busy !== null || isPending}
            >
              {busy === row.subject_id && <Loader2 className="size-4 animate-spin" aria-hidden />}
              {row.enrolled ? "Remove" : "Add"}
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}
