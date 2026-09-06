import type { Metadata } from "next";

import { AcademicTabs } from "@/components/admin/academic-tabs";
import { PageHeader } from "@/components/shared/page-header";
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
    <>
      <PageHeader
        title="Academic structure"
        description="Departments, programs, sessions, semesters, and sections — the hierarchy every other record hangs from."
      />

      <AcademicTabs
        departments={departments as Department[]}
        programs={programs as Program[]}
        sessions={sessions as AcademicSession[]}
        semesters={semesters as Semester[]}
        sections={sections as Section[]}
      />
    </>
  );
}
