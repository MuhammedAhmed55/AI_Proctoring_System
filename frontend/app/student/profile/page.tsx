import type { Metadata } from "next";
import { Lock } from "lucide-react";

import { PageHeader } from "@/components/shared/page-header";
import { Section } from "@/components/shared/section";
import { UserAvatar } from "@/components/shared/user-avatar";
import { StatusPill } from "@/components/admin/status-pill";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/services/session.service";
import { formatDateTime } from "@/lib/utils";

export const metadata: Metadata = { title: "Profile — ProctorAI Student" };

export default async function StudentProfilePage() {
  const profile = await requireRole("STUDENT");
  const supabase = await createClient();

  // The student's own onboarding row, readable under the own-row policy from
  // migration 006. The free-text answers sit beside the admin-verified links
  // (migration 012); both are shown so a mismatch is visible.
  const { data } = await supabase
    .from("student_onboarding_profiles")
    .select("student_id, department, program, academic_session, semester, section")
    .eq("profile_id", profile.id)
    .maybeSingle();

  const details = data as {
    student_id: string | null;
    department: string | null;
    program: string | null;
    academic_session: string | null;
    semester: string | null;
    section: string | null;
  } | null;

  return (
    <>
      <PageHeader title="Profile" description="Your account and enrolment details." />

      <header className="flex flex-wrap items-center gap-4 border-b border-border pb-6">
        <UserAvatar
          name={profile.full_name}
          email={profile.email}
          seed={profile.id}
          className="size-12 text-base"
        />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <h2 className="truncate text-xl font-semibold tracking-tight">
            {profile.full_name || "Student"}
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
            <Row label="Role" value="Student" />
            <Row label="Status" value={profile.status.replace(/_/g, " ")} />
            <Row label="Registered" value={formatDateTime(profile.created_at)} />
          </dl>
        </Section>

        <Section title="Enrolment" description="Set during onboarding and by an administrator">
          <dl className="divide-y divide-border rounded-lg border border-border bg-card">
            <Row label="Student ID" value={details?.student_id ?? null} />
            <Row label="Department" value={details?.department ?? null} />
            <Row label="Programme" value={details?.program ?? null} />
            <Row label="Academic session" value={details?.academic_session ?? null} />
            <Row label="Semester" value={details?.semester ?? null} />
            <Row label="Section" value={details?.section ?? null} />
          </dl>
        </Section>
      </div>

      <div className="flex items-start gap-2.5 rounded-lg border border-border bg-muted/40 px-4 py-3 text-sm text-muted-foreground">
        <Lock className="mt-0.5 size-4 shrink-0" strokeWidth={1.75} aria-hidden />
        <p className="text-pretty">
          Your role, account status, section and subject enrolments are managed by an
          administrator and cannot be changed here. Which tests you can sit is worked out from
          those enrolments, so contact them if something looks wrong.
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
