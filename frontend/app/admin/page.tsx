import type { Metadata } from "next";
import Link from "next/link";
import {
  BookOpen,
  Building2,
  ClipboardCheck,
  GraduationCap,
  Layers,
  MonitorPlay,
  Users,
} from "lucide-react";

import { createClient } from "@/lib/supabase/server";
import { adminService } from "@/lib/services/admin.service";
import { ActivityList } from "@/components/admin/activity-list";
import { StatCard } from "@/components/admin/stat-card";

export const metadata: Metadata = { title: "Admin Dashboard — ProctorAI" };

export default async function AdminDashboardPage() {
  const supabase = await createClient();
  const [stats, activity] = await Promise.all([
    adminService.getStats(supabase),
    adminService.listAuditLogs(supabase, 8, 0),
  ]);

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-bold tracking-tight">Dashboard</h1>
        <p className="text-muted-foreground">
          Platform overview and the most recent administrative activity.
        </p>
      </header>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total students" value={stats.total_students} icon={GraduationCap} />
        <StatCard label="Total teachers" value={stats.total_teachers} icon={Users} />
        <StatCard
          label="Pending approvals"
          value={stats.pending_approvals}
          icon={ClipboardCheck}
          href="/admin/users?status=PENDING_APPROVAL"
          highlight={stats.pending_approvals > 0}
        />
        <StatCard label="Departments" value={stats.total_departments} icon={Building2} />
        <StatCard label="Total subjects" value={stats.total_subjects} icon={BookOpen} />
        <StatCard label="Total sections" value={stats.total_sections} icon={Layers} />
        <StatCard
          label="Total tests"
          value={stats.total_tests}
          icon={ClipboardCheck}
          note="Available with the Exams module"
        />
        <StatCard
          label="Active exams"
          value={stats.active_exams}
          icon={MonitorPlay}
          note="Available with the Exams module"
        />
      </section>

      <section className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">Recent activity</h2>
          <Link
            href="/admin/audit-logs"
            className="text-sm font-medium text-primary underline-offset-4 hover:underline"
          >
            View all
          </Link>
        </div>
        <ActivityList rows={activity.rows} />
      </section>
    </div>
  );
}
