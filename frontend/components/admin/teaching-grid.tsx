"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { BookOpen, Layers, Loader2, RefreshCw, TriangleAlert } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { FormAlert } from "@/components/auth/form-parts";
import type {
  AcademicSession,
  AssignTeacherResult,
  Program,
  Section,
  SectionTeachingRow,
  Semester,
} from "@/lib/types/admin";
import type { Profile } from "@/lib/types/auth";
import { cn } from "@/lib/utils";

const UNASSIGNED = "__none__";

interface Props {
  programs: Program[];
  sessions: AcademicSession[];
  semesters: Semester[];
  sections: Section[];
  teachers: Profile[];
}

/**
 * Staffing a section, one screen.
 *
 * WHY THE FILTERS COME FIRST
 *
 * A curriculum is a property of a programme and a semester NUMBER; teaching is
 * a property of a SECTION. "Assign a teacher to CS101" is therefore not a
 * well-formed request — BSCS semester 1 has two sections, and the answer may
 * differ between them. Choosing the section first is what makes the rest of
 * the screen unambiguous, which is why this is not on the Subjects page.
 *
 * WHAT THE ROWS ARE
 *
 * The section's CURRICULUM, not its existing assignments. A subject nobody
 * teaches yet is exactly what an admin opens this page to find, so it has to
 * be a row. Assignments that fall outside the curriculum are shown too, marked
 * as such — two exist in practice, created before their semester had a
 * curriculum, and hiding them would leave rows no screen could reach.
 *
 * Every change goes through public.admin_assign_teacher(), which is the only
 * write path for assignments. It treats assign, replace and vacate as one
 * operation, so the UI never has to work out which it is performing.
 */
