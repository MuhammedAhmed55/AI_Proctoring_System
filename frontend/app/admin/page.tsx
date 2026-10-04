import type { Metadata } from "next";
import Link from "next/link";
import {
  Building2,
  ClipboardList,
  GraduationCap,
  Layers,
  Radio,
  TriangleAlert,
  UserCheck,
  Users,
} from "lucide-react";

import { createClient } from "@/lib/supabase/server";
import { adminService } from "@/lib/services/admin.service";
import { ActivityList } from "@/components/admin/activity-list";
import { MetricCard } from "@/components/shared/metric-card";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/shared/page-header";
import { RecentUsers } from "@/components/admin/recent-users";
import { Section } from "@/components/shared/section";
import { SystemOverview } from "@/components/shared/system-overview";
import type { Profile } from "@/lib/types/auth";

export const metadata: Metadata = { title: "Dashboard — ProctorAI Admin" };

export default async function AdminDashboardPage() {
  const supabase = await createClient();

  const [stats, activity, recentUsers, approvedUsers] = await Promise.all([
    adminService.getStats(supabase),
    adminService.listAuditLogs(supabase, 6, 0),
    adminService.listUsers(supabase, { pageSize: 5 }),
    // pageSize 1: we only want the total, not the rows.
    adminService.listUsers(supabase, { status: "APPROVED", pageSize: 1 }),
  ]);

  const pending = stats.pending_approvals;
  // Students who cannot see their exams because their placement is incomplete.
  // Rendered only when there are any — a permanent "0 problems" card is noise,
  // and the dashboard's three headline metrics are the steady state.
  const enrollmentIssues = stats.enrollment_issues ?? 0;

  return (
    <>
      <PageHeader
        title="Dashboard"
        description="Platform overview and the most recent administrative activity."
      />

      {/* Column count follows the card count, so the fourth card joins the
          row instead of wrapping onto a line of its own - and the three-card
          steady state still fills the width rather than leaving a hole. */}
      <section
        className={cn(
          "grid gap-4 sm:grid-cols-2",
          enrollmentIssues > 0 ? "lg:grid-cols-4" : "lg:grid-cols-3",
        )}
      >
        <MetricCard
          label="Total students"
          value={stats.total_students}
          icon={GraduationCap}
          hint="Approved student accounts"
          href="/admin/users?role=STUDENT&status=APPROVED"
        />
        <MetricCard
          label="Total teachers"
          value={stats.total_teachers}
          icon={Users}
          hint="Approved teacher accounts"
          href="/admin/users?role=TEACHER&status=APPROVED"
        />
        <MetricCard
          label="Active users"
          value={approvedUsers.total}
          icon={UserCheck}
          highlight={pending > 0}
          hint={
            pending > 0
              ? `${pending} ${pending === 1 ? "application" : "applications"} awaiting approval`
              : "No applications awaiting approval"
          }
          href={pending > 0 ? "/admin/users?status=PENDING_APPROVAL" : "/admin/users?status=APPROVED"}
        />
        {enrollmentIssues > 0 && (
          <MetricCard
            label="Students needing attention"
            value={enrollmentIssues}
            icon={TriangleAlert}
            highlight
            hint="Incomplete or contradictory placement — they cannot see their exams"
            href="/admin/assignments?tab=subjects"
          />
        )}
      </section>

      {/* admin_dashboard_stats() has always returned these six figures and the
          dashboard has always thrown them away, so an administrator had to
          open three separate pages to answer "how big is this deployment".
          They are a figure grid rather than cards on purpose: they are
          reference numbers, and giving each one a card would put the size of
          the department list on a level with the approvals queue. */}
      <Section
        title="Platform"
        description="What this deployment currently holds"
        action={
          <Link
            href="/admin/academic"
            className="rounded-md text-sm font-medium text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            Manage
          </Link>
        }
      >
        <SystemOverview
          // Five figures. Five is prime, so the only counts that leave no
          // half-empty row are one and five: stacked on a phone, a single row
          // of five from tablet up.
          className="grid-cols-1 sm:grid-cols-5 lg:grid-cols-5"
          items={[
            { label: "Departments", value: stats.total_departments, icon: Building2 },
            { label: "Sections", value: stats.total_sections, icon: Layers },
            { label: "Subjects", value: stats.total_subjects, icon: ClipboardList },
            {
              label: "Tests",
              value: stats.total_tests,
              icon: ClipboardList,
              // null and 0 mean different things here: null is "this figure
              // could not be read", 0 is "no test has been created". Showing
              // a dash for the first is the honest rendering.
              note: stats.total_tests === null ? "Not reported" : undefined,
            },
            {
              label: "Live exams",
              value: stats.active_exams,
              icon: Radio,
              note:
                stats.active_exams === null
                  ? "Not reported"
                  : stats.active_exams > 0
                    ? "Running right now"
                    : undefined,
            },
          ]}
        />
      </Section>

      <div className="grid gap-6 lg:grid-cols-2">
        <Section
          title="Recent activity"
          description="Approvals, role changes, and academic edits"
          action={
            <Link
              href="/admin/audit-logs"
              className="rounded-md text-sm font-medium text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              View all
            </Link>
          }
        >
          <ActivityList rows={activity.rows} />
        </Section>

        <Section
          title="Recent users"
          description="Newest registrations"
          action={
            <Link
              href="/admin/users"
              className="rounded-md text-sm font-medium text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              View all
            </Link>
          }
        >
          <RecentUsers rows={recentUsers.rows as Profile[]} />
        </Section>
      </div>
    </>
  );
}
