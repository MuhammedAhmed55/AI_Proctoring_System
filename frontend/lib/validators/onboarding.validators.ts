import { z } from "zod";

const fullNameField = z.string().trim().min(2, "Full name must be at least 2 characters").max(120);
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => (v ? v : undefined));

export const studentOnboardingSchema = z.object({
  requestedRole: z.literal("STUDENT"),
  fullName: fullNameField,
  phone: optionalText(30),
  studentId: optionalText(50),
  department: optionalText(120),
  program: optionalText(120),
  academicSession: optionalText(30),
  semester: optionalText(20),
  section: optionalText(20),
});

export const teacherOnboardingSchema = z.object({
  requestedRole: z.literal("TEACHER"),
  fullName: fullNameField,
  phone: optionalText(30),
  employeeId: optionalText(50),
  department: optionalText(120),
  qualification: optionalText(200),
});

export const onboardingSchema = z.discriminatedUnion("requestedRole", [
  studentOnboardingSchema,
  teacherOnboardingSchema,
]);

export type OnboardingInput = z.infer<typeof onboardingSchema>;
