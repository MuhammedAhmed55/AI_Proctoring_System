import { z } from "zod";

const uuid = z.uuid("Invalid id");
const name = (max = 120) => z.string().trim().min(1, "Required").max(max);
const code = z
  .string()
  .trim()
  .min(1, "Required")
  .max(24)
  .transform((v) => v.toUpperCase());

// ---------------------------------------------------------------------
// User management
// ---------------------------------------------------------------------

export const approveUserSchema = z.object({
  userId: uuid,
  // Optional override of the role the user requested. ADMIN is rejected by
  // the database function too — this is the first of the two gates.
  role: z.enum(["STUDENT", "TEACHER"]).optional(),
});

export const rejectUserSchema = z.object({ userId: uuid });

export const setUserActiveSchema = z.object({
  userId: uuid,
  active: z.boolean(),
});

export const assignRoleSchema = z.object({
  userId: uuid,
  role: z.enum(["ADMIN", "TEACHER", "STUDENT"]),
});

// ---------------------------------------------------------------------
// Academic entities
// ---------------------------------------------------------------------

export const departmentSchema = z.object({ name: name(), code });

export const programSchema = z.object({
  name: name(),
  code,
  department_id: uuid,
});

export const academicSessionSchema = z
  .object({
    name: name(60),
    starts_on: z.string().trim().optional().or(z.literal("")),
    ends_on: z.string().trim().optional().or(z.literal("")),
    is_current: z.boolean().optional().default(false),
  })
  .refine(
    (v) => !v.starts_on || !v.ends_on || new Date(v.ends_on) >= new Date(v.starts_on),
    { message: "End date must be on or after the start date", path: ["ends_on"] },
  );

export const semesterSchema = z.object({
  program_id: uuid,
  academic_session_id: uuid,
  number: z.coerce.number().int().min(1, "Min 1").max(12, "Max 12"),
});

export const sectionSchema = z.object({
  semester_id: uuid,
  name: name(20),
  capacity: z.coerce.number().int().positive().max(500).optional().nullable(),
});

export const subjectSchema = z.object({
  department_id: uuid,
  code,
  title: name(160),
  credit_hours: z.coerce.number().int().min(1).max(12).optional().nullable(),
});

// ---------------------------------------------------------------------
// Assignments
// ---------------------------------------------------------------------

export const teacherAssignmentSchema = z.object({
  teacher_id: uuid,
  subject_id: uuid,
  section_id: uuid,
});

export const sectionEnrollmentSchema = z.object({
  student_id: uuid,
  section_id: uuid,
});

export const subjectEnrollmentSchema = z.object({
  student_id: uuid,
  subject_id: uuid,
});

/** Maps a resource slug to its schema + table, for the generic CRUD route. */
export const RESOURCES = {
  departments: { table: "departments", schema: departmentSchema },
  programs: { table: "programs", schema: programSchema },
  "academic-sessions": { table: "academic_sessions", schema: academicSessionSchema },
  semesters: { table: "semesters", schema: semesterSchema },
  sections: { table: "sections", schema: sectionSchema },
  subjects: { table: "subjects", schema: subjectSchema },
  "teacher-assignments": { table: "teacher_assignments", schema: teacherAssignmentSchema },
  "section-enrollments": { table: "section_enrollments", schema: sectionEnrollmentSchema },
  "subject-enrollments": { table: "subject_enrollments", schema: subjectEnrollmentSchema },
} as const;

export type ResourceSlug = keyof typeof RESOURCES;

export function isResourceSlug(value: string): value is ResourceSlug {
  return Object.prototype.hasOwnProperty.call(RESOURCES, value);
}
