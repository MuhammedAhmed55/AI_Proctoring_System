import type { AccountStatus, Profile, Role } from "@/lib/types/auth";

export interface Department {
  id: string;
  name: string;
  code: string;
  created_at: string;
  updated_at: string;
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
