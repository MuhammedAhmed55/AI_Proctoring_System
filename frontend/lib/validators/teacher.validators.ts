import { z } from "zod";

const uuid = z.uuid("Invalid id");

/**
 * Validation for teacher-authored assessments.
 *
 * These schemas shape the input; they are NOT the authorization boundary.
 * Whether this teacher may use a given subject/section is decided by the
 * composite foreign key on public.tests and by RLS — see migrations 015/016.
 * A well-formed request for someone else's section is still refused.
 */

export const createTestSchema = z.object({
  subjectId: uuid,
  sectionId: uuid,
  title: z.string().trim().min(3, "Give the test a title").max(160),
  description: z.string().trim().max(2000).optional().or(z.literal("")),
  // A draft may be incomplete, so scheduling fields are optional here and
  // required again by teacher_publish_test().
  scheduledAt: z.string().trim().optional().or(z.literal("")),
  durationMinutes: z.coerce.number().int().min(1).max(600).optional().nullable(),
});

export const updateTestSchema = z.object({
  title: z.string().trim().min(3, "Give the test a title").max(160).optional(),
  description: z.string().trim().max(2000).optional().or(z.literal("")),
  scheduledAt: z.string().trim().optional().or(z.literal("")),
  durationMinutes: z.coerce.number().int().min(1).max(600).optional().nullable(),
  // Subject/section stay changeable while the test is a draft; the database
  // re-checks the assignment either way.
  subjectId: uuid.optional(),
  sectionId: uuid.optional(),
});

const optionSchema = z.object({
  content: z.string().trim().min(1, "Every option needs text").max(500),
  isCorrect: z.boolean(),
});

export const questionSchema = z
  .object({
    prompt: z.string().trim().min(3, "Write the question").max(2000),
    questionType: z.enum(["MCQ_SINGLE", "TRUE_FALSE"]).default("MCQ_SINGLE"),
    marks: z.coerce.number().int().min(1, "Min 1").max(100, "Max 100"),
    options: z.array(optionSchema).min(2, "Add at least two options").max(8),
  })
  .refine((q) => q.options.filter((o) => o.isCorrect).length === 1, {
    message: "Mark exactly one option as correct",
    path: ["options"],
  });

export const reorderQuestionsSchema = z.object({
  questionIds: z.array(uuid).min(1),
});

/**
 * Thresholds are only meaningful when their detector is on, but they are still
 * range-checked unconditionally so a disabled detector cannot be re-enabled
 * later carrying a nonsense value.
 */
export const proctoringSettingsSchema = z.object({
  cameraEnabled: z.boolean().optional(),
  fullscreenEnforced: z.boolean().optional(),
  tabMonitoring: z.boolean().optional(),
  phoneDetection: z.boolean().optional(),
  bookDetection: z.boolean().optional(),
  multipleFaceDetection: z.boolean().optional(),
  tabViolationThreshold: z.coerce.number().int().min(0).max(50).optional(),
  phoneDetectionThreshold: z.coerce.number().int().min(0).max(50).optional(),
  bookDetectionThreshold: z.coerce.number().int().min(0).max(50).optional(),
  multipleFaceThreshold: z.coerce.number().int().min(0).max(50).optional(),
});

/**
 * An examiner's decision on an attempt.
 *
 * Comments are optional but bounded — the column caps them at 4000 characters
 * and rejecting here gives a field error instead of a database exception.
 */
export const attemptDecisionSchema = z.object({
  decision: z.enum(["ACCEPTED", "REJECTED", "FLAGGED"]),
  comments: z
    .string()
    .trim()
    .max(4000, "Keep comments under 4000 characters.")
    .optional()
    .transform((value) => (value ? value : null)),
});

export type CreateTestInput = z.infer<typeof createTestSchema>;
export type UpdateTestInput = z.infer<typeof updateTestSchema>;
export type QuestionInput = z.infer<typeof questionSchema>;
export type ProctoringSettingsInput = z.infer<typeof proctoringSettingsSchema>;
