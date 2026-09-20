import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { TestsTable } from "@/components/teacher/tests-table";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/services/session.service";
import { teacherService } from "@/lib/services/teacher.service";
import { BookOpen } from "lucide-react";

export const metadata: Metadata = { title: "Tests — ProctorAI Teacher" };

export default async function TeacherTestsPage() {
  const profile = await requireRole("TEACHER");
  const supabase = await createClient();

  const [tests, assignments] = await Promise.all([
    teacherService.listTests(supabase, profile.id),
    teacherService.listAssignments(supabase, profile.id),
  ]);

  // Without an assignment there is nothing a test could be created against —
  // the database would refuse the insert, so the action is not offered.
  const canCreate = assignments.length > 0;

  return (
    <>
      <PageHeader
        title="Tests"
        description="Assessments you have authored. Drafts stay private until you publish them."
        actions={
          canCreate ? (
            <Button
              nativeButton={false}
              size="lg"
              render={<Link href="/teacher/tests/create" />}
              className="gap-1.5"
            >
              <Plus className="size-4" aria-hidden />
              New test
            </Button>
          ) : undefined
        }
      />

      {!canCreate ? (
        <EmptyState
          icon={BookOpen}
          title="No subjects assigned yet"
          description="A test belongs to a subject and section you have been assigned. Ask an administrator to assign you one, then you can create tests here."
          variant="block"
        />
      ) : (
        <TestsTable tests={tests} assignments={assignments} />
      )}
    </>
  );
}
