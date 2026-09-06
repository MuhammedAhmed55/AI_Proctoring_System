import type { Metadata } from "next";
import { BarChart3 } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Section } from "@/components/shared/section";
import { SystemOverview } from "@/components/shared/system-overview";
import { Award, Target, TrendingDown, TrendingUp } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/services/session.service";
import { teacherService } from "@/lib/services/teacher.service";
import {
  overallPerformance,
  performanceBySection,
  performanceByStudent,
  performanceBySubject,
  performanceByTest,
  type GroupPerformance,
} from "@/lib/services/teacher-analytics";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Reports — ProctorAI Teacher" };

export default async function TeacherReportsPage() {
  const profile = await requireRole("TEACHER");
  const supabase = await createClient();

  const { tests, results } = await teacherService.getOverview(supabase, profile.id);

  const overall = overallPerformance(results);
  const byTest = performanceByTest(tests, results);
  const bySubject = performanceBySubject(results);
  const bySection = performanceBySection(results);
  const byStudent = performanceByStudent(results);

  const hasData = overall.graded > 0;

  return (
    <>
      <PageHeader
        title="Reports"
        description="Performance across your own subjects, sections and tests. Nothing outside your assignments is included."
      />

      {!hasData ? (
        <EmptyState
          icon={BarChart3}
          title="No results to report on yet"
          description="Reports are built from submitted attempts. Once students complete one of your tests, their results appear here."
          variant="block"
        />
      ) : (
        <>
          <Section title="Overall" description={`Across ${overall.graded} graded attempts`}>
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
          </Section>

          <ReportTable
            title="Test performance"
            description="Live and completed tests only"
            rows={byTest}
            firstColumn="Test"
          />

          <div className="grid gap-6 lg:grid-cols-2">
            <ReportTable
              title="Subject performance"
              description="Averaged across your sections"
              rows={bySubject}
              firstColumn="Subject"
              compact
            />
            <ReportTable
              title="Section performance"
              description="Averaged across your subjects"
              rows={bySection}
              firstColumn="Section"
              compact
            />
          </div>

          <ReportTable
            title="Student performance"
            description="Every student who has attempted one of your tests"
            rows={byStudent}
            firstColumn="Student"
          />
        </>
      )}
    </>
  );
}

function ReportTable({
  title,
  description,
  rows,
  firstColumn,
  compact,
}: {
  title: string;
  description: string;
  rows: GroupPerformance[];
  firstColumn: string;
  compact?: boolean;
}) {
  return (
    <Section title={title} description={description}>
      {rows.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
          Nothing to show yet.
        </p>
      ) : (
        <div className="overflow-hidden rounded-lg border border-border bg-card">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/40">
                  <Th>{firstColumn}</Th>
                  <Th className="text-right">Attempts</Th>
                  <Th className="text-right">Average</Th>
                  {!compact && <Th className="hidden text-right sm:table-cell">Highest</Th>}
                  {!compact && <Th className="hidden text-right sm:table-cell">Lowest</Th>}
                  <Th className="text-right">Pass rate</Th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.key} className="border-b border-border last:border-0">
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
                    {!compact && (
                      <td className="hidden px-4 py-3 text-right tabular-nums text-muted-foreground sm:table-cell">
                        {row.highest === null ? "—" : `${row.highest}%`}
                      </td>
                    )}
                    {!compact && (
                      <td className="hidden px-4 py-3 text-right tabular-nums text-muted-foreground sm:table-cell">
                        {row.lowest === null ? "—" : `${row.lowest}%`}
                      </td>
                    )}
                    <td className="px-4 py-3 text-right">
                      <Pct value={row.passRate} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </Section>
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
