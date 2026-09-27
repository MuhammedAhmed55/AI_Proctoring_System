import type { Metadata } from "next";
import Link from "next/link";
import {
  BellRing,
  CalendarClock,
  ClipboardCheck,
  FileBarChart,
  MonitorPlay,
} from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { MetricCard } from "@/components/shared/metric-card";
import { PageHeader } from "@/components/shared/page-header";
import { Section } from "@/components/shared/section";
import { SystemOverview } from "@/components/shared/system-overview";
import { TestCard } from "@/components/student/student-tests";
import { TestStatusBadge } from "@/components/teacher/test-status-badge";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/services/session.service";
import { studentService } from "@/lib/services/student.service";
import { formatWhen } from "@/lib/utils";

export const metadata: Metadata = { title: "Dashboard — ProctorAI Student" };

export default async function StudentDashboardPage() {
  const profile = await requireRole("STUDENT");
  const supabase = await createClient();

  // One read feeds every figure, so the dashboard cannot disagree with the
  // tests and results pages.
  const { tests, notifications, unread, stats } = await studentService.getOverview(supabase);

  const submitted = (status: string | null) =>
    status === "SUBMITTED" || status === "AUTO_SUBMITTED";

  const live = tests.filter(
    (t) => t.effective_status === "LIVE" && !submitted(t.attempt_status),
  );
  const upcoming = tests
    .filter((t) => t.effective_status === "SCHEDULED")
    .sort((a, b) => (a.scheduled_at ?? "").localeCompare(b.scheduled_at ?? ""))
    .slice(0, 3);
  const recent = tests.filter((t) => submitted(t.attempt_status)).slice(0, 5);

  return (
    <>
      <PageHeader
        title={`Hello, ${profile.full_name?.split(" ")[0] ?? "there"}`}
        description="Your exams, results, and anything that needs your attention."
      />

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          label="Live now"
          value={stats.live}
          icon={MonitorPlay}
          highlight={stats.live > 0}
          hint={stats.live > 0 ? "Open for you to sit right now" : "Nothing running at the moment"}
          href="/student/tests"
        />
        <MetricCard
          label="Upcoming"
          value={stats.upcoming}
          icon={CalendarClock}
          hint="Scheduled for your subjects"
          href="/student/tests"
        />
        <MetricCard
          label="Results available"
          value={stats.results}
          icon={FileBarChart}
          hint="Marked and ready to review"
          href="/student/results"
        />
        <MetricCard
          label="Completed"
          value={stats.completed}
          icon={ClipboardCheck}
          hint="Submitted, including auto-submitted"
          href="/student/tests"
        />
      </section>

      {live.length > 0 && (
        <Section title="Live now" description="These are open — start when you are ready">
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {live.map((test) => (
              <TestCard key={test.id} test={test} />
            ))}
          </div>
        </Section>
      )}

      {/* <Section title="At a glance" description="Across every subject you are enrolled in">
        <SystemOverview
          items={[
            { label: "Upcoming", value: stats.upcoming, icon: CalendarClock },
            { label: "Live now", value: stats.live, icon: MonitorPlay },
            { label: "Completed", value: stats.completed, icon: ClipboardCheck },
            { label: "Unread alerts", value: unread, icon: BellRing },
          ]}
        />
      </Section> */}

      <div className="grid gap-6 lg:grid-cols-2">
        <Section
          title="Coming up"
          description="Your next scheduled tests"
          action={
            <Link
              href="/student/tests"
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
              description="When a teacher publishes a test for your subject and section, it appears here."
              variant="block"
            />
          ) : (
            <ul className="flex flex-col divide-y divide-border rounded-lg border border-border">
              {upcoming.map((test) => (
                <li key={test.id}>
                  <Link
                    href={`/student/tests/${test.id}`}
                    className="flex items-center gap-3 px-4 py-3 transition-colors outline-none hover:bg-muted/40 focus-visible:bg-muted/40 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
                  >
                    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="truncate text-sm font-medium">{test.title}</span>
                      <span className="truncate text-xs text-muted-foreground">
                        {test.subject_code} · {test.teacher_name}
                      </span>
                    </div>
                    <TestStatusBadge status={test.effective_status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section
          title="Recent results"
          description="Tests you have completed"
          action={
            <Link
              href="/student/results"
              className="rounded-md text-sm font-medium text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              View all
            </Link>
          }
        >
          {recent.length === 0 ? (
            <EmptyState
              icon={ClipboardCheck}
              title="No completed tests"
              description="Once you submit a test, your result appears here."
              variant="block"
            />
          ) : (
            <ul className="flex flex-col divide-y divide-border rounded-lg border border-border">
              {recent.map((test) => (
                <li key={test.id} className="flex items-center gap-3 px-4 py-3">
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="truncate text-sm font-medium">{test.title}</span>
                    <span className="truncate text-xs text-muted-foreground">
                      {test.subject_code}
                    </span>
                  </div>
                  <span className="shrink-0 text-sm font-semibold tabular-nums">
                    {test.attempt_score === null
                      ? "—"
                      : `${test.attempt_score} / ${test.total_marks}`}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>

      {notifications.length > 0 && (
        <Section
          title="Notifications"
          description={unread > 0 ? `${unread} unread` : "All caught up"}
          action={
            <Link
              href="/student/notifications"
              className="rounded-md text-sm font-medium text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              View all
            </Link>
          }
        >
          <ul className="flex flex-col divide-y divide-border rounded-lg border border-border">
            {notifications.slice(0, 4).map((n) => (
              <li key={n.id} className="flex items-start gap-3 px-4 py-3">
                <span
                  aria-hidden
                  className={
                    n.read_at === null
                      ? "mt-1.5 size-2 shrink-0 rounded-full bg-primary"
                      : "mt-1.5 size-2 shrink-0 rounded-full bg-muted"
                  }
                />
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="truncate text-sm font-medium">{n.title}</span>
                  {n.body && (
                    <span className="truncate text-xs text-muted-foreground">{n.body}</span>
                  )}
                </div>
                <time
                  dateTime={n.created_at}
                  className="shrink-0 text-xs whitespace-nowrap text-muted-foreground"
                >
                  {formatWhen(n.created_at)}
                </time>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </>
  );
}
