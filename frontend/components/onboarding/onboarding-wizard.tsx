"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";

import { FormAlert } from "@/components/auth/form-parts";
import {
  AcademicStep,
  PersonalStep,
  TeachingStep,
} from "@/components/onboarding/field-steps";
import { OnboardingProgress } from "@/components/onboarding/onboarding-progress";
import type { OnboardingSection } from "@/lib/types/onboarding";
import {
  EMPTY_VALUES,
  stepForField,
  stepsFor,
  toSubmission,
  validateStep,
  type OnboardingValues,
  type StepId,
} from "@/components/onboarding/onboarding-steps";
import { ReviewStep } from "@/components/onboarding/review-step";
import { RoleStep } from "@/components/onboarding/role-step";
import { StepShell } from "@/components/onboarding/step-shell";
import { SuccessStep } from "@/components/onboarding/success-step";
import { onboardingSchema } from "@/lib/validators/onboarding.validators";
import type { RequestedRole } from "@/lib/types/auth";
import { cn } from "@/lib/utils";

/**
 * The onboarding wizard.
 *
 * Owns the state machine and nothing else — each screen is its own component,
 * and the per-step validation lives in onboarding-steps.ts beside the flow
 * definition.
 *
 * WHAT DID NOT CHANGE: the payload, the endpoint, the schema it is validated
 * against, and where it redirects. This is a rearrangement of one long form
 * into four screens; `toSubmission()` produces exactly the object the previous
 * single form posted, and it is re-checked against the full `onboardingSchema`
 * before it is sent.
 *
 * Values live here rather than in the steps, so moving backwards and forwards
 * preserves everything typed — going back to fix a name must not cost the six
 * academic fields entered after it.
 */
export function OnboardingWizard({ sections }: { sections: OnboardingSection[] }) {
  const router = useRouter();

  // Departments come from the same list rather than a second query: a teacher
  // only needs the ones that actually exist, and the sections already carry
  // them.
  const departments = useMemo(() => {
    const seen = new Map<string, string>();
    for (const section of sections) seen.set(section.department_id, section.department_name);
    return [...seen]
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [sections]);

  const [role, setRole] = useState<RequestedRole | null>(null);
  const [index, setIndex] = useState(0);
  // Which way the last move went, purely so the step can animate in from the
  // side it came from. Going back used to slide in from the right exactly like
  // going forward, which reads as another new screen rather than as a return.
  const [direction, setDirection] = useState<"forward" | "back">("forward");
  const [values, setValues] = useState<OnboardingValues>(EMPTY_VALUES);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const steps = stepsFor(role);
  const step = steps[Math.min(index, steps.length - 1)];

  function setField(field: keyof OnboardingValues, value: string) {
    setValues((prev) => ({ ...prev, [field]: value }));
    // Clear this field's error as soon as it is touched. Leaving it until the
    // next Continue means the message contradicts what is on screen.
    setErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  }

  function goTo(nextIndex: number) {
    setErrors({});
    setFormError(null);
    setDirection(nextIndex >= index ? "forward" : "back");
    setIndex(nextIndex);
    // The heading changes but the scroll position does not, so on a short
    // viewport the next step can open already scrolled past its own title.
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function handleNext() {
    if (step.id === "role") {
      if (!role) {
        setFormError("Choose a role to continue.");
        return;
      }
      goTo(index + 1);
      return;
    }

    if (step.id === "review") {
      void submit();
      return;
    }

    const stepErrors = validateStep(step.id, values);
    if (stepErrors) {
      setErrors(stepErrors);
      return;
    }
    goTo(index + 1);
  }

  function editStep(target: StepId) {
    const position = steps.findIndex((s) => s.id === target);
    if (position >= 0) goTo(position);
  }

  async function submit() {
    if (!role) return;
    setFormError(null);
    setErrors({});

    // The same schema the API enforces, run once more here so a problem is
    // shown against its own step rather than as a bare 422.
    const parsed = onboardingSchema.safeParse(toSubmission(role, values));
    if (!parsed.success) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "");
        if (key && !fieldErrors[key]) fieldErrors[key] = issue.message;
      }
      setErrors(fieldErrors);
      setFormError("Some details need checking before this can be submitted.");
      // Go to the step that owns the first failure, rather than reporting it on
      // a screen with no field to fix it on.
      const first = Object.keys(fieldErrors)[0];
      if (first) editStep(stepForField(first, role));
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/onboarding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      const json = await res.json();

      if (!res.ok) {
        setFormError(json.message ?? "Something went wrong. Please try again.");
        return;
      }

      // The success screen replaces the wizard rather than navigating away —
      // the router refresh below lets the proxy take over from here.
      setSubmitted(true);
      router.refresh();
    } catch {
      setFormError("Network error. Please check your connection and try again.");
    } finally {
      setSubmitting(false);
    }
  }

  if (submitted) {
    return <SuccessStep roleLabel={role === "TEACHER" ? "Teacher" : "Student"} />;
  }

  return (
    <div className="lg:grid lg:grid-cols-[12rem_1fr] lg:gap-14">
      {/*
        One stepper, rendered in the orientation that suits the width. Each is
        display:none at the other breakpoint, so only ever one is in the
        accessibility tree - two nav landmarks with the same label would be
        worse than none.
      */}
      <div className="mb-8 lg:hidden">
        <OnboardingProgress
          steps={steps}
          currentIndex={index}
          onStepSelect={(target) => goTo(target)}
        />
      </div>

      <div className="hidden lg:sticky lg:top-12 lg:block lg:self-start">
        <OnboardingProgress
          steps={steps}
          currentIndex={index}
          onStepSelect={(target) => goTo(target)}
          orientation="vertical"
        />
      </div>

      {/*
        Keyed on the step so the enter animation replays on each change. The
        movement is small and quick on purpose — this runs on every Continue,
        and anything longer than a couple of hundred milliseconds becomes a
        delay rather than a transition.
      */}
      <div
        key={step.id}
        className={cn(
          "motion-safe:animate-in motion-safe:fade-in-0 motion-safe:duration-200",
          direction === "forward"
            ? "motion-safe:slide-in-from-right-3"
            : "motion-safe:slide-in-from-left-3",
        )}
      >
        <StepShell
          stepNumber={index + 1}
          stepCount={steps.length}
          title={step.title}
          description={step.description}
          onBack={index > 0 ? () => goTo(index - 1) : undefined}
          onNext={handleNext}
          nextLabel={step.id === "review" ? "Submit application" : "Continue"}
          submitting={submitting}
          nextDisabled={step.id === "role" && !role}
        >
          <div className="flex flex-col gap-4">
            {formError && <FormAlert message={formError} />}

            {step.id === "role" && (
              <RoleStep
                value={role}
                onChange={(next) => {
                  setRole(next);
                  setFormError(null);
                }}
              />
            )}

            {step.id === "personal" && (
              <PersonalStep
                values={values}
                errors={errors}
                disabled={submitting}
                onChange={setField}
              />
            )}

            {step.id === "academic" && (
              <AcademicStep
                values={values}
                errors={errors}
                disabled={submitting}
                onChange={setField}
                sections={sections}
              />
            )}

            {step.id === "teaching" && (
              <TeachingStep
                values={values}
                errors={errors}
                disabled={submitting}
                onChange={setField}
                departments={departments}
              />
            )}

            {step.id === "review" && role && (
              <ReviewStep
                role={role}
                values={values}
                onEditStep={editStep}
                sections={sections}
                departments={departments}
              />
            )}
          </div>
        </StepShell>
      </div>
    </div>
  );
}
