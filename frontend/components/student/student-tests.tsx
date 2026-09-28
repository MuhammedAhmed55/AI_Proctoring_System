"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { CalendarClock, Clock, FileQuestion, User } from "lucide-react";

import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { SegmentedTabPanel, SegmentedTabs } from "@/components/shared/segmented-tabs";
import { CompletedTestsTable } from "@/components/student/completed-tests-table";
import { TestStatusBadge } from "@/components/teacher/test-status-badge";
import { testAction, type StudentTest } from "@/lib/types/student";
import { formatDateTime, formatUntil } from "@/lib/utils";

type TabId = "upcoming" | "live" | "completed";

/**
 * The student's tests, grouped the way the navigation describes them.
 * Deliberately built from the same SegmentedTabs + card language as the rest of
 * the product rather than a student-specific layout.
 */
export function StudentTests({
  tests,
  initialTab = "upcoming",
}: {
  tests: StudentTest[];
  initialTab?: TabId;
}) {
  const [tab, setTab] = useState<TabId>(initialTab);

  const groups = useMemo(() => {
    const done = (t: StudentTest) =>
      t.attempt_status === "SUBMITTED" || t.attempt_status === "AUTO_SUBMITTED";

    return {
      // A submitted test moves out of Live even while its window is open —
      // there is nothing left for the student to do there.
      upcoming: tests.filter((t) => t.effective_status === "SCHEDULED"),
      live: tests.filter((t) => t.effective_status === "LIVE" && !done(t)),
      completed: tests.filter((t) => done(t) || t.effective_status === "COMPLETED"),
    } satisfies Record<TabId, StudentTest[]>;
  }, [tests]);

  const TABS = [
    { id: "upcoming" as const, label: "Upcoming", count: groups.upcoming.length },
    { id: "live" as const, label: "Live", count: groups.live.length },
    { id: "completed" as const, label: "Completed", count: groups.completed.length },
  ];

  const empty: Record<TabId, { title: string; description: string }> = {
    upcoming: {
      title: "No upcoming tests",
      description: "When a teacher publishes a test for your subject and section, it appears here.",
    },
    live: {
      title: "No live tests",
      description: "A test appears here during the window it is open for.",
    },
    completed: {
      title: "No completed tests",
      description: "Tests you have submitted will be listed here with your score.",
    },
  };

  const rows = groups[tab];

  return (
    <div className="flex flex-col gap-5">
      <SegmentedTabs tabs={TABS} value={tab} onChange={setTab} aria-label="Test status" />

      <SegmentedTabPanel id={tab}>
        {/*
          Completed tests are a table; upcoming and live stay as cards.
          
          The split is not cosmetic. An upcoming or live test is a thing to
          act on - the card exists to carry "Start now" and how long is left,
          and there are rarely more than a handful. A completed test is a
          record: a date, a score, nothing to do. Records are read down a
          column and compared, they accumulate over a term, and they are what
          pagination is for.
        */}
        {tab === "completed" ? (
          <CompletedTestsTable tests={rows} />
        ) : rows.length === 0 ? (
          <EmptyState
            icon={CalendarClock}
            title={empty[tab].title}
            description={empty[tab].description}
            variant="block"
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {rows.map((test) => (
              <TestCard key={test.id} test={test} />
            ))}
          </div>
        )}
      </SegmentedTabPanel>
    </div>
  );
}

export function TestCard({ test }: { test: StudentTest }) {
  const action = testAction(test);
  const submitted =
    test.attempt_status === "SUBMITTED" || test.attempt_status === "AUTO_SUBMITTED";

  return (
    <article className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h3 className="truncate font-medium">{test.title}</h3>
          <p className="truncate text-xs text-muted-foreground">
            <span className="font-mono">{test.subject_code}</span> · {test.subject_title}
          </p>
        </div>
        <TestStatusBadge status={test.effective_status} />
      </div>

      <dl className="flex flex-col gap-2 border-y border-border py-3 text-sm">
        <Row icon={User} label="Teacher" value={test.teacher_name} />
        <Row
          icon={CalendarClock}
          label="Starts"
          value={test.scheduled_at ? formatDateTime(test.scheduled_at) : "Not scheduled"}
        />
        <Row
          icon={Clock}
          label="Duration"
          value={test.duration_minutes ? `${test.duration_minutes} minutes` : "Not set"}
        />
        <Row
          icon={FileQuestion}
          label="Questions"
          value={`${test.question_count} · ${test.total_marks} marks`}
        />
      </dl>

      {submitted && test.attempt_score !== null ? (
        <p className="text-sm">
          Your score:{" "}
          <span className="font-semibold tabular-nums">
            {test.attempt_score} / {test.total_marks}
          </span>
        </p>
      ) : test.effective_status === "SCHEDULED" && test.scheduled_at ? (
        <p className="text-sm text-muted-foreground">Opens {formatUntil(test.scheduled_at)}</p>
      ) : null}

      <div className="flex items-center justify-between gap-3">
        {action.enabled ? (
          <Button
            nativeButton={false}
            size="lg"
            variant={test.effective_status === "LIVE" && !submitted ? "default" : "outline"}
            render={<Link href={`/student/tests/${test.id}`} />}
          >
            {action.label}
          </Button>
        ) : (
          <Button size="lg" variant="outline" disabled title={action.reason}>
            {action.label}
          </Button>
        )}
        {!action.enabled && action.reason && (
          <span className="text-xs text-muted-foreground text-pretty">{action.reason}</span>
        )}
      </div>
    </article>
  );
}

function Row({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof Clock;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="flex items-center gap-2 text-muted-foreground">
        <Icon className="size-3.5 shrink-0" strokeWidth={1.75} aria-hidden />
        {label}
      </dt>
      <dd className="truncate text-right font-medium">{value}</dd>
    </div>
  );
}
