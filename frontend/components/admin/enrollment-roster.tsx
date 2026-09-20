"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Loader2, TriangleAlert, Users, Wrench } from "lucide-react";

import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { DataTable, type Column } from "@/components/shared/data-table";
import { FormAlert } from "@/components/auth/form-parts";
import type {
  EnrollmentHealth,
  EnrollmentIssue,
  EnrollmentRosterRow,
  RepairResult,
} from "@/lib/types/admin";
import { cn } from "@/lib/utils";

/**
 * How each issue reads, and whether a repair can do anything about it.
 *
 * `repairable` is the important column. Only MISSING_CORE can be fixed by
 * re-deriving from the curriculum; the rest need a person, and saying so here
 * keeps the UI from implying the button will tidy everything.
 */
const ISSUES: Record<
  EnrollmentIssue,
  { label: string; tone: "danger" | "warn" | "info"; repairable: boolean; help: string }
> = {
  UNPLACED: {
    label: "No section",
    tone: "danger",
    repairable: false,
    help: "Approved but never placed in a section, so they can see no exams at all.",
  },
  MISSING_CORE: {
    label: "Missing core",
    tone: "danger",
    repairable: true,
    help: "Placed, but not enrolled in every core subject their semester teaches.",
  },
  MULTIPLE_SECTIONS: {
    label: "Two sections",
    tone: "warn",
    repairable: false,
    help: "In more than one section, so they may receive exams from both. Remove the one that is wrong.",
  },
  OUTSIDE_CURRICULUM: {
    label: "Extra subject",
    tone: "warn",
    repairable: false,
    help: "Holds a subject that is not core for any of their sections. May be deliberate — check before removing.",
  },
  NO_CURRICULUM: {
    label: "No curriculum",
    tone: "info",
    repairable: false,
    help: "Their semester has no curriculum defined yet, so there is nothing to enrol them in.",
  },
};

/**
 * Who is enrolled in what, and what is wrong with it.
 *
 * WHY THIS IS READ-ONLY
 *
 * This tab used to be a create form over subject_enrollments: pick a student,
 * pick a subject, save. That row carries no section, so it could grant a
 * student eligibility for an exam their curriculum never contained — and
 * because eligibility is derived from section AND subject, a hand-made pair
 * could also contradict the section they are actually in.
 *
 * Subject enrolments are now produced by placement, from the curriculum. So
 * this screen shows what the system derived and where it went wrong, rather
 * than offering a second way to author the same facts by hand.
 *
 * Deleting a single bad row is still possible through the generic resource
 * route — a row that should not exist needs a way out. It is just no longer
 * possible to create one here.
 */
