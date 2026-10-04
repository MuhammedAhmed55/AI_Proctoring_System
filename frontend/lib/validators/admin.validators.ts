import { z } from "zod";

import {
  ACCENTS,
  DARK_THEMES,
  FONTS,
  GRADIENTS,
  HEADING_FONTS,
  LIGHT_THEMES,
  MOTIONS,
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

/**
 * One subject a programme teaches in one semester.
 *
 * Keyed on the semester NUMBER, not a semesters row: the curriculum is a
 * property of the programme and holds across sessions, so keying it to a
 * session-scoped semester would mean re-entering it every term.
 */
export const programCurriculumSchema = z.object({
  program_id: uuid,
  semester_number: z.coerce.number().int().min(1).max(12),
  subject_id: uuid,
});

/**
 * A whole semester's curriculum, submitted as one set.
 *
 * `entries` is the curriculum the admin wants to EXIST, not a list of changes
 * to make — public.admin_save_semester_curriculum() diffs it against what is
 * stored. An empty array is therefore valid and means "this semester teaches
 * nothing yet"; it is the caller omitting the field entirely that is rejected.
 *
 * Every rule here is re-checked inside that function, which is the actual
 * enforcement — this layer exists so a malformed form fails immediately with a
 * message pointing at the right field.
 */
export const saveCurriculumSchema = z.object({
  programId: uuid,
  semesterNumber: z.coerce.number().int().min(1, "Min 1").max(12, "Max 12"),
  entries: z
    .array(
      // Just the subject: every entry is core since migration 033.
      z.object({ subject_id: uuid }),
    )
    // A ceiling no real semester approaches, so it only ever stops a
    // malformed or hostile payload rather than a legitimate curriculum.
    .max(60, "A semester cannot hold more than 60 subjects"),
}).refine(
  (v) => new Set(v.entries.map((e) => e.subject_id)).size === v.entries.length,
  { message: "The same subject is listed more than once", path: ["entries"] },
);

export type SaveCurriculumInput = z.infer<typeof saveCurriculumSchema>;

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

/**
 * Staffing one teaching slot.
 *
 * teacherId null vacates it. The database refuses that while the slot has
 * tests — a class with work set cannot be left with nobody responsible — and
 * refuses a second teacher on a slot outright.
 */
export const assignTeacherSchema = z.object({
  subjectId: uuid,
  sectionId: uuid,
  teacherId: uuid.nullable(),
});

/**
 * One manual correction to one student's subjects.
 *
 * The exception, not the workflow: subject enrolments are derived from the
 * curriculum when a student is placed. This exists for what a rule cannot
 * express, and every use is audited as a manual override.
 */
export const setStudentSubjectSchema = z.object({
  studentId: uuid,
  subjectId: uuid,
  enrolled: z.boolean(),
});

export type AssignTeacherInput = z.infer<typeof assignTeacherSchema>;
export type SetStudentSubjectInput = z.infer<typeof setStudentSubjectSchema>;

/**
 * Placing a student, the only sanctioned way.
 *
 * Distinct from sectionEnrollmentSchema, which describes a raw table row. This
 * one feeds public.admin_place_student(), which also derives the student's
 * core subjects — the thing a raw insert silently skipped.
 */
export const placeStudentSchema = z.object({
  studentId: uuid,
  sectionId: uuid,
});

/**
 * Re-derive missing core enrolments. Additive only — see the function comment
 * in migration 029 for what it deliberately refuses to do.
 *
 * Omitting studentId repairs every placed student, which is the usual case
 * (the admin is acting on a dashboard count, not on one person).
 */
export const repairEnrollmentsSchema = z.object({
  studentId: uuid.optional(),
});

export type PlaceStudentInput = z.infer<typeof placeStudentSchema>;
export type RepairEnrollmentsInput = z.infer<typeof repairEnrollmentsSchema>;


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
    heading_font: z.enum(idsOf(HEADING_FONTS)).optional(),
    motion: z.enum(idsOf(MOTIONS)).optional(),
  })
  .refine((value) => Object.values(value).some((v) => v !== undefined), {
    message: "No settings were provided",
  });

/**
 * Maps a resource slug to its schema + table, for the generic CRUD route.
 *
 * `derived: true` marks a table the system writes and a human does not. Such a
 * resource may still be READ and DELETED — deletion is the admin's escape
 * hatch for a row that should not be there — but CREATE and UPDATE are
 * refused, because a hand-written row would contradict the rule the system
 * derives the rest from.
 *
 * subject_enrollments is the case in point: a (student, subject) pair typed in
 * by hand carries no section, so it can grant a student eligibility for an
 * exam their curriculum never included. Those rows are produced by
 * public.enroll_student_in_section() now, from the curriculum.
 */
export const RESOURCES = {
  departments: { table: "departments", schema: departmentSchema },
  programs: { table: "programs", schema: programSchema },
  "academic-sessions": { table: "academic_sessions", schema: academicSessionSchema },
  semesters: { table: "semesters", schema: semesterSchema },
  sections: { table: "sections", schema: sectionSchema },
  subjects: { table: "subjects", schema: subjectSchema },
  "program-curriculum": { table: "program_curriculum", schema: programCurriculumSchema },
  "teacher-assignments": { table: "teacher_assignments", schema: teacherAssignmentSchema },
  "section-enrollments": { table: "section_enrollments", schema: sectionEnrollmentSchema },
  "subject-enrollments": {
    table: "subject_enrollments",
    schema: subjectEnrollmentSchema,
    derived: true,
  },
} as const;

/** True when a slug is system-written: readable and deletable, never authored. */
export function isDerivedResource(slug: ResourceSlug): boolean {
  return "derived" in RESOURCES[slug] && RESOURCES[slug].derived === true;
}

export type ResourceSlug = keyof typeof RESOURCES;

export function isResourceSlug(value: string): value is ResourceSlug {
  return Object.prototype.hasOwnProperty.call(RESOURCES, value);
}
