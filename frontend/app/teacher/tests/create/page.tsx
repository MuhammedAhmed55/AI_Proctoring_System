import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";

import { PageHeader } from "@/components/shared/page-header";
import { TestForm } from "@/components/teacher/test-form";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/services/session.service";
import { teacherService } from "@/lib/services/teacher.service";

export const metadata: Metadata = { title: "New test — ProctorAI Teacher" };

export default async function CreateTestPage() {
  const profile = await requireRole("TEACHER");
  const supabase = await createClient();

  const assignments = await teacherService.listAssignments(supabase, profile.id);

  // Nothing to create a test against; the tests page explains why.
  if (assignments.length === 0) redirect("/teacher/tests");

  return (
    <>
      <Link
        href="/teacher/tests"
        className="inline-flex w-fit items-center gap-2 rounded-md text-sm text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <ArrowLeft className="size-4" aria-hidden />
        Back to tests
      </Link>

      <PageHeader
        title="New test"
        description="Saved as a draft first. Add questions and configure proctoring, then publish when you are ready."
      />

      <div className="max-w-3xl rounded-lg border border-border bg-card p-5 sm:p-6">
        <TestForm
          assignments={assignments}
          submitLabel="Create draft"
          cancelHref="/teacher/tests"
        />
      </div>
    </>
  );
}
