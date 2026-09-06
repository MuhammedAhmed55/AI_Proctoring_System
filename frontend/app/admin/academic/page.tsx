import type { Metadata } from "next";

import { AcademicTabs } from "@/components/admin/academic-tabs";
import { createClient } from "@/lib/supabase/server";
import { adminService } from "@/lib/services/admin.service";
import type {
  AcademicSession,
  Department,
  Program,
  Section,
  Semester,
} from "@/lib/types/admin";

export const metadata: Metadata = { title: "Academic — ProctorAI Admin" };

export default async function AcademicPage() {
  const supabase = await createClient();

  const [departments, programs, sessions, semesters, sections] = await Promise.all([
    adminService.listResource(supabase, "departments"),
    adminService.listResource(supabase, "programs"),
    adminService.listResource(supabase, "academic_sessions"),
    adminService.listResource(supabase, "semesters"),
    adminService.listResource(supabase, "sections"),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-bold tracking-tight">Academic structure</h1>
      </header>

      <AcademicTabs
        departments={departments as Department[]}
        programs={programs as Program[]}
        sessions={sessions as AcademicSession[]}
        semesters={semesters as Semester[]}
        sections={sections as Section[]}
      />
    </div>
  );
}
