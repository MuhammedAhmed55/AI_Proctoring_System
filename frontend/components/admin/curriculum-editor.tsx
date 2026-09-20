"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  BookOpen,
  Layers,
  Loader2,
  Minus,
  Plus,
  RefreshCw,
  Search,
  TriangleAlert,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
  CurriculumSaveResult,
  Program,
  ProgramCurriculumRow,
  Section,
  Semester,
  Subject,
} from "@/lib/types/admin";
import { cn } from "@/lib/utils";

/** Semester numbers the database accepts (program_curriculum_semester_range). */
const SEMESTERS = Array.from({ length: 12 }, (_, i) => i + 1);

interface Props {
  subjects: Subject[];
  programs: Program[];
  curriculum: ProgramCurriculumRow[];
  /** Concrete terms, used to say how many real sections a change will reach. */
  semesters: Semester[];
  sections: Section[];
  /**
   * Where to open, when something linked here to fix a specific gap — the
   * "Configure curriculum" actions on the teaching grid and the enrolment
   * roster. Without it the admin would land on Semester 1 of whichever
   * programme sorts first and have to find their way back.
   */
  initialProgramId?: string;
  initialSemesterNumber?: number;
}

/**
 * A whole semester's curriculum, edited as a set.
 *
 * WHY THIS REPLACED A CRUD TABLE
 *
 * The curriculum was previously entered through the generic ResourceManager:
 * one dialog per subject, each asking for the programme and semester again.
 * Building "BSCS semester 3" meant six passes through a form, and at no point
 * did the admin see the semester as a whole — which is the only unit anyone
 * actually thinks in. Removing a subject and adding two was three unrelated
 * writes with no transaction and no record that they belonged together.
 *
 * So this sends DESIRED STATE, not operations. The whole selection goes to
 * public.admin_save_semester_curriculum(), which diffs it against what is
 * stored and applies the difference atomically. Re-submitting the same set
 * changes nothing, which is what makes a double-click or a stale tab harmless.
 *
 * Every subject listed here is taught to every student in the semester. There
 * is no core/elective distinction: electives were withdrawn in migration 033,
 * so a curriculum is a plain list and placement enrols a student in all of it.
 */
