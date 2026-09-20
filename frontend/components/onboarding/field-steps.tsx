"use client";

import { Field } from "@/components/auth/form-parts";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SectionPicker } from "@/components/onboarding/section-picker";
import type { OnboardingValues } from "@/components/onboarding/onboarding-steps";
import type { OnboardingSection } from "@/lib/types/onboarding";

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

export function AcademicStep({
  values,
  errors,
  disabled,
  onChange,
  sections,
}: StepProps & { sections: OnboardingSection[] }) {
  return (
    <div className="flex flex-col gap-6">
      <div className="sm:max-w-xs">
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
      </div>

      {/* Five text boxes used to live here. They are one choice now: the
          section implies the department, programme, session and semester, and
          submit_onboarding() resolves them from it. */}
      <SectionPicker
        sections={sections}
        value={values.sectionId}
        onChange={(next) => onChange("sectionId", next)}
        error={errors.sectionId}
        disabled={disabled}
      />
    </div>
  );
}

export function TeachingStep({
  values,
  errors,
  disabled,
  onChange,
  departments,
}: StepProps & { departments: { id: string; name: string }[] }) {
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
      {/* A teacher is not placed automatically — an admin assigns them to
          specific subject/section pairs later — so this is context for the
          reviewer. It stays a free-text fallback when no department matches,
          because a new teacher may well precede their department's record. */}
      {departments.length > 0 ? (
        <div className="flex flex-col gap-2">
          <Label htmlFor="departmentId" className="text-foreground/90">
            Department
            <span className="font-normal text-muted-foreground">Optional</span>
          </Label>
          <Select
            items={departments.map((d) => ({ value: d.id, label: d.name }))}
            value={values.departmentId === "" ? null : values.departmentId}
            onValueChange={(next) => onChange("departmentId", (next as string | null) ?? "")}
          >
            <SelectTrigger
              id="departmentId"
              disabled={disabled}
              aria-invalid={errors.departmentId ? true : undefined}
              className="h-11 w-full rounded-lg px-3.5 data-[size=default]:h-11"
            >
              <SelectValue placeholder="Select department" />
            </SelectTrigger>
            <SelectContent align="start" alignItemWithTrigger={false} className="max-h-64">
              {departments.map((department) => (
                <SelectItem key={department.id} value={department.id}>
                  {department.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {errors.departmentId && (
            <p className="text-xs text-destructive">{errors.departmentId}</p>
          )}
        </div>
      ) : (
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
      )}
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
