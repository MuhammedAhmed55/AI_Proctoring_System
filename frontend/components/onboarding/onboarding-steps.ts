import { z } from "zod";

import {
  studentOnboardingSchema,
  teacherOnboardingSchema,
} from "@/lib/validators/onboarding.validators";
import type { RequestedRole } from "@/lib/types/auth";

/**
 * The shape of the wizard, and the validation for each step.
 *
 * Kept out of the components so the flow can be read in one place, and so the
 * per-step rules are derived from the SAME schema the API validates against —
 * `.pick()` on the existing objects rather than a second set of rules that
 * could drift from them.
 *
 * FIELDS ARE NOT INVENTED HERE. The two schemas below are the full extent of
 * what the database stores (migration 003: student_onboarding_profiles and
 * teacher_onboarding_profiles). A teacher has an employee id, a department and
 * a qualification — there is no designation, institution or subjects-taught
 * column, so those are not collected.
 *
 * A student no longer types their academic details. They pick a section from
 * the real academic records (migration 027), which is what lets approval place
 * them and enrol them in that section's subjects automatically.
 */

export type StepId = "role" | "personal" | "academic" | "teaching" | "review";

export interface StepDefinition {
  id: StepId;
  /** Short name for the stepper. */
  label: string;
  /** The question this step is asking. */
  title: string;
  /** Why it is being asked. One line — this is not documentation. */
  description: string;
}

const ROLE_STEP: StepDefinition = {
  id: "role",
  label: "Role",
  title: "How will you use ProctorAI?",
  description: "An administrator reviews every account, so pick the role that matches your post.",
};

const PERSONAL_STEP: StepDefinition = {
  id: "personal",
  label: "About you",
  title: "Tell us about yourself",
  description: "This becomes your ProctorAI profile.",
};

const REVIEW_STEP: StepDefinition = {
  id: "review",
  label: "Review",
  title: "Check your details",
  description: "You can change anything here before it goes to your administrator.",
};

export const STUDENT_STEPS: StepDefinition[] = [
  ROLE_STEP,
  PERSONAL_STEP,
  {
    id: "academic",
    label: "Academic",
    title: "Find your class",
    description: "Pick your section and the right exams will reach you automatically.",
  },
  REVIEW_STEP,
];

export const TEACHER_STEPS: StepDefinition[] = [
  ROLE_STEP,
  PERSONAL_STEP,
  {
    id: "teaching",
    label: "Teaching",
    title: "Your teaching details",
    description: "Used to match you to the subjects and sections you will teach.",
  },
  REVIEW_STEP,
];

export function stepsFor(role: RequestedRole | null): StepDefinition[] {
  if (role === "TEACHER") return TEACHER_STEPS;
  // Student is the default shape; before a role is chosen only step one is
  // reachable anyway, so which list is used does not matter yet.
  return STUDENT_STEPS;
}

/**
 * Every field the wizard holds, flat. Split by role only when submitted.
 *
 * `sectionId` is the student's whole academic answer — the department,
 * programme, session and semester are implied by it and resolved server-side,
 * so holding them here would be four more things to keep in step with a fifth.
 * The picker still asks for them, but as filters rather than stored values.
 */
export interface OnboardingValues {
  fullName: string;
  phone: string;
  studentId: string;
  /** Student: the chosen section. Empty until one is picked. */
  sectionId: string;
  employeeId: string;
  /** Teacher: a real department row, when one matches. */
  departmentId: string;
  /** Teacher: free text, for a department that has not been created yet. */
  department: string;
  qualification: string;
}

export const EMPTY_VALUES: OnboardingValues = {
  fullName: "",
  phone: "",
  studentId: "",
  sectionId: "",
  employeeId: "",
  departmentId: "",
  department: "",
  qualification: "",
};

// Per-step validators, picked from the real schemas so a length limit can
// never be enforced in one place and not the other.
const PERSONAL_RULES = studentOnboardingSchema.pick({ fullName: true, phone: true });

const ACADEMIC_RULES = studentOnboardingSchema.pick({
  studentId: true,
  sectionId: true,
});

const TEACHING_RULES = teacherOnboardingSchema.pick({
  employeeId: true,
  departmentId: true,
  department: true,
  qualification: true,
});

/**
 * Validate one step's fields.
 *
 * Returns field errors keyed by name, or null when the step is fine. Only the
 * fields on THIS step are checked, so a missing name on step two cannot block
 * someone still choosing a role, and an untouched later step cannot fail.
 */
export function validateStep(
  step: StepId,
  values: OnboardingValues,
): Record<string, string> | null {
  let result: z.ZodSafeParseResult<unknown>;

  switch (step) {
    case "personal":
      result = PERSONAL_RULES.safeParse({ fullName: values.fullName, phone: values.phone });
      break;
    case "academic":
      result = ACADEMIC_RULES.safeParse({
        studentId: values.studentId,
        sectionId: values.sectionId,
      });
      break;
    case "teaching":
      result = TEACHING_RULES.safeParse({
        employeeId: values.employeeId,
        departmentId: values.departmentId,
        department: values.department,
        qualification: values.qualification,
      });
      break;
    default:
      // Role and review have nothing of their own to check: role cannot be
      // advanced past without a choice, and review re-runs the full schema.
      return null;
  }

  if (result.success) return null;

  const errors: Record<string, string> = {};
  for (const issue of result.error.issues) {
    const key = String(issue.path[0] ?? "");
    if (key && !errors[key]) errors[key] = issue.message;
  }
  return errors;
}

/** The payload the API expects, assembled from the flat wizard state. */
export function toSubmission(role: RequestedRole, values: OnboardingValues) {
  const base = { fullName: values.fullName, phone: values.phone || undefined };

  if (role === "STUDENT") {
    return {
      requestedRole: "STUDENT" as const,
      ...base,
      studentId: values.studentId || undefined,
      sectionId: values.sectionId || undefined,
    };
  }

  return {
    requestedRole: "TEACHER" as const,
    ...base,
    employeeId: values.employeeId || undefined,
    departmentId: values.departmentId || undefined,
    department: values.department || undefined,
    qualification: values.qualification || undefined,
  };
}

/**
 * Which step owns a field, so an error can send the person to a screen that
 * actually has the input on it.
 *
 * Role-dependent, because `department` is asked on the academic step for a
 * student and the teaching step for a teacher — a flat map would send half of
 * them to a step that does not exist in their flow.
 */
export function stepForField(field: string, role: RequestedRole): StepId {
  if (field === "fullName" || field === "phone") return "personal";
  return role === "TEACHER" ? "teaching" : "academic";
}
