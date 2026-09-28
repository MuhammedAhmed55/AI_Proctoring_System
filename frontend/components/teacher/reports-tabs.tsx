"use client";

import { useState } from "react";
import { Award, ChevronLeft, ChevronRight, Target, TrendingDown, TrendingUp } from "lucide-react";

import { Button } from "@/components/ui/button";
import { SegmentedTabPanel, SegmentedTabs } from "@/components/shared/segmented-tabs";
import { SystemOverview } from "@/components/shared/system-overview";
import type { GroupPerformance, PerformanceSummary } from "@/lib/services/teacher-analytics";
import { cn } from "@/lib/utils";

type TabId = "overview" | "tests" | "subjects" | "sections" | "students";

/**
 * The reports page, one report at a time.
 *
 * Every table was previously stacked on a single screen — five of them, two
 * side by side — so the page opened on roughly a hundred numbers with no
 * indication of which mattered. The data, the queries and the calculations are
 * unchanged; this only decides what is on screen at once.
 *
 * Overview is deliberately NOT another table. It answers "how is it going"
 * in four figures; the tables answer "where", and that is a second question.
 */
export function ReportsTabs({
  overall,
  byTest,
  bySubject,
  bySection,
  byStudent,
}: {
  overall: PerformanceSummary;
  byTest: GroupPerformance[];
  bySubject: GroupPerformance[];
  bySection: GroupPerformance[];
  byStudent: GroupPerformance[];
}) {
  const [tab, setTab] = useState<TabId>("overview");

  const TABS = [
    { id: "overview" as const, label: "Overview" },
    { id: "tests" as const, label: "Tests", count: byTest.length },
    { id: "subjects" as const, label: "Subjects", count: bySubject.length },
    { id: "sections" as const, label: "Sections", count: bySection.length },
    { id: "students" as const, label: "Students", count: byStudent.length },
  ];

  return (
    <div className="flex flex-col gap-6">
      <SegmentedTabs tabs={TABS} value={tab} onChange={setTab} aria-label="Report" />

      {/* Keyed on the tab so the panel replays its entrance on every switch.
          Short and small: this fires on each tab press, and anything longer
          reads as lag rather than as a transition. */}
      <div
        key={tab}
        className="motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-bottom-1 motion-safe:duration-200"
      >
        <SegmentedTabPanel id={tab}>
          {tab === "overview" && (
            <div className="flex flex-col gap-3">
              <p className="text-sm text-muted-foreground">
                Across {overall.graded} graded {overall.graded === 1 ? "attempt" : "attempts"}.
              </p>
              <SystemOverview
                items={[
                  { label: "Average score", value: overall.average, icon: Target },
                  { label: "Pass rate", value: overall.passRate, icon: Award },
                  { label: "Highest", value: overall.highest, icon: TrendingUp },
                  { label: "Lowest", value: overall.lowest, icon: TrendingDown },
                ]}
              />
              <p className="text-xs text-muted-foreground">
                Percentages. A pass is 50% or above.
              </p>
            </div>
          )}

          {tab === "tests" && (
            <ReportTable
              description="Live and completed tests only"
              rows={byTest}
              firstColumn="Test"
            />
          )}

          {tab === "subjects" && (
            <ReportTable
              description="Averaged across your sections"
              rows={bySubject}
              firstColumn="Subject"
            />
          )}

          {tab === "sections" && (
            <ReportTable
              description="Averaged across your subjects"
              rows={bySection}
              firstColumn="Section"
            />
          )}

          {tab === "students" && (
            <ReportTable
              description="Every student who has attempted one of your tests"
              rows={byStudent}
              firstColumn="Student"
              // The only list with no natural ceiling: subjects, sections and
              // tests are bounded by what one teacher is assigned, students
              // are not.
              pageSize={15}
            />
          )}
        </SegmentedTabPanel>
      </div>
    </div>
  );
}

