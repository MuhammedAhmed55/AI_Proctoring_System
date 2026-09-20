import type { AccountStatus, Profile, Role } from "@/lib/types/auth";

export interface Department {
  id: string;
  name: string;
  code: string;
  created_at: string;
  updated_at: string;
}

/**
 * One subject a programme teaches in one semester (migration 027).
 *
 * `semester_number` rather than a semesters id: the curriculum holds across
 * every session, so it is entered once per programme instead of once per term.
 */
export interface ProgramCurriculumRow {
  id: string;
  program_id: string;
  semester_number: number;
  subject_id: string;
  /**
   * Always false. Electives were withdrawn in migration 033; every subject in
   * a curriculum is taught to everyone in the semester. Kept so a row read
   * straight from the table still type-checks.
   */
  is_elective: boolean;
  created_at: string;
  updated_at: string;
}

/**
 * One row of the teaching grid — a subject this section studies, and whoever
 * teaches it.
 *
 * Driven by the CURRICULUM, so a subject nobody teaches yet still appears;
 * finding those is the point of the screen.
 */
export interface SectionTeachingRow {
  subject_id: string;
  subject_code: string;
  subject_title: string;
  credit_hours: number | null;
  teacher_id: string | null;
  teacher_name: string | null;
  /**
   * False when an assignment exists for a subject the section's curriculum
   * does not list — a real state, usually created before that semester had a
   * curriculum. Surfaced rather than hidden.
   */
  in_curriculum: boolean;
  /** Tests already set for this slot. A slot with tests cannot be vacated. */
  test_count: number;
}

/** What public.admin_assign_teacher() did. */
export interface AssignTeacherResult {
  action: "ASSIGNED" | "REPLACED" | "VACATED" | "UNCHANGED";
  teacher_id: string | null;
  previous_teacher_id: string | null;
}

/** One row of public.admin_student_subjects(). */
export interface StudentSubjectRow {
  subject_id: string;
  subject_code: string;
  subject_title: string;
  credit_hours: number | null;
  enrolled: boolean;
  /** True when the curriculum produced it; false when someone added it by hand. */
  from_curriculum: boolean;
}

/** What public.admin_set_student_subject() did. */
export interface SetStudentSubjectResult {
  action: "ADDED" | "REMOVED" | "UNCHANGED";
}

/**
 * What public.admin_save_semester_curriculum() actually did.
 *
 * Reported back to the admin instead of a bare "Saved", so a submission that
 * changed nothing (a double-click, a resubmitted stale form) is visibly
 * distinguishable from one that changed four subjects.
 */
export interface CurriculumSaveResult {
  added: number;
  removed: number;
  updated: number;
  core_subjects: number;
  /** Always 0 since migration 033 withdrew electives. */
  elective_subjects: number;
  core_credit_hours: number;
}

/** What public.admin_place_student() did. */
export interface PlacementResult {
  subjects_enrolled: number;
  total_subjects: number;
  section_label: string | null;
}

/** What public.admin_repair_student_enrollments() added. Never a deletion. */
export interface RepairResult {
  subjects_added: number;
  students_affected: number;
}

/** Headline counts from public.admin_enrollment_health(). */
export interface EnrollmentHealth {
  needs_attention: number;
  unplaced: number;
  missing_core: number;
  multiple_sections: number;
  outside_curriculum: number;
  no_curriculum: number;
  /** Core rows a repair would create right now. */
  repairable_rows: number;
}

/**
 * Why a student needs attention. Several can apply at once, which is why the
 * roster carries an array rather than a single status.
 *
 * NO_CURRICULUM is not the student's fault and repair cannot fix it — the
 * semester they are in has no curriculum defined yet.
 */
export type EnrollmentIssue =
  | "UNPLACED"
  | "MULTIPLE_SECTIONS"
  | "MISSING_CORE"
  | "OUTSIDE_CURRICULUM"
  | "NO_CURRICULUM";

/** One row of public.admin_enrollment_roster() — one per student, not per enrolment. */
export interface EnrollmentRosterRow {
  student_id: string;
  full_name: string | null;
  email: string;
  section_count: number;
  section_label: string;
  subject_count: number;
  expected_core: number;
  missing_core: number;
  outside_curriculum: number;
  issues: EnrollmentIssue[];
  /**
   * The programme-semester behind a NO_CURRICULUM flag, so the roster can link
   * to the curriculum that is missing instead of naming it and leaving the
   * admin to find it. Null for an unplaced student.
   */
  program_id: string | null;
  semester_number: number | null;
}

export interface Program {
  id: string;
  department_id: string;
  name: string;
  code: string;
  created_at: string;
  updated_at: string;
}

export interface AcademicSession {
  id: string;
  name: string;
  starts_on: string | null;
  ends_on: string | null;
  is_current: boolean;
  created_at: string;
  updated_at: string;
}

export interface Semester {
  id: string;
  program_id: string;
  academic_session_id: string;
  number: number;
  created_at: string;
  updated_at: string;
}

export interface Section {
  id: string;
  semester_id: string;
  name: string;
  capacity: number | null;
  created_at: string;
  updated_at: string;
}

export interface Subject {
  id: string;
  department_id: string;
  code: string;
  title: string;
  credit_hours: number | null;
  created_at: string;
  updated_at: string;
}

export interface TeacherAssignment {
  id: string;
  teacher_id: string;
  subject_id: string;
  section_id: string;
  created_at: string;
}

export interface SectionEnrollment {
  id: string;
  student_id: string;
  section_id: string;
  created_at: string;
}

export interface SubjectEnrollment {
  id: string;
  student_id: string;
  subject_id: string;
  created_at: string;
}

export type AuditAction =
  | "USER_APPROVED"
  | "USER_REJECTED"
  | "USER_ROLE_CHANGED"
  | "USER_ACTIVATED"
  | "USER_DEACTIVATED"
  | "CREATED"
  | "UPDATED"
  | "DELETED"
  | "ASSIGNED"
  | "UNASSIGNED";

export interface AuditLog {
  id: string;
  actor_id: string | null;
  actor_email: string | null;
  action: AuditAction;
  entity_type: string;
  entity_id: string | null;
  summary: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

/**
 * total_tests and active_exams are null until the Exams module exists —
 * see admin_dashboard_stats() in migration 010 for why they aren't 0.
 */
export interface DashboardStats {
  total_students: number;
  total_teachers: number;
  pending_approvals: number;
  total_subjects: number;
  total_sections: number;
  total_departments: number;
  total_tests: number | null;
  active_exams: number | null;
  /**
   * Approved students whose placement is incomplete or contradictory — no
   * section, missing core subjects, in two sections, or holding a subject
   * outside their curriculum. A student in this count cannot see their exams.
   */
  enrollment_issues: number;
}

export interface UserFilters {
  search?: string;
  status?: AccountStatus;
  role?: Role;
  page?: number;
  pageSize?: number;
}

export interface PagedResult<T> {
  rows: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface UserDetail {
  profile: Profile;
  student: {
    student_id: string | null;
    department: string | null;
    program: string | null;
    academic_session: string | null;
    semester: string | null;
    section: string | null;
    section_id: string | null;
  } | null;
  teacher: {
    employee_id: string | null;
    department: string | null;
    qualification: string | null;
  } | null;
}