export function CurriculumEditor({
  subjects,
  programs,
  curriculum,
  semesters,
  sections,
  initialProgramId,
  initialSemesterNumber,
}: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [programId, setProgramId] = useState(initialProgramId ?? programs[0]?.id ?? "");
  const [semesterNumber, setSemesterNumber] = useState(initialSemesterNumber ?? 1);
  const [search, setSearch] = useState("");

  const subjectById = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);

  /**
   * What is stored for the semester currently on screen.
   *
   * Recomputed from props rather than held in state, so a router.refresh()
   * after a save flows straight back in and the editor cannot go on showing a
   * stale baseline to diff against.
   */
  const stored = useMemo(() => {
    const set = new Set<string>();
    for (const row of curriculum) {
      if (row.program_id === programId && row.semester_number === semesterNumber) {
        set.add(row.subject_id);
      }
    }
    return set;
  }, [curriculum, programId, semesterNumber]);

  /**
   * The edit in progress. Null means "untouched", which is deliberately not
   * the same as "an empty selection" — the latter is a real instruction to
   * clear the semester, and the save button has to be able to tell them apart.
   */
  const [draft, setDraft] = useState<Set<string> | null>(null);
  const selection = draft ?? stored;

  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<CurriculumSaveResult | null>(null);
  const [saving, setSaving] = useState(false);
  /** Set when a programme/semester switch would discard unsaved work. */
  const [pendingSwitch, setPendingSwitch] = useState<(() => void) | null>(null);

  // ---- diff ---------------------------------------------------------

  const diff = useMemo(() => {
    const added = [...selection].filter((id) => !stored.has(id));
    const removed = [...stored].filter((id) => !selection.has(id));
    return { added, removed };
  }, [selection, stored]);

  const dirty = diff.added.length + diff.removed.length > 0;

  const totals = useMemo(() => {
    let credits = 0;
    for (const id of selection) credits += subjectById.get(id)?.credit_hours ?? 0;
    return { count: selection.size, credits };
  }, [selection, subjectById]);

  /**
   * How many real sections study this programme-semester today.
   *
   * The curriculum is keyed on a semester NUMBER, so one edit reaches every
   * session that has reached that semester. Stating the number is the whole
   * point — "4 sections" is the difference between a correction and an event.
   */
  const affectedSections = useMemo(() => {
    const termIds = new Set(
      semesters
        .filter((s) => s.program_id === programId && s.number === semesterNumber)
        .map((s) => s.id),
    );
    return sections.filter((s) => termIds.has(s.semester_id)).length;
  }, [semesters, sections, programId, semesterNumber]);

  // ---- other semesters worth copying from ---------------------------

  const copySources = useMemo(() => {
    const seen = new Map<string, number>();
    for (const row of curriculum) {
      const key = `${row.program_id}:${row.semester_number}`;
      if (row.program_id === programId && row.semester_number === semesterNumber) continue;
      seen.set(key, (seen.get(key) ?? 0) + 1);
    }
    return [...seen]
      .map(([key, count]) => {
        const [pid, sem] = key.split(":");
        const program = programs.find((p) => p.id === pid);
        return {
          value: key,
          label: `${program?.code ?? "—"} · Semester ${sem} (${count} subject${count === 1 ? "" : "s"})`,
          sortKey: `${program?.code ?? ""}${sem.padStart(2, "0")}`,
        };
      })
      .sort((a, b) => a.sortKey.localeCompare(b.sortKey));
  }, [curriculum, programs, programId, semesterNumber]);

  // ---- subject list -------------------------------------------------

  const visibleSubjects = useMemo(() => {
    const q = search.trim().toLowerCase();
    return subjects
      .filter((s) => !q || s.code.toLowerCase().includes(q) || s.title.toLowerCase().includes(q))
      .sort((a, b) => {
        // Whatever is already in the curriculum floats to the top, so the
        // semester reads as a semester rather than as a catalogue with ticks
        // scattered through it.
        const aIn = selection.has(a.id) ? 0 : 1;
        const bIn = selection.has(b.id) ? 0 : 1;
        if (aIn !== bIn) return aIn - bIn;
        return a.code.localeCompare(b.code);
      });
  }, [subjects, search, selection]);

  // ---- mutations ----------------------------------------------------

  function toggleSubject(id: string) {
    const next = new Set(selection);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setDraft(next);
    setResult(null);
    setError(null);
  }

  /** Guarded so a switch cannot silently throw away an unsaved edit. */
  function switchTo(apply: () => void) {
    if (dirty) {
      setPendingSwitch(() => () => {
        setDraft(null);
        setResult(null);
        setError(null);
        apply();
      });
      return;
    }
    setDraft(null);
    setResult(null);
    setError(null);
    apply();
  }

  function copyFrom(key: string) {
    const [pid, sem] = key.split(":");
    const semNumber = Number(sem);
    const next = new Set<string>();
    for (const row of curriculum) {
      if (row.program_id === pid && row.semester_number === semNumber) next.add(row.subject_id);
    }
    setDraft(next);
    setResult(null);
    setError(null);
  }

  async function handleSave() {
    setSaving(true);
    setError(null);
    setResult(null);

    try {
      const res = await fetch("/api/admin/curriculum", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          programId,
          semesterNumber,
          entries: [...selection].map((subject_id) => ({ subject_id })),
        }),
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

      setResult(json.data as CurriculumSaveResult);
      // Drop the draft so the refreshed rows become the baseline again.
      setDraft(null);
      startTransition(() => router.refresh());
    } catch {
      setError("Network error. Please check your connection and try again.");
    } finally {
      setSaving(false);
    }
  }

  // ---- render -------------------------------------------------------

  if (programs.length === 0 || subjects.length === 0) {
    return (
      <EmptyState
        icon={Layers}
        variant="block"
        title={programs.length === 0 ? "No programmes yet" : "No subjects yet"}
        description={
          programs.length === 0
            ? "Create a department and a programme on the Academic page before building a curriculum."
            : "Create some subjects on the first tab, then choose which semester studies them."
        }
      />
    );
  }

  const programLabel = programs.find((p) => p.id === programId)?.code ?? "—";

  return (
    <div className="flex flex-col gap-5">
      {/* ---- what am I editing ---- */}
      <div className="flex flex-col gap-4 rounded-lg border border-border bg-card p-4">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Chooser
            label="Programme"
            value={programId}
            options={programs.map((p) => ({ value: p.id, label: `${p.name} (${p.code})` }))}
            onChange={(next) => switchTo(() => setProgramId(next))}
          />
          <Chooser
            label="Semester"
            value={String(semesterNumber)}
            options={SEMESTERS.map((n) => ({ value: String(n), label: `Semester ${n}` }))}
            onChange={(next) => switchTo(() => setSemesterNumber(Number(next)))}
          />
          <Chooser
            label="Copy from"
            value=""
            placeholder={copySources.length ? "Copy another semester…" : "Nothing to copy yet"}
            options={copySources}
            disabled={copySources.length === 0}
            onChange={(key) => key && copyFrom(key)}
            hint="Replaces the selection below. Nothing is saved until you save."
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
          <Stat label="Subjects" value={totals.count} tone="primary" />
          <Stat label="Credits" value={totals.credits} />
          <span className="ms-auto text-xs text-muted-foreground tabular-nums">
            {affectedSections === 0
              ? "No sections study this semester yet"
              : `${affectedSections} section${affectedSections === 1 ? "" : "s"} currently study this semester`}
          </span>
        </div>
      </div>

      {error && <FormAlert message={error} />}

      {result && !dirty && (
        <p
          role="status"
          className="flex items-start gap-2.5 rounded-lg border border-border bg-muted/40 px-4 py-3 text-sm"
        >
          <Layers className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
          <span className="text-pretty">
            {result.added === 0 && result.removed === 0 && result.updated === 0 ? (
              <>Curriculum saved — nothing had changed.</>
            ) : (
              <>
                Saved. <strong className="font-medium text-foreground">{result.added}</strong>{" "}
                added, <strong className="font-medium text-foreground">{result.removed}</strong>{" "}
                removed. {programLabel} semester {semesterNumber} now teaches{" "}
                {result.core_subjects} {result.core_subjects === 1 ? "subject" : "subjects"} (
                {result.core_credit_hours} credits).
              </>
            )}
          </span>
        </p>
      )}

      {/* ---- the diff, before it is applied ---- */}
      {dirty && (
        <div className="flex flex-col gap-2 rounded-lg border border-border bg-muted/30 px-4 py-3">
          <p className="text-sm font-medium">Pending changes</p>
          <ul className="flex flex-col gap-1 text-sm">
            {diff.added.map((id) => (
              <DiffLine key={`a-${id}`} kind="added" subject={subjectById.get(id)} />
            ))}
            {diff.removed.map((id) => (
              <DiffLine key={`r-${id}`} kind="removed" subject={subjectById.get(id)} />
            ))}
          </ul>
          {diff.removed.length > 0 && affectedSections > 0 && (
            <p className="mt-1 flex items-start gap-2 text-xs text-muted-foreground">
              <TriangleAlert className="mt-px size-3.5 shrink-0" aria-hidden />
              <span className="text-pretty">
                Students already enrolled in a removed subject keep that enrolment — removing it
                here only stops future placements from granting it.
              </span>
            </p>
          )}
        </div>
      )}

      {/* ---- the subjects ---- */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-52 flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search subjects by code or title"
              aria-label="Search subjects"
              className="h-9 w-full ps-9"
            />
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => startTransition(() => router.refresh())}
            disabled={isPending}
            className="gap-2"
          >
            <RefreshCw className={cn("size-4", isPending && "animate-spin")} aria-hidden />
            Refresh
          </Button>
        </div>

        {visibleSubjects.length === 0 ? (
          <EmptyState
            icon={BookOpen}
            variant="block"
            title="No matching subjects"
            description="Try a different code or title."
          />
        ) : (
          <ul className="flex flex-col gap-2">
            {visibleSubjects.map((subject) => {
              const included = selection.has(subject.id);

              return (
                <li key={subject.id}>
                  <div
                    className={cn(
                      "flex flex-wrap items-center gap-3 rounded-lg border p-3 transition-colors",
                      included
                        ? "border-primary/40 bg-primary/5"
                        : "border-border hover:bg-muted/40",
                    )}
                  >
                    {/* The native control, matching CheckboxField elsewhere in
                        the admin forms rather than introducing a second idiom. */}
                    <input
                      type="checkbox"
                      id={`subject-${subject.id}`}
                      checked={included}
                      onChange={() => toggleSubject(subject.id)}
                      className="size-4 shrink-0 accent-primary outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                    />

                    <label
                      htmlFor={`subject-${subject.id}`}
                      className="flex min-w-0 flex-1 cursor-pointer flex-col"
                    >
                      <span className="truncate text-sm font-medium">{subject.title}</span>
                      <span className="truncate font-mono text-xs text-muted-foreground">
                        {subject.code}
                        {subject.credit_hours !== null && ` · ${subject.credit_hours} credits`}
                      </span>
                    </label>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* ---- save ---- */}
      <div className="sticky bottom-0 -mx-1 flex flex-wrap items-center justify-end gap-2 border-t border-border bg-background/95 px-1 py-3 backdrop-blur">
        <span className="me-auto text-xs text-muted-foreground">
          {dirty
            ? `${diff.added.length} added · ${diff.removed.length} removed`
            : "No unsaved changes"}
        </span>
        <Button
          type="button"
          variant="outline"
          size="lg"
          onClick={() => setDraft(null)}
          disabled={!dirty || saving}
        >
          Discard
        </Button>
        <Button
          type="button"
          size="lg"
          onClick={handleSave}
          disabled={!dirty || saving}
          className="gap-2"
        >
          {saving && <Loader2 className="size-4 animate-spin" aria-hidden />}
          Save curriculum
        </Button>
      </div>

      <ConfirmDialog
        open={pendingSwitch !== null}
        onOpenChange={(next) => !next && setPendingSwitch(null)}
        title="Discard unsaved changes?"
        tone="default"
        description={
          <>
            This semester has {diff.added.length + diff.removed.length} unsaved change(s).
            Switching will discard them.
          </>
        }
        confirmLabel="Discard and switch"
        onConfirm={() => {
          pendingSwitch?.();
          setPendingSwitch(null);
        }}
      />
    </div>
  );
}

// ---------------------------------------------------------------------
// Pieces
// ---------------------------------------------------------------------

function Stat({ label, value, tone }: { label: string; value: number; tone?: "primary" }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium",
        tone === "primary" ? "bg-primary/12 text-primary" : "bg-muted text-muted-foreground",
      )}
    >
      {label}
      <span className="tabular-nums">{value}</span>
    </span>
  );
}

function DiffLine({ kind, subject }: { kind: "added" | "removed"; subject?: Subject }) {
  const Icon = kind === "added" ? Plus : Minus;

  return (
    <li className="flex items-center gap-2">
      <Icon
        className={cn("size-3.5 shrink-0", kind === "added" ? "text-primary" : "text-destructive")}
        aria-hidden
      />
      <span className="min-w-0 truncate">
        <span className="font-mono text-xs">{subject?.code ?? "—"}</span>{" "}
        <span className="text-muted-foreground">{subject?.title ?? "Unknown subject"}</span>
      </span>
    </li>
  );
}

/**
 * A labelled Select on the project's own primitive rather than a native one,
 * matching SelectField in components/shared/field.tsx. Not reusing that
 * component directly because these need an optional hint line and a disabled
 * state driven by their own emptiness, which its `emptyHint` contract folds
 * together differently.
 */
function Chooser({
  label,
  value,
  options,
  onChange,
  disabled,
  placeholder,
  hint,
}: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
  disabled?: boolean;
  placeholder?: string;
  hint?: string;
}) {
  const id = `curriculum-${label.toLowerCase().replace(/\s+/g, "-")}`;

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
        <SelectTrigger id={id} disabled={disabled} className="h-9 w-full data-[size=default]:h-9">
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
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}
