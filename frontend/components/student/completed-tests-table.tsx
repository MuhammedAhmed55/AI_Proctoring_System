"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ClipboardCheck } from "lucide-react";

import { DataTable, type Column } from "@/components/shared/data-table";
import type { StudentTest } from "@/lib/types/student";
import { cn, formatDateTime } from "@/lib/utils";

/**
 * Completed tests, as a record rather than a set of cards.
 *
 * Score is the column a student actually came for, so it is right-aligned and
 * tabular — a column of figures on a shared decimal is comparable at a glance,
 * which is the entire reason this is a table and not three cards per row.
 *
 * A score of null is not zero. An attempt can be submitted and not yet marked,
 * and rendering that as "0" would tell a student they failed something nobody
 * has looked at. It shows as "Awaiting marking".
 */
export function CompletedTestsTable({ tests }: { tests: StudentTest[] }) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [search, setSearch] = useState("");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const base = q
      ? tests.filter(
          (t) =>
            t.title.toLowerCase().includes(q) ||
            t.subject_code.toLowerCase().includes(q) ||
            t.subject_title.toLowerCase().includes(q),
        )
      : tests;

    // Newest first: the test someone just sat is the one they are looking for.
    return [...base].sort((a, b) => {
      const at = a.scheduled_at ? Date.parse(a.scheduled_at) : 0;
      const bt = b.scheduled_at ? Date.parse(b.scheduled_at) : 0;
      return bt - at;
    });
  }, [tests, search]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, pageCount);
  const visible = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  const columns: Column<StudentTest>[] = [
    {
      key: "test",
      header: "Test",
      skeleton: "text",
      cell: (test) => (
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="truncate font-medium">{test.title}</span>
          <span className="truncate text-xs text-muted-foreground">
            <span className="font-mono">{test.subject_code}</span> · Section {test.section_name}
          </span>
        </div>
      ),
    },
    {
      key: "submitted",
      header: "Date",
      hideOnMobile: true,
      skeleton: "text",
      cell: (test) => (
        <span className="text-sm whitespace-nowrap text-muted-foreground">
          {test.scheduled_at ? formatDateTime(test.scheduled_at) : "—"}
        </span>
      ),
    },
    {
      key: "score",
      header: "Score",
      className: "w-40 text-right",
      skeleton: "text",
      cell: (test) =>
        test.attempt_score === null ? (
          <span className="text-xs text-muted-foreground">Awaiting marking</span>
        ) : (
          <span className="tabular-nums">
            <span className="font-semibold">{test.attempt_score}</span>
            <span className="text-muted-foreground"> / {test.total_marks}</span>
          </span>
        ),
    },
    {
      key: "actions",
      header: "",
      className: "w-24 text-right",
      skeleton: "actions",
      cell: (test) =>
        test.attempt_id ? (
          <Link
            href={`/student/results?attempt=${test.attempt_id}`}
            className={cn(
              "rounded-md text-sm font-medium text-primary underline-offset-4",
              "outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50",
            )}
          >
            Review
          </Link>
        ) : null,
    },
  ];

  return (
    <DataTable
      columns={columns}
      rows={visible}
      rowKey={(test) => test.id}
      total={filtered.length}
      page={safePage}
      pageSize={pageSize}
      onPageChange={setPage}
      onPageSizeChange={(size) => {
        setPageSize(size);
        setPage(1);
      }}
      search={search}
      onSearchChange={(value) => {
        setSearch(value);
        setPage(1);
      }}
      searchPlaceholder="Search completed tests..."
      emptyIcon={ClipboardCheck}
      emptyTitle={search ? "No completed tests match that search" : "No completed tests"}
      emptyDescription={
        search
          ? "Try a different test name or subject code."
          : "Tests you have submitted will be listed here with your score."
      }
    />
  );
}
