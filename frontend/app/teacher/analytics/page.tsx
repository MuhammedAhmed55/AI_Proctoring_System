import type { Metadata } from "next";
import { LineChart } from "lucide-react";

import { BarList, ColumnChart, ProgressRing } from "@/components/shared/charts";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Section } from "@/components/shared/section";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/services/session.service";
import { teacherService } from "@/lib/services/teacher.service";
import {
  overallPerformance,
  performanceBySection,
  performanceBySubject,
  performanceByTest,
  scoreDistribution,
} from "@/lib/services/teacher-analytics";
import { effectiveTestStatus } from "@/lib/types/teacher";

export const metadata: Metadata = { title: "Analytics — ProctorAI Teacher" };

export default async function TeacherAnalyticsPage() {
  const profile = await requireRole("TEACHER");
  const supabase = await createClient();

  const { tests, results } = await teacherService.getOverview(supabase, profile.id);

  const overall = overallPerformance(results);
  const distribution = scoreDistribution(results);
  const bySubject = performanceBySubject(results);
  const bySection = performanceBySection(results);
  const byTest = performanceByTest(tests, results);

  // Completion is submitted attempts against attempts started — the eligible
  // roster is per test and is not fetched here, so this is the honest
  // denominator rather than an invented one.
  const started = results.length;
  const submitted = results.filter((r) => r.submitted_at !== null).length;
  const completionRate = started > 0 ? Math.round((submitted / started) * 100) : null;

  const now = new Date();
  const runnableTests = tests.filter((t) =>
    ["LIVE", "COMPLETED"].includes(effectiveTestStatus(t, now)),
  ).length;

  const hasData = overall.graded > 0;

  return (
    <>
      <PageHeader
        title="Analytics"
        description="Every figure is calculated from real attempts on your own tests."
      />

      {!hasData ? (
        <EmptyState
          icon={LineChart}
          title="No data to analyse yet"
          description={
            runnableTests === 0
              ? "Publish a test and let students sit it — analytics appear once there are attempts to measure."
              : "Your tests have run but nothing has been graded yet. Analytics appear as attempts are submitted."
          }
          variant="block"
        />
      ) : (
        <>
          <Section
            title="At a glance"
            description={`Based on ${overall.graded} graded ${overall.graded === 1 ? "attempt" : "attempts"}`}
          >
            <div className="grid gap-4 rounded-lg border border-border bg-card p-6 sm:grid-cols-3">
              <ProgressRing
                value={overall.average}
                label="Average score"
                caption="Across all attempts"
                tone={1}
              />
              <ProgressRing
                value={overall.passRate}
                label="Pass rate"
                caption="50% or above"
                tone={2}
              />
              <ProgressRing
                value={completionRate}
                label="Completion rate"
                caption={`${submitted} of ${started} attempts submitted`}
                tone={3}
              />
            </div>
          </Section>

          <div className="grid gap-6 lg:grid-cols-2">
            <Section
              title="Score distribution"
              description="How marks are spread across your students"
            >
              <div className="rounded-lg border border-border bg-card p-5">
                <ColumnChart data={distribution} />
              </div>
            </Section>

            <Section title="Subject performance" description="Average score per subject">
              <div className="rounded-lg border border-border bg-card p-5">
                <BarList
                  max={100}
                  unit="%"
                  emptyLabel="No graded attempts yet."
                  data={bySubject.map((row, i) => ({
                    label: row.label,
                    value: row.average ?? 0,
                    tone: ((i % 5) + 1) as 1 | 2 | 3 | 4 | 5,
                    hint: `· ${row.attempts} ${row.attempts === 1 ? "attempt" : "attempts"}`,
                  }))}
                />
              </div>
            </Section>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Section title="Section performance" description="Average score per class group">
              <div className="rounded-lg border border-border bg-card p-5">
                <BarList
                  max={100}
                  unit="%"
                  emptyLabel="No graded attempts yet."
                  data={bySection.map((row, i) => ({
                    label: row.label,
                    value: row.average ?? 0,
                    tone: ((i % 5) + 1) as 1 | 2 | 3 | 4 | 5,
                    hint: `· ${row.attempts} ${row.attempts === 1 ? "attempt" : "attempts"}`,
                  }))}
                />
              </div>
            </Section>

            <Section title="Test performance" description="Average score per test">
              <div className="rounded-lg border border-border bg-card p-5">
                <BarList
                  max={100}
                  unit="%"
                  emptyLabel="No completed tests yet."
                  data={byTest.slice(0, 8).map((row, i) => ({
                    label: row.label,
                    value: row.average ?? 0,
                    tone: ((i % 5) + 1) as 1 | 2 | 3 | 4 | 5,
                    hint: `· ${row.attempts} ${row.attempts === 1 ? "attempt" : "attempts"}`,
                  }))}
                />
              </div>
            </Section>
          </div>
        </>
      )}
    </>
  );
}
