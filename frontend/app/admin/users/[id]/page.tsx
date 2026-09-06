import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";

import { UserAvatar } from "@/components/admin/user-avatar";
import { RoleCell, StatusPill } from "@/components/admin/status-pill";
import { createClient } from "@/lib/supabase/server";
import { adminService } from "@/lib/services/admin.service";
import { AuthServiceError } from "@/lib/services/auth.service";

export const metadata: Metadata = { title: "User details — ProctorAI Admin" };

function Row({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-border py-2.5 last:border-0">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="max-w-[60%] text-right text-sm font-medium break-words">{value || "—"}</dd>
    </div>
  );
}

export default async function UserDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();

  let detail;
  try {
    detail = await adminService.getUserDetail(supabase, id);
  } catch (error) {
    // A missing row and an RLS denial both surface as "not found" here —
    // don't leak which, and don't render a broken page.
    if (error instanceof AuthServiceError) notFound();
    throw error;
  }

  const { profile, student, teacher } = detail;

  return (
    <div className="flex flex-col gap-6">
      <Link
        href="/admin/users"
        className="inline-flex w-fit items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="size-4" />
        Back to users
      </Link>

      <header className="flex flex-wrap items-center gap-4 rounded-xl border border-border bg-card p-6">
        <UserAvatar
          name={profile.full_name}
          email={profile.email}
          seed={profile.id}
          className="size-14 text-base"
        />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h1 className="truncate text-xl font-bold tracking-tight">
            {profile.full_name || "Unnamed user"}
          </h1>
          <p className="truncate text-sm text-muted-foreground">{profile.email}</p>
        </div>
        <div className="flex items-center gap-3">
          <RoleCell role={profile.role} />
          <StatusPill status={profile.status} />
        </div>
      </header>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-border bg-card p-6">
          <h2 className="mb-3 text-sm font-semibold tracking-wide text-muted-foreground uppercase">
            Account
          </h2>
          <dl>
            <Row label="Email" value={profile.email} />
            <Row label="Phone" value={profile.phone} />
            <Row label="Approved role" value={profile.role ?? "Not yet approved"} />
            <Row label="Requested role" value={profile.requested_role} />
            <Row label="Status" value={profile.status.replace(/_/g, " ")} />
            <Row
              label="Onboarding"
              value={profile.onboarding_completed ? "Completed" : "Not completed"}
            />
            <Row label="Registered" value={new Date(profile.created_at).toLocaleString()} />
          </dl>
        </section>

        {student && (
          <section className="rounded-xl border border-border bg-card p-6">
            <h2 className="mb-3 text-sm font-semibold tracking-wide text-muted-foreground uppercase">
              Student details
            </h2>
            <dl>
              <Row label="Student ID" value={student.student_id} />
              <Row label="Department" value={student.department} />
              <Row label="Program" value={student.program} />
              <Row label="Academic session" value={student.academic_session} />
              <Row label="Semester" value={student.semester} />
              <Row label="Section" value={student.section} />
            </dl>
            <p className="mt-3 text-xs text-muted-foreground text-pretty">
              These are the values the student typed during onboarding. Link them to real academic
              records from Assignments.
            </p>
          </section>
        )}

        {teacher && (
          <section className="rounded-xl border border-border bg-card p-6">
            <h2 className="mb-3 text-sm font-semibold tracking-wide text-muted-foreground uppercase">
              Teacher details
            </h2>
            <dl>
              <Row label="Employee ID" value={teacher.employee_id} />
              <Row label="Department" value={teacher.department} />
              <Row label="Qualification" value={teacher.qualification} />
            </dl>
          </section>
        )}
      </div>
    </div>
  );
}