export function TeachingGrid({ programs, sessions, semesters, sections, teachers }: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [programId, setProgramId] = useState("");
  const [sessionId, setSessionId] = useState("");
  const [semesterId, setSemesterId] = useState("");
  const [sectionId, setSectionId] = useState("");

  const [rows, setRows] = useState<SectionTeachingRow[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [savingSubject, setSavingSubject] = useState<string | null>(null);
  /** Set when replacing a teacher who already has tests on the slot. */
  const [pendingChange, setPendingChange] = useState<{
    row: SectionTeachingRow;
    teacherId: string | null;
  } | null>(null);

  // ---- cascading options ---------------------------------------------
  // Each level is derived from the one above, so a combination that has no
  // sections simply cannot be selected.

  const sessionOptions = useMemo(() => {
    if (!programId) return [];
    const ids = new Set(
      semesters.filter((s) => s.program_id === programId).map((s) => s.academic_session_id),
    );
    return sessions.filter((s) => ids.has(s.id));
  }, [semesters, sessions, programId]);

  const semesterOptions = useMemo(() => {
    if (!programId || !sessionId) return [];
    return semesters
      .filter((s) => s.program_id === programId && s.academic_session_id === sessionId)
      .sort((a, b) => a.number - b.number);
  }, [semesters, programId, sessionId]);

  const sectionOptions = useMemo(() => {
    if (!semesterId) return [];
    return sections
      .filter((s) => s.semester_id === semesterId)
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [sections, semesterId]);

  const semesterNumber = semesters.find((s) => s.id === semesterId)?.number ?? null;
  const programCode = programs.find((p) => p.id === programId)?.code ?? "";

  /** Narrowing a level clears everything under it, so no stale pair survives. */
  function pickProgram(id: string) {
    setProgramId(id);
    setSessionId("");
    setSemesterId("");
    setSectionId("");
    setRows(null);
  }
  function pickSession(id: string) {
    setSessionId(id);
    setSemesterId("");
    setSectionId("");
    setRows(null);
  }
  function pickSemester(id: string) {
    setSemesterId(id);
    setSectionId("");
    setRows(null);
  }

  async function pickSection(id: string) {
    setSectionId(id);
    setRows(null);
    setNotice(null);
    if (!id) return;
    await load(id);
  }

  async function load(id: string) {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/teaching/${id}`);
      const json = await res.json();
      if (!res.ok) {
        setError(json.message ?? "Could not load this section.");
        return;
      }
      setRows(json.data as SectionTeachingRow[]);
    } catch {
      setError("Network error. Please check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  // ---- assignment -----------------------------------------------------

  async function assign(row: SectionTeachingRow, teacherId: string | null) {
    setSavingSubject(row.subject_id);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/teaching", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subjectId: row.subject_id, sectionId, teacherId }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.message ?? "Could not save that assignment.");
        return;
      }

      const result = json.data as AssignTeacherResult;
      const name = teachers.find((t) => t.id === teacherId)?.full_name ?? "Not assigned";
      setNotice(
        result.action === "UNCHANGED"
          ? `${row.subject_code} was already set to ${name}.`
          : result.action === "VACATED"
            ? `${row.subject_code} no longer has a teacher.`
            : result.action === "REPLACED"
              ? `${row.subject_code} is now taught by ${name}.`
              : `${name} assigned to ${row.subject_code}.`,
      );
      await load(sectionId);
      startTransition(() => router.refresh());
    } catch {
      setError("Network error. Please check your connection and try again.");
    } finally {
      setSavingSubject(null);
    }
  }

  /** Replacing a teacher who has already set work deserves a beat of pause. */
  function requestAssign(row: SectionTeachingRow, value: string) {
    const teacherId = value === UNASSIGNED ? null : value;
    if (teacherId === row.teacher_id) return;
    if (row.teacher_id && row.test_count > 0) {
      setPendingChange({ row, teacherId });
      return;
    }
    void assign(row, teacherId);
  }

  const teacherOptions = useMemo(
    () => [
      { value: UNASSIGNED, label: "Not assigned" },
      ...teachers.map((t) => ({ value: t.id, label: t.full_name ?? t.email })),
    ],
    [teachers],
  );

  const unstaffed = rows?.filter((r) => !r.teacher_id).length ?? 0;
  const mismatched = rows?.filter((r) => !r.in_curriculum).length ?? 0;

  // ---- render ---------------------------------------------------------

  return (
    <div className="flex flex-col gap-5">
      <div className="grid gap-4 rounded-lg border border-border bg-card p-4 sm:grid-cols-2 lg:grid-cols-4">
        <Chooser
          label="Programme"
          value={programId}
          options={programs.map((p) => ({ value: p.id, label: `${p.name} (${p.code})` }))}
          onChange={pickProgram}
        />
        <Chooser
          label="Session"
          value={sessionId}
          disabled={!programId}
          placeholder={programId ? "Select session" : "Choose a programme first"}
          options={sessionOptions.map((s) => ({ value: s.id, label: s.name }))}
          onChange={pickSession}
        />
        <Chooser
          label="Semester"
          value={semesterId}
          disabled={!sessionId}
          placeholder={sessionId ? "Select semester" : "Choose a session first"}
          options={semesterOptions.map((s) => ({ value: s.id, label: `Semester ${s.number}` }))}
          onChange={pickSemester}
        />
        <Chooser
          label="Section"
          value={sectionId}
          disabled={!semesterId}
          placeholder={semesterId ? "Select section" : "Choose a semester first"}
          options={sectionOptions.map((s) => ({ value: s.id, label: `Section ${s.name}` }))}
          onChange={(id) => void pickSection(id)}
        />
      </div>

      {error && <FormAlert message={error} />}

      {notice && (
        <p
          role="status"
          className="flex items-start gap-2.5 rounded-lg border border-border bg-muted/40 px-4 py-3 text-sm"
        >
          <Layers className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
          <span className="text-pretty">{notice}</span>
        </p>
      )}

      {!sectionId ? (
        <EmptyState
          icon={Layers}
          variant="block"
          title="Choose a section"
          description="Pick a programme, session, semester and section to see the subjects it studies and who teaches them."
        />
      ) : loading ? (
        <div className="flex items-center justify-center gap-2 rounded-lg border border-dashed border-border py-12 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" aria-hidden />
          Loading subjects…
        </div>
      ) : rows && rows.length === 0 ? (
        // The curriculum, not the assignments, is what is missing here — and
        // it is fixed once for the whole programme-semester rather than once
        // per section or per student.
        <EmptyState
          icon={BookOpen}
          variant="block"
          title={`No curriculum configured for ${programCode} Semester ${semesterNumber}`}
          description="Until this semester has a curriculum, there are no subjects to staff and students placed here receive nothing."
          action={
            <Button
              nativeButton={false}
              size="sm"
              render={
                <Link
                  href={`/admin/subjects?tab=curriculum&program=${programId}&semester=${semesterNumber}`}
                />
              }
            >
              Configure curriculum
            </Button>
          }
        />
      ) : rows ? (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Stat label="Subjects" value={rows.length} tone="primary" />
            {unstaffed > 0 && <Stat label="Unstaffed" value={unstaffed} tone="danger" />}
            {mismatched > 0 && <Stat label="Not in curriculum" value={mismatched} />}
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="ms-auto gap-2"
              onClick={() => void load(sectionId)}
              disabled={loading || isPending}
            >
              <RefreshCw className={cn("size-4", (loading || isPending) && "animate-spin")} aria-hidden />
              Refresh
            </Button>
          </div>

          <ul className="flex flex-col gap-2">
            {rows.map((row) => (
              <li
                key={row.subject_id}
                className={cn(
                  "flex flex-wrap items-center gap-3 rounded-lg border p-3",
                  row.teacher_id ? "border-border" : "border-destructive/40 bg-destructive/5",
                )}
              >
                <div className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-sm font-medium">{row.subject_title}</span>
                  <span className="truncate font-mono text-xs text-muted-foreground">
                    {row.subject_code}
                    {row.credit_hours !== null && ` · ${row.credit_hours} cr`}
                    {row.test_count > 0 &&
                      ` · ${row.test_count} test${row.test_count === 1 ? "" : "s"}`}
                  </span>
                </div>

                {!row.in_curriculum && (
                  <span
                    title="Assigned, but this subject is not in the section's curriculum."
                    className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground"
                  >
                    <TriangleAlert className="size-3" aria-hidden />
                    Not in curriculum
                  </span>
                )}

                <span
                  className={cn(
                    "inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium",
                    row.teacher_id
                      ? "bg-primary/12 text-primary"
                      : "bg-destructive/12 text-destructive",
                  )}
                >
                  {row.teacher_id ? "Assigned" : "Not assigned"}
                </span>

                <div className="flex items-center gap-2">
                  {savingSubject === row.subject_id && (
                    <Loader2 className="size-4 animate-spin text-muted-foreground" aria-hidden />
                  )}
                  <Select
                    items={teacherOptions}
                    value={row.teacher_id ?? UNASSIGNED}
                    onValueChange={(next) =>
                      requestAssign(row, (next as string | null) ?? UNASSIGNED)
                    }
                  >
                    <SelectTrigger
                      aria-label={`Teacher for ${row.subject_code}`}
                      disabled={savingSubject !== null}
                      className="h-9 w-52 data-[size=default]:h-9"
                    >
                      <SelectValue placeholder="Not assigned" />
                    </SelectTrigger>
                    {/* Sized to its content rather than to the trigger, so a
                        long teacher name is not clipped. */}
                    <SelectContent
                      align="end"
                      alignItemWithTrigger={false}
                      className="max-h-64 w-auto min-w-(--anchor-width) max-w-[min(22rem,calc(100vw-2rem))]"
                    >
                      {teacherOptions.map((o) => (
                        <SelectItem key={o.value} value={o.value}>
                          {o.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </li>
            ))}
          </ul>

          {teachers.length === 0 && (
            <p className="text-sm text-muted-foreground">
              No approved teachers yet — approve a teacher account before assigning.
            </p>
          )}
        </div>
      ) : null}

      <ConfirmDialog
        open={pendingChange !== null}
        onOpenChange={(next) => !next && setPendingChange(null)}
        tone="default"
        title="Change the teacher for this subject?"
        description={
          <>
            <span className="font-medium text-foreground">
              {pendingChange?.row.subject_code}
            </span>{" "}
            already has{" "}
            <span className="font-medium text-foreground">{pendingChange?.row.test_count}</span>{" "}
            test(s) set by{" "}
            <span className="font-medium text-foreground">
              {pendingChange?.row.teacher_name}
            </span>
            .
            <br />
            <br />
            Those tests stay exactly as they are, and still record who wrote them. The incoming
            teacher takes over marking and reporting for this class.
          </>
        }
        confirmLabel="Change teacher"
        onConfirm={async () => {
          if (pendingChange) await assign(pendingChange.row, pendingChange.teacherId);
          setPendingChange(null);
        }}
      />
    </div>
  );
}

function Stat({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone?: "primary" | "danger";
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium",
        tone === "primary" && "bg-primary/12 text-primary",
        tone === "danger" && "bg-destructive/12 text-destructive",
        !tone && "bg-muted text-muted-foreground",
      )}
    >
      {label}
      <span className="tabular-nums">{value}</span>
    </span>
  );
}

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
  const id = `teaching-${label.toLowerCase()}`;

  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Select
        items={options}
        value={value === "" ? null : value}
        onValueChange={(next) => onChange((next as string | null) ?? "")}
      >
        {/* The trigger sets its height through a data-size variant, so a plain
            h-9 loses to it. Matching the variant keeps it level with inputs. */}
        <SelectTrigger
          id={id}
          disabled={disabled || options.length === 0}
          className="h-9 w-full data-[size=default]:h-9"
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
