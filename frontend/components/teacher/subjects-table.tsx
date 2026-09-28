"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { BookOpen } from "lucide-react";

import { DataTable, type Column } from "@/components/shared/data-table";
import { cn } from "@/lib/utils";

export interface TeacherSubjectRow {
  subjectId: string;
  code: string;
  title: string;
  sections: { id: string; name: string }[];
  studentCount: number;
  activeTests: number;
}

/**
 * The teacher's assigned subjects, as a table.
 *
 * This replaced a card grid. Cards are the right shape when each item is
 * mostly prose and you browse them; these rows are four numbers and a code,
 * which is a table by nature — a card grid made the reader scan diagonally to
 * compare two subjects' student counts, where a column compares them for free.
 *
 * Paging and search run on the client because the page already loads every
 * assignment this teacher has in order to group them. Asking the server again
 * for a slice of a list that is already in memory would add a round trip and
 * remove nothing.
 */
export function TeacherSubjectsTable({ rows }: { rows: TeacherSubjectRow[] }) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [search, setSearch] = useState("");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (row) =>
        row.title.toLowerCase().includes(q) ||
        row.code.toLowerCase().includes(q) ||
        row.sections.some((s) => s.name.toLowerCase().includes(q)),
    );
  }, [rows, search]);

  // Clamped rather than reset: filtering down to fewer pages should land on the
  // last real page, not silently show an empty one.
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, pageCount);
  const visible = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  const columns: Column<TeacherSubjectRow>[] = [
    {
      key: "subject",
      header: "Subject",
      skeleton: "text",
      cell: (row) => (
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="truncate font-medium">{row.title}</span>
          <span className="font-mono text-xs text-muted-foreground">{row.code}</span>
        </div>
      ),
    },
    {
      key: "sections",
      header: "Sections",
      hideOnMobile: true,
      skeleton: "pill",
      cell: (row) => (
        <div className="flex flex-wrap gap-1.5">
          {row.sections.map((section) => (
            <Link
              key={section.id}
              href={`/teacher/sections/${section.id}`}
              className="rounded-full border border-border px-2.5 py-0.5 text-xs whitespace-nowrap transition-colors outline-none hover:border-primary/40 hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              {section.name}
            </Link>
          ))}
        </div>
      ),
    },
    {
      key: "students",
      header: "Students",
      className: "w-24 text-right",
      skeleton: "text",
      cell: (row) => <span className="tabular-nums">{row.studentCount}</span>,
    },
    {
      key: "active",
      header: "Active tests",
      className: "w-28 text-right",
      skeleton: "text",
      cell: (row) => (
        <span className={cn("tabular-nums", row.activeTests > 0 && "font-medium text-primary")}>
          {row.activeTests}
        </span>
      ),
    },
    {
      key: "actions",
      header: "",
      className: "w-28 text-right",
      skeleton: "actions",
      cell: (row) => (
        <Link
          href={`/teacher/tests?subject=${row.subjectId}`}
          className="rounded-md text-sm font-medium text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          View tests
        </Link>
      ),
    },
  ];

  return (
    <DataTable
      columns={columns}
      rows={visible}
      rowKey={(row) => row.subjectId}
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
      searchPlaceholder="Search subjects..."
      emptyIcon={BookOpen}
      emptyTitle={search ? "No subjects match that search" : "No subjects assigned yet"}
      emptyDescription={
        search
          ? "Try a different subject name, code or section."
          : "An administrator assigns subjects and sections to teachers. Once that happens, they appear here."
      }
    />
  );
}
