import type { Metadata } from "next";
import Link from "next/link";
import {
  BookOpen,
  Building2,
  ClipboardCheck,
  ClipboardList,
  GraduationCap,
  Layers,
  MonitorPlay,
  UserCheck,
  Users,
} from "lucide-react";

import { createClient } from "@/lib/supabase/server";
import { adminService } from "@/lib/services/admin.service";
import { ActivityList } from "@/components/admin/activity-list";
import { MetricCard } from "@/components/admin/metric-card";
import { PageHeader } from "@/components/admin/page-header";
import { RecentUsers } from "@/components/admin/recent-users";
import { Section } from "@/components/admin/section";
import { SystemOverview } from "@/components/admin/system-overview";
import type { Profile } from "@/lib/types/auth";

export const metadata: Metadata = { title: "Dashboard — ProctorAI Admin" };

export default async function AdminDashboardPage() {
  const supabase = await createClient();

  const [stats, activity, recentUsers, approvedUsers, assignmentCount] = await Promise.all([
    adminService.getStats(supabase),
    adminService.listAuditLogs(supabase, 6, 0),
    adminService.listUsers(supabase, { pageSize: 5 }),
    // pageSize 1: we only want the total, not the rows.
    adminService.listUsers(supabase, { status: "APPROVED", pageSize: 1 }),
    adminService.countResource(supabase, "teacher_assignments"),
  ]);

  const pending = stats.pending_approvals;

  return (
    <>
      <PageHeader
        title="Dashboard"
        description="Platform overview and the most recent administrative activity."
      />

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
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
      </section>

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

      <Section title="System overview" description="Academic structure and platform totals">
        <SystemOverview
          items={[
            { label: "Students", value: stats.total_students, icon: GraduationCap },
            { label: "Teachers", value: stats.total_teachers, icon: Users },
            { label: "Pending approvals", value: pending, icon: ClipboardCheck },
            { label: "Departments", value: stats.total_departments, icon: Building2 },
            { label: "Subjects", value: stats.total_subjects, icon: BookOpen },
            { label: "Sections", value: stats.total_sections, icon: Layers },
            { label: "Teaching assignments", value: assignmentCount, icon: ClipboardList },
            {
              label: "Active exams",
              value: stats.active_exams,
              icon: MonitorPlay,
              note: "Available with the Exams module",
            },
          ]}
        />
      </Section>
    </>
  );
}
