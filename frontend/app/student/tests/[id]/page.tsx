import type { Metadata } from "next";
import { cache } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  CalendarClock,
  Camera,
  Clock,
  FileQuestion,
  Maximize,
  Monitor,
  ShieldCheck,
  User,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/shared/page-header";
import { Section } from "@/components/shared/section";
import { TestStatusBadge } from "@/components/teacher/test-status-badge";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/services/session.service";
import { studentService } from "@/lib/services/student.service";
import { testAction } from "@/lib/types/student";
import { formatDateTime, formatUntil } from "@/lib/utils";

/**
 * One read per request, shared by generateMetadata and the page body.
 *
 * React's cache() is what makes naming the test in the <title> free: without
 * it, generating the title would run the same eligibility-scoped query a
 * second time on every page view. Every tab for this route used to read
 * "Test", which is the clearest sign metadata was never looked at.
 */
const loadTest = cache(async (id: string) => {
  await requireRole("STUDENT");
  const supabase = await createClient();
  // getTest resolves from the eligible set, so a test this student cannot sit
  // is simply absent — a guessed id is a 404, not a leak that it exists.
  return studentService.getTest(supabase, id);
});

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const test = await loadTest(id);
  if (!test) return { title: "Test not found · Student" };
  return {
    title: `${test.title} · ${test.subject_code}`,
    description: `Exam details and instructions for ${test.title}.`,
  };
}

export default async function StudentTestPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();

  const test = await loadTest(id);
  if (!test) notFound();

  const config = await studentService.getExamConfig(supabase, id);
  const action = testAction(test);
  const submitted =
    test.attempt_status === "SUBMITTED" || test.attempt_status === "AUTO_SUBMITTED";

  const requirements = [
    config.camera_enabled && { icon: Camera, label: "Camera must stay on" },
    config.fullscreen_enforced && { icon: Maximize, label: "Runs in fullscreen" },
    config.tab_monitoring && { icon: Monitor, label: "Tab switching is recorded" },
    config.phone_detection && { icon: ShieldCheck, label: "Phone detection enabled" },
    config.book_detection && { icon: ShieldCheck, label: "Book detection enabled" },
    config.multiple_face_detection && {
      icon: ShieldCheck,
      label: "Multiple-face detection enabled",
    },
  ].filter((r): r is { icon: typeof Camera; label: string } => Boolean(r));

  return (
    <>
      <Link
        href="/student/tests"
        className="inline-flex w-fit items-center gap-2 rounded-md text-sm text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <ArrowLeft className="size-4" aria-hidden />
        Back to my tests
      </Link>

      <PageHeader
        title={test.title}
        description={`${test.subject_title} (${test.subject_code}) · Section ${test.section_name}`}
        actions={
          <div className="flex items-center gap-3">
            <TestStatusBadge status={test.effective_status} />
            {submitted ? (
              <Button
                nativeButton={false}
                size="lg"
                variant="outline"
                render={<Link href={`/student/results?attempt=${test.attempt_id}`} />}
              >
                View result
              </Button>
            ) : action.enabled ? (
              <Button
                nativeButton={false}
                size="lg"
                render={<Link href={`/student/tests/${test.id}/attempt`} />}
              >
                {action.label}
              </Button>
            ) : (
              <Button size="lg" variant="outline" disabled title={action.reason}>
                {action.label}
              </Button>
            )}
          </div>
        }
      />

      {test.description && (
        <p className="max-w-2xl text-sm text-muted-foreground text-pretty">{test.description}</p>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Details" description="What to expect">
          <dl className="divide-y divide-border rounded-lg border border-border bg-card">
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

          {test.effective_status === "SCHEDULED" && test.scheduled_at && (
            <p className="text-sm text-muted-foreground">
              This test opens {formatUntil(test.scheduled_at)}. You will be able to start it then.
            </p>
          )}
          {submitted && test.attempt_score !== null && (
            <p className="text-sm">
              You scored{" "}
              <span className="font-semibold tabular-nums">
                {test.attempt_score} / {test.total_marks}
              </span>
              .
            </p>
          )}
        </Section>

        <Section title="Before you start" description="How this test is invigilated">
          {requirements.length === 0 ? (
            <p className="rounded-lg border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
              No proctoring requirements for this test.
            </p>
          ) : (
            <ul className="divide-y divide-border rounded-lg border border-border bg-card">
              {requirements.map((req) => (
                <li key={req.label} className="flex items-center gap-3 px-4 py-3 text-sm">
                  <req.icon
                    className="size-4 shrink-0 text-muted-foreground"
                    strokeWidth={1.75}
                    aria-hidden
                  />
                  {req.label}
                </li>
              ))}
            </ul>
          )}
          <p className="text-sm text-muted-foreground text-pretty">
            You have one attempt. The timer runs on the server, so refreshing or closing the tab
            does not pause it, and your answers are saved as you go.
          </p>
        </Section>
      </div>
    </>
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
    <div className="flex items-center justify-between gap-4 px-4 py-3">
      <dt className="flex items-center gap-2 text-sm text-muted-foreground">
        <Icon className="size-4 shrink-0" strokeWidth={1.75} aria-hidden />
        {label}
      </dt>
      <dd className="truncate text-right text-sm font-medium">{value}</dd>
    </div>
  );
}
