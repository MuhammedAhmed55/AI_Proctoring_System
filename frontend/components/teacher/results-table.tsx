"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FileBarChart } from "lucide-react";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DataTable, type Column } from "@/components/shared/data-table";
import { AttemptStatusBadge } from "@/components/teacher/test-status-badge";
import { IdentityCell } from "@/components/shared/user-avatar";
import {
  DECISION_LABELS,
  DECISION_STYLES,
  percentage,
  riskBand,
  type AttemptDecision,
  type ResultRow,
} from "@/lib/types/teacher";
import { cn, formatDateTime } from "@/lib/utils";

/** Base UI treats "" as "no selection", so the all-values option needs a token. */
const ALL = "__all__";

export function ResultsTable({
  results,
  reviews,
  initialTestId,
}: {
  results: ResultRow[];
  /** Decision per attempt id. Empty when none have been reviewed. */
  reviews: Record<string, AttemptDecision>;
  /** Pre-filters when arriving from a test's "View results" action. */
  initialTestId?: string;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [search, setSearch] = useState("");
  const [testId, setTestId] = useState(initialTestId ?? "");

  const testOptions = useMemo(() => {
    const seen = new Map<string, string>();
    for (const row of results) {
      if (row.test && !seen.has(row.test.id)) seen.set(row.test.id, row.test.title);
    }
    return [{ value: ALL, label: "All tests" }, ...[...seen].map(([value, label]) => ({ value, label }))];
  }, [results]);

  const rows = useMemo(() => {
    const term = search.trim().toLowerCase();
    return results.filter((row) => {
      if (testId && row.test?.id !== testId) return false;
      if (!term) return true;
      return (
        (row.student?.full_name ?? "").toLowerCase().includes(term) ||
        (row.student?.email ?? "").toLowerCase().includes(term) ||
        (row.test?.title ?? "").toLowerCase().includes(term)
      );
    });
  }, [results, search, testId]);

  const columns: Column<ResultRow>[] = [
    {
      key: "student",
      header: "Student",
      skeleton: "identity",
      cell: (row) => (
        // Opens the attempt, where the proctoring report lives.
        <Link
          href={`/teacher/results/${row.id}`}
          className="block rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <IdentityCell
            name={row.student?.full_name ?? null}
            email={row.student?.email ?? "—"}
            seed={row.student_id}
          />
        </Link>
      ),
    },
    {
      key: "test",
      header: "Test",
      hideOnMobile: true,
      cell: (row) => (
        <div className="flex min-w-0 flex-col">
          <span className="truncate text-sm font-medium">{row.test?.title ?? "—"}</span>
          <span className="truncate text-xs text-muted-foreground">
            {row.test?.subject?.code ?? "—"} · Section {row.test?.section?.name ?? "—"}
          </span>
        </div>
      ),
    },
    {
      key: "score",
      header: "Score",
      cell: (row) => {
        const pct = percentage(row.score, row.total_marks);
        return (
          <div className="flex flex-col">
            <span
              className={cn(
                "text-sm font-semibold tabular-nums",
                pct !== null && pct < 50 && "text-destructive",
              )}
            >
              {pct === null ? "—" : `${pct}%`}
            </span>
            <span className="text-xs text-muted-foreground tabular-nums">
              {row.score ?? "—"} / {row.total_marks ?? row.test?.total_marks ?? "—"}
            </span>
          </div>
        );
      },
    },
    {
      key: "status",
      header: "Status",
      skeleton: "pill",
      cell: (row) => <AttemptStatusBadge status={row.status} />,
    },
    {
      key: "priority",
      header: "Priority",
      cell: (row) => {
        const tone = riskBand(row.risk_score);
        return (
          <span
            className={cn(
              "inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium whitespace-nowrap",
              tone.className,
            )}
            title="Review priority. Not a measure of whether any rule was broken."
          >
            {tone.label}
            {row.risk_score !== null && ` · ${row.risk_score}`}
          </span>
        );
      },
    },
    {
      key: "decision",
      header: "Decision",
      skeleton: "pill",
      cell: (row) => {
        const decision = reviews[row.id];
        if (!decision) {
          return <span className="text-sm text-muted-foreground">—</span>;
        }
        return (
          <span
            className={cn(
              "inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium whitespace-nowrap",
              DECISION_STYLES[decision],
            )}
          >
            {DECISION_LABELS[decision]}
          </span>
        );
      },
    },
    {
      key: "flags",
      header: "Flags",
      hideOnMobile: true,
      cell: (row) => {
        const total =
          row.tab_violations +
          row.phone_detections +
          row.book_detections +
          row.multiple_face_detections;
        if (total === 0) {
          return <span className="text-sm text-muted-foreground">None</span>;
        }
        return (
          <span
            className={cn(
              "inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium",
              row.flagged
                ? "bg-destructive/12 text-destructive"
                : "bg-amber-500/12 text-amber-700 dark:text-amber-400",
            )}
            title={`${row.tab_violations} tab · ${row.phone_detections} phone · ${row.book_detections} book · ${row.multiple_face_detections} faces`}
          >
            {total}
          </span>
        );
      },
    },
    {
      key: "submitted",
      header: "Submitted",
      hideOnMobile: true,
      cell: (row) => (
        <span className="text-sm whitespace-nowrap text-muted-foreground">
          {formatDateTime(row.submitted_at)}
        </span>
      ),
    },
  ];

  return (
    <DataTable
      columns={columns}
      rows={rows}
      rowKey={(row) => row.id}
      loading={isPending}
      search={search}
      onSearchChange={setSearch}
      searchPlaceholder="Search by student or test..."
      onRefresh={() => startTransition(() => router.refresh())}
      emptyIcon={FileBarChart}
      emptyTitle="No results yet"
      emptyDescription="Attempts appear here once students have taken one of your tests."
      filters={
        <Select
          items={testOptions}
          value={testId === "" ? ALL : testId}
          onValueChange={(next) => setTestId(next === ALL ? "" : ((next as string | null) ?? ""))}
        >
          <SelectTrigger
            aria-label="Filter by test"
            className="h-9 min-w-44 data-[size=default]:h-9"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent align="start" alignItemWithTrigger={false}>
            {testOptions.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      }
    />
  );
}
