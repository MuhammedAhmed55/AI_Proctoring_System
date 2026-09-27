import type { Metadata } from "next";
import Link from "next/link";
import {
  BookOpen,
  CalendarClock,
  ClipboardList,
  FileEdit,
  Layers,
  MonitorPlay,
  Plus,
  Users,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { MetricCard } from "@/components/shared/metric-card";
import { PageHeader } from "@/components/shared/page-header";
import { Section } from "@/components/shared/section";
import { SystemOverview } from "@/components/shared/system-overview";
import { TestStatusBadge } from "@/components/teacher/test-status-badge";
import { IdentityCell } from "@/components/shared/user-avatar";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/services/session.service";
import { teacherService } from "@/lib/services/teacher.service";
import { effectiveTestStatus, percentage } from "@/lib/types/teacher";
import { formatDateTime, formatUntil, formatWhen } from "@/lib/utils";

export const metadata: Metadata = { title: "Dashboard — ProctorAI Teacher" };

export default async function TeacherDashboardPage() {
  const profile = await requireRole("TEACHER");
  const supabase = await createClient();

  // One read feeds every figure on the page, so the numbers cannot disagree
  // with each other or with the Reports and Analytics pages.
  const { assignments, tests, results, stats } = await teacherService.getOverview(
    supabase,
    profile.id,
  );

  const now = new Date();
  const upcoming = tests
    .filter((t) => ["SCHEDULED", "LIVE"].includes(effectiveTestStatus(t, now)))
    .sort((a, b) => (a.scheduled_at ?? "").localeCompare(b.scheduled_at ?? ""))
    .slice(0, 5);

  const recentResults = results.filter((r) => r.submitted_at !== null).slice(0, 5);

  return (
    <>
      <PageHeader
        title={`Welcome back, ${profile.full_name?.split(" ")[0] ?? "Teacher"}`}
        description="Your teaching load, upcoming assessments, and how students are performing."
        actions={
          <Button
            nativeButton={false}
            size="lg"
            render={<Link href="/teacher/tests/create" />}
            className="gap-1.5"
          >
            <Plus className="size-4" aria-hidden />
            New test
          </Button>
        }
      />

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          label="Assigned subjects"
          value={stats.subjects}
          icon={BookOpen}
          hint="Assigned to you by an administrator"
          href="/teacher/subjects"
        />
        <MetricCard
          label="Assigned sections"
          value={stats.sections}
          icon={Layers}
          hint="Class groups you teach"
          href="/teacher/sections"
        />
        <MetricCard
          label="Students"
          value={stats.students}
          icon={Users}
          hint="Enrolled across your subjects and sections"
          href="/teacher/sections"
        />
        <MetricCard
          label="Live now"
          value={stats.live}
          icon={MonitorPlay}
          highlight={stats.live > 0}
          hint={
            stats.live > 0
              ? "Running right now across your sections"
              : "Nothing running at the moment"
          }
          href="/teacher/tests"
        />
      </section>

      {/* <Section title="Assessments" description="Across every subject you teach">
        <SystemOverview
          items={[
            { label: "Drafts", value: stats.drafts, icon: FileEdit },
            { label: "Upcoming", value: stats.upcoming, icon: CalendarClock },
            { label: "Live now", value: stats.live, icon: MonitorPlay },
            { label: "Completed", value: stats.completed, icon: ClipboardList },
          ]}
        />
      </Section> */}

      <div className="grid gap-6 lg:grid-cols-2">
        <Section
          title="Upcoming and live"
          description="Your next assessments"
          action={
            <Link
              href="/teacher/tests"
              className="rounded-md text-sm font-medium text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              View all
            </Link>
          }
        >
          {upcoming.length === 0 ? (
            <EmptyState
              icon={CalendarClock}
              title="No upcoming tests"
              description={
                assignments.length === 0
                  ? "Once an administrator assigns you a subject and section, you can schedule a test."
                  : "Schedule a test and it will appear here."
              }
              variant="block"
              action={
                assignments.length > 0 ? (
                  <Button
                    nativeButton={false}
                    size="lg"
                    render={<Link href="/teacher/tests/create" />}
                    className="gap-1.5"
                  >
                    <Plus className="size-4" aria-hidden />
                    New test
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <ul className="flex flex-col divide-y divide-border rounded-lg border border-border">
              {upcoming.map((test) => (
                <li key={test.id}>
                  <Link
                    href={`/teacher/tests/${test.id}`}
                    className="flex items-center gap-3 px-4 py-3 transition-colors outline-none hover:bg-muted/40 focus-visible:bg-muted/40 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
                  >
                    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="truncate text-sm font-medium">{test.title}</span>
                      <span className="truncate text-xs text-muted-foreground">
                        {test.subject?.code ?? "—"} · Section {test.section?.name ?? "—"}
                      </span>
                    </div>
                    <TestStatusBadge status={effectiveTestStatus(test, now)} />
                    <span className="hidden w-16 shrink-0 text-right text-xs whitespace-nowrap text-muted-foreground sm:block">
                      {test.scheduled_at ? formatUntil(test.scheduled_at) : "—"}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section
          title="Recent submissions"
          description="Latest completed attempts"
          action={
            <Link
              href="/teacher/results"
              className="rounded-md text-sm font-medium text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              View all
            </Link>
          }
        >
          {recentResults.length === 0 ? (
            <EmptyState
              icon={ClipboardList}
              title="No results yet"
              description="Once students submit a test, their attempts appear here."
              variant="block"
            />
          ) : (
            <ul className="flex flex-col divide-y divide-border rounded-lg border border-border">
              {recentResults.map((result) => {
                const pct = percentage(result.score, result.total_marks);
                return (
                  <li key={result.id} className="flex items-center gap-3 px-4 py-3">
                    <div className="min-w-0 flex-1">
                      <IdentityCell
                        name={result.student?.full_name ?? null}
                        email={result.student?.email ?? "—"}
                        seed={result.student_id}
                      />
                    </div>
                    <span className="hidden max-w-[10rem] truncate text-xs text-muted-foreground md:block">
                      {result.test?.title ?? "—"}
                    </span>
                    <span className="shrink-0 text-sm font-semibold tabular-nums">
                      {pct === null ? "—" : `${pct}%`}
                    </span>
                    <time
                      dateTime={result.submitted_at ?? undefined}
                      title={formatDateTime(result.submitted_at)}
                      className="hidden w-16 shrink-0 text-right text-xs text-muted-foreground sm:block"
                    >
                      {result.submitted_at ? formatWhen(result.submitted_at) : "—"}
                    </time>
                  </li>
                );
              })}
            </ul>
          )}
        </Section>
      </div>
    </>
  );
}
