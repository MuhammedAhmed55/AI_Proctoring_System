import type { Metadata } from "next";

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
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-bold tracking-tight">Subjects</h1>
        <p className="text-muted-foreground">
          Courses offered by each department. Assign teachers to them from Assignments.
        </p>
      </header>

      <SubjectsManager
        subjects={subjects as Subject[]}
        departments={departments as Department[]}
      />
    </div>
  );
}