function ReportTable({
  description,
  rows,
  firstColumn,
  pageSize,
}: {
  description: string;
  rows: GroupPerformance[];
  firstColumn: string;
  /** Set only where the list can grow without bound. */
  pageSize?: number;
}) {
  const [page, setPage] = useState(1);

  const paged = pageSize !== undefined && rows.length > pageSize;
  const pageCount = paged ? Math.ceil(rows.length / pageSize) : 1;
  const safePage = Math.min(page, pageCount);
  const visible = paged ? rows.slice((safePage - 1) * pageSize, safePage * pageSize) : rows;

  if (rows.length === 0) {
    return (
      <div className="flex flex-col gap-3">
        <p className="text-sm text-muted-foreground">{description}</p>
        <p className="rounded-lg border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
          Nothing to show yet.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted-foreground">{description}</p>

      <div className="overflow-hidden rounded-lg border border-border bg-card">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/40">
                <Th>{firstColumn}</Th>
                <Th className="text-right">Attempts</Th>
                <Th className="text-right">Average</Th>
                <Th className="hidden text-right sm:table-cell">Highest</Th>
                <Th className="hidden text-right sm:table-cell">Lowest</Th>
                <Th className="text-right">Pass rate</Th>
              </tr>
            </thead>
            <tbody>
              {visible.map((row) => (
                <tr
                  key={row.key}
                  className="border-b border-border transition-colors last:border-0 hover:bg-muted/40"
                >
                  <td className="px-4 py-3">
                    <div className="flex min-w-0 flex-col">
                      <span className="truncate font-medium">{row.label}</span>
                      {row.sublabel && (
                        <span className="truncate text-xs text-muted-foreground">
                          {row.sublabel}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums text-muted-foreground">
                    {row.attempts}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Pct value={row.average} />
                  </td>
                  <td className="hidden px-4 py-3 text-right tabular-nums text-muted-foreground sm:table-cell">
                    {row.highest === null ? "—" : `${row.highest}%`}
                  </td>
                  <td className="hidden px-4 py-3 text-right tabular-nums text-muted-foreground sm:table-cell">
                    {row.lowest === null ? "—" : `${row.lowest}%`}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Pct value={row.passRate} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {paged && (
          <div className="flex items-center justify-between gap-3 border-t border-border px-4 py-3">
            <p className="text-xs text-muted-foreground">
              Showing{" "}
              <span className="font-medium text-foreground">
                {(safePage - 1) * pageSize + 1}–{Math.min(safePage * pageSize, rows.length)}
              </span>{" "}
              of <span className="font-medium text-foreground">{rows.length}</span>
            </p>
            <nav aria-label="Pagination" className="flex items-center gap-1">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setPage(safePage - 1)}
                disabled={safePage <= 1}
                aria-label="Previous page"
                className="gap-1"
              >
                <ChevronLeft className="size-4" aria-hidden />
                <span className="hidden sm:inline">Previous</span>
              </Button>
              <span className="px-2 text-xs text-muted-foreground tabular-nums">
                {safePage} / {pageCount}
              </span>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setPage(safePage + 1)}
                disabled={safePage >= pageCount}
                aria-label="Next page"
                className="gap-1"
              >
                <span className="hidden sm:inline">Next</span>
                <ChevronRight className="size-4" aria-hidden />
              </Button>
            </nav>
          </div>
        )}
      </div>
    </div>
  );
}

function Pct({ value }: { value: number | null }) {
  if (value === null) return <span className="text-muted-foreground">—</span>;
  return (
    <span
      className={cn(
        "font-semibold tabular-nums",
        value < 50 && "text-destructive",
        value >= 80 && "text-emerald-700 dark:text-emerald-400",
      )}
    >
      {value}%
    </span>
  );
}

function Th({ children, className }: { children?: React.ReactNode; className?: string }) {
  return (
    <th
      scope="col"
      className={cn(
        "px-4 py-2.5 text-left text-xs font-medium tracking-wide text-muted-foreground uppercase",
        className,
      )}
    >
      {children}
    </th>
  );
}
