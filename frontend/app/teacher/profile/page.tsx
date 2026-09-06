import type { Metadata } from "next";
import { Lock } from "lucide-react";

import { PageHeader } from "@/components/shared/page-header";
import { Section } from "@/components/shared/section";
import { UserAvatar } from "@/components/shared/user-avatar";
import { StatusPill } from "@/components/admin/status-pill";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/services/session.service";
import { teacherService } from "@/lib/services/teacher.service";
import { formatDateTime } from "@/lib/utils";

export const metadata: Metadata = { title: "Profile — ProctorAI Teacher" };

export default async function TeacherProfilePage() {
  const profile = await requireRole("TEACHER");
  const supabase = await createClient();

  const [assignments, { data: onboarding }] = await Promise.all([
    teacherService.listAssignments(supabase, profile.id),
    supabase
      .from("teacher_onboarding_profiles")
      .select("employee_id, department, qualification")
      .eq("profile_id", profile.id)
      .maybeSingle(),
  ]);

  const details = onboarding as {
    employee_id: string | null;
    department: string | null;
    qualification: string | null;
  } | null;

  return (
    <>
      <PageHeader title="Profile" description="Your account and teaching assignments." />

      <header className="flex flex-wrap items-center gap-4 border-b border-border pb-6">
        <UserAvatar
          name={profile.full_name}
          email={profile.email}
          seed={profile.id}
          className="size-12 text-base"
        />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <h2 className="truncate text-xl font-semibold tracking-tight">
            {profile.full_name || "Teacher"}
          </h2>
          <p className="truncate text-sm text-muted-foreground">{profile.email}</p>
        </div>
        <StatusPill status={profile.status} />
      </header>

      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Account" description="Registration and access state">
          <dl className="divide-y divide-border rounded-lg border border-border bg-card">
            <Row label="Email" value={profile.email} />
            <Row label="Phone" value={profile.phone} />
            <Row label="Role" value="Teacher" />
            <Row label="Status" value={profile.status.replace(/_/g, " ")} />
            <Row label="Registered" value={formatDateTime(profile.created_at)} />
          </dl>
        </Section>

        <Section title="Teaching details" description="Submitted during onboarding">
          <dl className="divide-y divide-border rounded-lg border border-border bg-card">
            <Row label="Employee ID" value={details?.employee_id ?? null} />
            <Row label="Department" value={details?.department ?? null} />
            <Row label="Qualification" value={details?.qualification ?? null} />
          </dl>
        </Section>
      </div>

      <Section
        title="Assignments"
        description="Set by an administrator — teachers cannot assign themselves"
      >
        {assignments.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
            No subjects or sections assigned yet.
          </p>
        ) : (
          <ul className="flex flex-col divide-y divide-border rounded-lg border border-border">
            {assignments.map((a) => (
              <li key={a.id} className="flex items-center gap-3 px-4 py-3">
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="truncate text-sm font-medium">{a.subject_title}</span>
                  <span className="truncate text-xs text-muted-foreground">
                    {a.subject_code} · Section {a.section_name}
                    {a.program_code ? ` · ${a.program_code}` : ""}
                  </span>
                </div>
                <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                  {a.student_count} {a.student_count === 1 ? "student" : "students"}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <div className="flex items-start gap-2.5 rounded-lg border border-border bg-muted/40 px-4 py-3 text-sm text-muted-foreground">
        <Lock className="mt-0.5 size-4 shrink-0" strokeWidth={1.75} aria-hidden />
        <p className="text-pretty">
          Your role, account status and teaching assignments are managed by an administrator and
          cannot be changed here. Contact them if something is wrong.
        </p>
      </div>
    </>
  );
}

function Row({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div className="flex items-start justify-between gap-4 px-4 py-2.5">
      <dt className="shrink-0 text-sm text-muted-foreground">{label}</dt>
      <dd className="max-w-[60%] text-right text-sm font-medium break-words">{value || "—"}</dd>
    </div>
  );
}
