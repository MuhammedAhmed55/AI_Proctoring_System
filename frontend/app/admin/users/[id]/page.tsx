import type { Metadata } from "next";
import { cache } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";

import { Section } from "@/components/shared/section";
import { UserAvatar } from "@/components/shared/user-avatar";
import { RoleCell, StatusPill } from "@/components/admin/status-pill";
import { UserApprovalActions } from "@/components/admin/user-approval-actions";
import { createClient } from "@/lib/supabase/server";
import { adminService } from "@/lib/services/admin.service";
import { StudentSubjectOverride } from "@/components/admin/student-subject-override";
import type { StudentSubjectRow } from "@/lib/types/admin";
import { AuthServiceError } from "@/lib/services/auth.service";

/**
 * The record, read once per request and shared with generateMetadata by
 * React's cache(). A missing row and an RLS denial both surface as null here —
 * the caller must not be able to tell which, and the page must not half-render.
 */
const loadUser = cache(async (id: string) => {
  const supabase = await createClient();
  try {
    return await adminService.getUserDetail(supabase, id);
  } catch (error) {
    if (error instanceof AuthServiceError) return null;
    throw error;
  }
});

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const detail = await loadUser(id);
  if (!detail) return { title: "User not found · Admin" };
  const name = detail.profile.full_name || detail.profile.email;
  return { title: `${name} · Admin` };
}

function Row({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div className="flex items-start justify-between gap-4 px-4 py-2.5">
      <dt className="shrink-0 text-sm text-muted-foreground">{label}</dt>
      <dd className="max-w-[60%] text-right text-sm font-medium break-words">{value || "—"}</dd>
    </div>
  );
}

function Details({ children }: { children: React.ReactNode }) {
  return (
    <dl className="divide-y divide-border rounded-lg border border-border bg-card">{children}</dl>
  );
}

export default async function UserDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();

  const detail = await loadUser(id);
  if (!detail) notFound();

  const { profile, student, teacher } = detail;

  // Only meaningful for a student, and a failure here must not take the whole
  // page down — the rest of the record is still worth showing.
  let studentSubjects: StudentSubjectRow[] = [];
  if (profile.role === "STUDENT") {
    try {
      studentSubjects = await adminService.getStudentSubjects(supabase, profile.id);
    } catch {
      studentSubjects = [];
    }
  }

  return (
    <>
      <Link
        href="/admin/users"
        className="inline-flex w-fit items-center gap-2 rounded-md text-sm text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <ArrowLeft className="size-4" aria-hidden />
        Back to users
      </Link>

      <header className="flex flex-wrap items-center gap-4 border-b border-border pb-6">
        <UserAvatar
          name={profile.full_name}
          email={profile.email}
          seed={profile.id}
          className="size-12 text-base"
        />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <h1 className="truncate text-xl font-semibold tracking-tight">
            {profile.full_name || "Unnamed user"}
          </h1>
          <p className="truncate text-sm text-muted-foreground">{profile.email}</p>
        </div>
        <div className="flex items-center gap-3">
          <RoleCell role={profile.role} />
          <StatusPill status={profile.status} />
        </div>
      </header>

      {/* The decision sits directly under the identity and above the evidence
          for it, so an administrator reads the submission and acts without
          going back to the list to find the row again. */}
      <UserApprovalActions profile={profile} />

      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Account" description="Registration and access state">
          <Details>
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
          </Details>
        </Section>

        {profile.role === "STUDENT" && (
          <Section
            title="Subject enrolment"
            description="Derived from the curriculum — change only for exceptions"
          >
            <StudentSubjectOverride studentId={profile.id} rows={studentSubjects} />
          </Section>
        )}

        {student && (
          <Section title="Student details" description="Submitted during onboarding">
            <Details>
              <Row label="Student ID" value={student.student_id} />
              <Row label="Department" value={student.department} />
              <Row label="Program" value={student.program} />
              <Row label="Academic session" value={student.academic_session} />
              <Row label="Semester" value={student.semester} />
              <Row label="Section" value={student.section} />
            </Details>
            <p className="text-xs text-muted-foreground text-pretty">
              These are the values the student typed during onboarding. Link them to real academic
              records from Assignments.
            </p>
          </Section>
        )}

        {teacher && (
          <Section title="Teacher details" description="Submitted during onboarding">
            <Details>
              <Row label="Employee ID" value={teacher.employee_id} />
              <Row label="Department" value={teacher.department} />
              <Row label="Qualification" value={teacher.qualification} />
            </Details>
          </Section>
        )}
      </div>
    </>
  );
}
