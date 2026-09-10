"use client";

import { Field } from "@/components/auth/form-parts";
import type { OnboardingValues } from "@/components/onboarding/onboarding-steps";

/**
 * The three field-collecting steps.
 *
 * They share a file because they share one shape — a responsive grid of the
 * existing `Field` control — and splitting three near-identical grids across
 * three files would hide how similar they are rather than reveal anything.
 *
 * `Field` is the auth form's control, reused rather than reinvented: it
 * already carries the label, the Optional marker, the error slot and the taller
 * sizing these full-page forms use.
 */

interface StepProps {
  values: OnboardingValues;
  errors: Record<string, string>;
  disabled?: boolean;
  onChange: (field: keyof OnboardingValues, value: string) => void;
}

/** One column below `sm`, never forced into two on a phone. */
const GRID = "grid gap-4 sm:grid-cols-2";

export function PersonalStep({ values, errors, disabled, onChange }: StepProps) {
  return (
    <div className={GRID}>
      <Field
        id="fullName"
        label="Full name"
        autoComplete="name"
        placeholder="Muhammad Ahmed"
        value={values.fullName}
        onChange={(e) => onChange("fullName", e.target.value)}
        error={errors.fullName}
        disabled={disabled}
        autoFocus
      />
      <Field
        id="phone"
        label="Phone"
        type="tel"
        autoComplete="tel"
        optional
        placeholder="+92 300 0000000"
        value={values.phone}
        onChange={(e) => onChange("phone", e.target.value)}
        error={errors.phone}
        disabled={disabled}
      />
    </div>
  );
}

export function AcademicStep({ values, errors, disabled, onChange }: StepProps) {
  return (
    <div className={GRID}>
      <Field
        id="studentId"
        label="Student ID"
        optional
        placeholder="2021-CS-101"
        value={values.studentId}
        onChange={(e) => onChange("studentId", e.target.value)}
        error={errors.studentId}
        disabled={disabled}
        autoFocus
      />
      <Field
        id="department"
        label="Department"
        optional
        placeholder="Computer Science"
        value={values.department}
        onChange={(e) => onChange("department", e.target.value)}
        error={errors.department}
        disabled={disabled}
      />
      <Field
        id="program"
        label="Program"
        optional
        placeholder="BSCS"
        value={values.program}
        onChange={(e) => onChange("program", e.target.value)}
        error={errors.program}
        disabled={disabled}
      />
      <Field
        id="academicSession"
        label="Academic session"
        optional
        placeholder="2024–2025"
        value={values.academicSession}
        onChange={(e) => onChange("academicSession", e.target.value)}
        error={errors.academicSession}
        disabled={disabled}
      />
      <Field
        id="semester"
        label="Semester"
        optional
        placeholder="3"
        value={values.semester}
        onChange={(e) => onChange("semester", e.target.value)}
        error={errors.semester}
        disabled={disabled}
      />
      <Field
        id="section"
        label="Section"
        optional
        placeholder="A"
        value={values.section}
        onChange={(e) => onChange("section", e.target.value)}
        error={errors.section}
        disabled={disabled}
      />
    </div>
  );
}

export function TeachingStep({ values, errors, disabled, onChange }: StepProps) {
  return (
    <div className={GRID}>
      <Field
        id="employeeId"
        label="Employee ID"
        optional
        placeholder="EMP-4821"
        value={values.employeeId}
        onChange={(e) => onChange("employeeId", e.target.value)}
        error={errors.employeeId}
        disabled={disabled}
        autoFocus
      />
      <Field
        id="department"
        label="Department"
        optional
        placeholder="Computer Science"
        value={values.department}
        onChange={(e) => onChange("department", e.target.value)}
        error={errors.department}
        disabled={disabled}
      />
      {/* The only long-form field either role has, so it gets the full width
          rather than being cramped into half of it. */}
      <div className="sm:col-span-2">
        <Field
          id="qualification"
          label="Qualification"
          optional
          placeholder="PhD in Computer Science"
          value={values.qualification}
          onChange={(e) => onChange("qualification", e.target.value)}
          error={errors.qualification}
          disabled={disabled}
        />
      </div>
    </div>
  );
}
