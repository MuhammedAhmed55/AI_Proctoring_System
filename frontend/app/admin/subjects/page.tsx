import type { Metadata } from "next";

import { PageHeader } from "@/components/shared/page-header";
import { SubjectsManager } from "@/components/admin/subjects-manager";
import { createClient } from "@/lib/supabase/server";
import { adminService } from "@/lib/services/admin.service";
import type { Department, Subject } from "@/lib/types/admin";

export const metadata: Metadata = { title: "Subjects — ProctorAI Admin" };

export default async function SubjectsPage() {
  const supabase = await createClient();
  const [subjects, departments] = await Promise.all([
    adminService.listResource(supabase, "subjects"),
    adminService.listResource(supabase, "departments"),
  ]);

  return (
    <>
      <PageHeader
        title="Subjects"
        description="Courses offered by each department. Assign teachers to them from Assignments."
      />

      <SubjectsManager
        subjects={subjects as Subject[]}
        departments={departments as Department[]}
      />
    </>
  );
}
