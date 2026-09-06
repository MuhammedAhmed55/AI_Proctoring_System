import { z } from "zod";

import {
  ACCENTS,
  DARK_THEMES,
  FONTS,
  GRADIENTS,
  LIGHT_THEMES,
} from "@/lib/types/settings";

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


// ---------------------------------------------------------------------
// Admin-provisioned users
// ---------------------------------------------------------------------

/**
 * The admin supplies the account and its academic placement in one step.
 * Role-specific fields are optional here and simply ignored by
 * public.admin_create_user() for the other role, which keeps this a single
 * flat schema rather than a discriminated union the generic form would have
 * to special-case. The database validates the parts that actually matter
 * (role, status, and every foreign key).
 */
export const createUserSchema = z.object({
  email: z.email("Enter a valid email address").trim().toLowerCase(),
  fullName: z.string().trim().min(2, "Enter the person's full name").max(120),
  // Supabase Auth's own floor is 6; ask for a little more since an admin is
  // choosing this on someone else's behalf.
  password: z.string().min(8, "Use at least 8 characters").max(72),
  phone: z.string().trim().max(32).optional().or(z.literal("")),
  role: z.enum(["STUDENT", "TEACHER"]),
  status: z.enum(["APPROVED", "PENDING_APPROVAL"]).default("APPROVED"),

  // student
  studentId: z.string().trim().max(64).optional().or(z.literal("")),
  departmentId: uuid.optional().or(z.literal("")),
  programId: uuid.optional().or(z.literal("")),
  academicSessionId: uuid.optional().or(z.literal("")),
  sectionId: uuid.optional().or(z.literal("")),

  // teacher
  employeeId: z.string().trim().max(64).optional().or(z.literal("")),
  qualification: z.string().trim().max(160).optional().or(z.literal("")),
});

export type CreateUserInput = z.infer<typeof createUserSchema>;

// ---------------------------------------------------------------------
// Global appearance settings
// ---------------------------------------------------------------------
// Mirrors the CHECK constraints in migration 013. Every field is optional so
// the settings form can PATCH a single control.

const idsOf = <T extends readonly { id: string }[]>(list: T) =>
  list.map((item) => item.id) as [string, ...string[]];

export const appSettingsSchema = z
  .object({
    light_theme: z.enum(idsOf(LIGHT_THEMES)).optional(),
    dark_theme: z.enum(idsOf(DARK_THEMES)).optional(),
    accent: z.enum(idsOf(ACCENTS)).optional(),
    gradient: z.enum(idsOf(GRADIENTS)).optional(),
    font: z.enum(idsOf(FONTS)).optional(),
  })
  .refine((value) => Object.values(value).some((v) => v !== undefined), {
    message: "No settings were provided",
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