export function EnrollmentRoster({
  rows,
  health,
}: {
  rows: EnrollmentRosterRow[];
  health: EnrollmentHealth;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<RepairResult | null>(null);

  const flagged = useMemo(() => rows.filter((r) => r.issues.length > 0), [rows]);

  /** The first programme-semester with no curriculum, for the shortcut below. */
  const firstMissingCurriculum = useMemo(
    () =>
      rows.find((r) => r.issues.includes("NO_CURRICULUM") && r.program_id && r.semester_number) ??
      null,
    [rows],
  );

  async function repair() {
    setError(null);
    setResult(null);
    try {
      const res = await fetch("/api/admin/enrollment/repair", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.message ?? "Could not repair enrolments.");
        return;
      }
      setResult(json.data as RepairResult);
      startTransition(() => router.refresh());
    } catch {
      setError("Network error. Please check your connection and try again.");
    }
  }

  const columns: Column<EnrollmentRosterRow>[] = [
    {
      key: "student",
      header: "Student",
      skeleton: "identity",
      cell: (r) => (
        <div className="flex min-w-0 flex-col">
          <span className="truncate text-sm font-medium">{r.full_name ?? "—"}</span>
          <span className="truncate text-xs text-muted-foreground">{r.email}</span>
        </div>
      ),
    },
    {
      key: "section",
      header: "Section",
      cell: (r) => (
        <span
          className={cn(
            "text-sm",
            r.section_count === 0 ? "text-destructive" : "text-muted-foreground",
            r.section_count > 1 && "font-medium text-foreground",
          )}
        >
          {r.section_label}
        </span>
      ),
    },
    {
      key: "subjects",
      header: "Subjects",
      hideOnMobile: true,
      cell: (r) => (
        <span className="text-sm tabular-nums text-muted-foreground">
          {r.subject_count}
          {r.expected_core > 0 && (
            <span className={cn(r.missing_core > 0 && "text-destructive")}>
              {" "}
              / {r.expected_core} core
            </span>
          )}
        </span>
      ),
    },
    {
      key: "issues",
      header: "Status",
      skeleton: "pill",
      cell: (r) =>
        r.issues.length === 0 ? (
          <span className="inline-flex items-center rounded-full bg-primary/12 px-2.5 py-1 text-xs font-medium text-primary">
            OK
          </span>
        ) : (
          <div className="flex flex-wrap gap-1">
            {r.issues.map((issue) => {
              const meta = ISSUES[issue];
              const badge = (
                <span
                  key={issue}
                  title={meta.help}
                  className={cn(
                    "inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium",
                    meta.tone === "danger" && "bg-destructive/12 text-destructive",
                    meta.tone === "warn" && "bg-muted text-foreground",
                    meta.tone === "info" && "bg-muted text-muted-foreground",
                  )}
                >
                  {meta.label}
                </span>
              );

              // NO_CURRICULUM is never this student's problem — their whole
              // programme-semester has none. Link to the thing that actually
              // needs fixing rather than leaving the admin to find it, and
              // certainly rather than offering to assign subjects by hand.
              if (issue === "NO_CURRICULUM" && r.program_id && r.semester_number) {
                return (
                  <Link
                    key={issue}
                    href={`/admin/subjects?tab=curriculum&program=${r.program_id}&semester=${r.semester_number}`}
                    title="Configure the curriculum for this programme and semester"
                    className="rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                  >
                    <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground underline-offset-2 hover:underline">
                      {meta.label}
                    </span>
                  </Link>
                );
              }

              return badge;
            })}
          </div>
        ),
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground text-pretty">
        Subject enrolments are derived from the curriculum when a student is placed in a
        section, so they are not edited here. This is the record of what the system produced,
        and where it needs attention.
      </p>

      {error && <FormAlert message={error} />}

      {result && (
        <p
          role="status"
          className="flex items-start gap-2.5 rounded-lg border border-border bg-muted/40 px-4 py-3 text-sm"
        >
          <Wrench className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
          <span className="text-pretty">
            {result.subjects_added === 0 ? (
              <>Nothing to repair — every placed student already holds their core subjects.</>
            ) : (
              <>
                Added{" "}
                <strong className="font-medium text-foreground">{result.subjects_added}</strong>{" "}
                core subject enrolment(s) across{" "}
                <strong className="font-medium text-foreground">
                  {result.students_affected}
                </strong>{" "}
                student(s). Nothing was removed.
              </>
            )}
          </span>
        </p>
      )}

      {health.needs_attention > 0 && (
        <div className="flex flex-col gap-3 rounded-lg border border-border bg-muted/30 px-4 py-3">
          <p className="flex items-start gap-2.5 text-sm">
            <TriangleAlert className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
            <span className="text-pretty">
              <strong className="font-medium text-foreground">
                {health.needs_attention} student(s)
              </strong>{" "}
              need attention:{" "}
              {[
                health.unplaced && `${health.unplaced} unplaced`,
                health.missing_core && `${health.missing_core} missing core subjects`,
                health.multiple_sections && `${health.multiple_sections} in two sections`,
                health.outside_curriculum &&
                  `${health.outside_curriculum} holding an extra subject`,
                health.no_curriculum && `${health.no_curriculum} in a semester with no curriculum`,
              ]
                .filter(Boolean)
                .join(", ")}
              .
            </span>
          </p>

          {health.no_curriculum > 0 && firstMissingCurriculum && (
            <p className="text-xs text-muted-foreground text-pretty">
              A student in a semester with no curriculum cannot be repaired — configure the
              curriculum first, then repair.{" "}
              <Link
                href={`/admin/subjects?tab=curriculum&program=${firstMissingCurriculum.program_id}&semester=${firstMissingCurriculum.semester_number}`}
                className="font-medium text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                Configure curriculum
              </Link>
            </p>
          )}

          {health.repairable_rows > 0 && (
            <div className="flex flex-wrap items-center gap-3">
              <Button
                type="button"
                size="sm"
                onClick={() => setConfirming(true)}
                disabled={isPending}
                className="gap-2"
              >
                {isPending ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden />
                ) : (
                  <Wrench className="size-4" aria-hidden />
                )}
                Repair {health.repairable_rows} missing enrolment(s)
              </Button>
              <span className="text-xs text-muted-foreground text-pretty">
                Adds missing core subjects from the curriculum. Never removes anything.
              </span>
            </div>
          )}
        </div>
      )}

      <DataTable
        columns={columns}
        rows={rows}
        rowKey={(r) => r.student_id}
        loading={isPending}
        onRefresh={() => startTransition(() => router.refresh())}
        emptyIcon={Users}
        emptyTitle="No approved students yet"
        emptyDescription="Approve a student account, then place them in a section."
      />

      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        tone="default"
        title="Repair missing enrolments?"
        description={
          <>
            This will add{" "}
            <strong className="font-medium text-foreground">{health.repairable_rows}</strong> core
            subject enrolment(s) for {flagged.length} flagged student(s), derived from each
            section&apos;s curriculum.
            <br />
            <br />
            Nothing is removed. Students in two sections, and subjects outside the curriculum,
            are left exactly as they are — those need your judgement, not a rule.
          </>
        }
        confirmLabel="Repair enrolments"
        onConfirm={repair}
      />
    </div>
  );
}
