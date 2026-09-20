import { z } from "zod";

const fullNameField = z.string().trim().min(2, "Full name must be at least 2 characters").max(120);
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => (v ? v : undefined));

/**
 * An id chosen from a real record, or nothing.
 *
 * Empty string means "not selected yet" in the form state, so it is folded to
 * undefined rather than failing as a malformed uuid.
 */
const optionalId = z
  .union([z.literal(""), z.uuid("Choose one of the listed options")])
  .optional()
  .transform((v) => (v ? v : undefined));

/**
 * A student picks their section; they no longer type their academic details.
 *
 * The six free-text fields this replaces (department, program, academicSession,
 * semester, section) produced strings an admin had to reconcile against the
 * real academic tables by eye, one student at a time — and "Computer Sciences"
 * against "Computer Science" silently left the student unplaced.
 *
 * Only `sectionId` is sent. Department, programme and session are derived from
 * it inside submit_onboarding(), because a client free to choose all four
 * independently could submit a section belonging to a different programme than
 * it claimed, and nothing downstream could tell which field was wrong.
 */
export const studentOnboardingSchema = z.object({
  requestedRole: z.literal("STUDENT"),
  fullName: fullNameField,
  phone: optionalText(30),
  studentId: optionalText(50),
  sectionId: optionalId,
});

/**
 * Teachers are not placed automatically — an admin assigns them to specific
 * subject/section pairs later — so a department here is context for the
 * reviewer, not a placement. Free text stays accepted alongside the id for a
 * teacher whose department has not been created yet.
 */
export const teacherOnboardingSchema = z.object({
  requestedRole: z.literal("TEACHER"),
  fullName: fullNameField,
  phone: optionalText(30),
  employeeId: optionalText(50),
  departmentId: optionalId,
  department: optionalText(120),
  qualification: optionalText(200),
});

export const onboardingSchema = z.discriminatedUnion("requestedRole", [
  studentOnboardingSchema,
  teacherOnboardingSchema,
]);

export type OnboardingInput = z.infer<typeof onboardingSchema>;
