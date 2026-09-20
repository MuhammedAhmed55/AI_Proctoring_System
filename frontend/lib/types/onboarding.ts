/**
 * Onboarding payloads.
 *
 * Students submit a `sectionId` chosen from real records; the department,
 * programme, session and semester that go with it are derived server-side in
 * submit_onboarding(). See lib/validators/onboarding.validators.ts.
 */

export interface StudentOnboardingData {
  requestedRole: "STUDENT";
  fullName: string;
  phone?: string;
  studentId?: string;
  sectionId?: string;
}

export interface TeacherOnboardingData {
  requestedRole: "TEACHER";
  fullName: string;
  phone?: string;
  employeeId?: string;
  departmentId?: string;
  department?: string;
  qualification?: string;
}

export type OnboardingData = StudentOnboardingData | TeacherOnboardingData;

/** One row of public.onboarding_sections() — a section a student may join. */
export interface OnboardingSection {
  section_id: string;
  section_name: string;
  semester_number: number;
  program_id: string;
  program_name: string;
  program_code: string;
  department_id: string;
  department_name: string;
  academic_session_id: string;
  academic_session_name: string;
  /** Core subjects the section studies, so the choice can show its consequence. */
  subject_count: number;
}
