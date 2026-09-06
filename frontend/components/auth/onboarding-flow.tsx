"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Check, GraduationCap, Loader2, UserRound } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Field, FormAlert } from "@/components/auth/form-parts";
import type { RequestedRole } from "@/lib/types/auth";
import { onboardingSchema } from "@/lib/validators/onboarding.validators";
import { cn } from "@/lib/utils";

type FormValues = {
  fullName: string;
  phone: string;
  studentId: string;
  department: string;
  program: string;
  academicSession: string;
  semester: string;
  section: string;
  employeeId: string;
  qualification: string;
};

const EMPTY_VALUES: FormValues = {
  fullName: "",
  phone: "",
  studentId: "",
  department: "",
  program: "",
  academicSession: "",
  semester: "",
  section: "",
  employeeId: "",
  qualification: "",
};

const ROLE_OPTIONS = [
  {
    role: "STUDENT" as const,
    icon: UserRound,
    title: "I am a Student",
    description: "Take proctored exams assigned by your department.",
    points: ["Sit monitored exams", "View your own results"],
  },
  {
    role: "TEACHER" as const,
    icon: GraduationCap,
    title: "I am a Teacher",
    description: "Create assessments and review integrity reports.",
    points: ["Create and schedule exams", "Review flagged sessions"],
  },
];

function StepIndicator({ step }: { step: 1 | 2 }) {
  return (
    <div className="flex items-center gap-3">
      {([1, 2] as const).map((n) => {
        const isDone = step > n;
        const isCurrent = step === n;
        return (
          <div key={n} className="flex items-center gap-3">
            <span
              className={cn(
                "flex size-7 items-center justify-center rounded-full text-xs font-semibold transition-colors",
                isDone && "bg-primary text-primary-foreground",
                isCurrent && "bg-primary/12 text-primary ring-2 ring-primary/30",
                !isDone && !isCurrent && "bg-muted text-muted-foreground",
              )}
            >
              {isDone ? <Check className="size-3.5" strokeWidth={3} /> : n}
            </span>
            {n === 1 && <span className="h-px w-8 bg-border sm:w-12" />}
          </div>
        );
      })}
      <span className="ml-1 text-sm text-muted-foreground">
        {step === 1 ? "Choose your role" : "Your details"}
      </span>
    </div>
  );
}

export function OnboardingFlow() {
  const router = useRouter();
  const [role, setRole] = useState<RequestedRole | null>(null);
  const [values, setValues] = useState<FormValues>(EMPTY_VALUES);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  function update(id: keyof FormValues) {
    return (e: { target: { value: string } }) =>
      setValues((prev) => ({ ...prev, [id]: e.target.value }));
  }

  function toInput() {
    const base = { fullName: values.fullName, phone: values.phone || undefined };
    if (role === "STUDENT") {
      return {
        requestedRole: "STUDENT" as const,
        ...base,
        studentId: values.studentId || undefined,
        department: values.department || undefined,
        program: values.program || undefined,
        academicSession: values.academicSession || undefined,
        semester: values.semester || undefined,
        section: values.section || undefined,
      };
    }
    return {
      requestedRole: "TEACHER" as const,
      ...base,
      employeeId: values.employeeId || undefined,
      department: values.department || undefined,
      qualification: values.qualification || undefined,
    };
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);
    setFieldErrors({});

    const parsed = onboardingSchema.safeParse(toInput());
    if (!parsed.success) {
      setFieldErrors(parsed.error.flatten().fieldErrors);
      return;
    }

    setIsSubmitting(true);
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

      router.push(json.data.redirectTo);
      router.refresh();
    } catch {
      setFormError("Network error. Please check your connection and try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  if (!role) {
    return (
      <div className="flex flex-col gap-8">
        <StepIndicator step={1} />

        <header className="flex flex-col gap-2">
          <h1 className="text-2xl font-bold tracking-tight">How will you use ProctorAI?</h1>
          <p className="text-muted-foreground text-pretty">
            Choose the role you&apos;re requesting. An administrator reviews and approves every
            account before access is granted.
          </p>
        </header>

        <div className="grid gap-4 sm:grid-cols-2">
          {ROLE_OPTIONS.map((option) => (
            <button
              key={option.role}
              type="button"
              onClick={() => setRole(option.role)}
              className="group flex flex-col gap-4 rounded-xl bg-card p-6 text-left ring-1 ring-foreground/10 transition-all duration-200 hover:-translate-y-1 hover:shadow-lg hover:shadow-primary/8 hover:ring-primary/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <span className="flex size-11 items-center justify-center rounded-lg bg-primary/10 text-primary transition-colors group-hover:bg-primary/15">
                <option.icon className="size-5.5" strokeWidth={1.75} />
              </span>
              <div className="flex flex-col gap-1.5">
                <h2 className="font-semibold">{option.title}</h2>
                <p className="text-sm text-muted-foreground text-pretty">{option.description}</p>
              </div>
              <ul className="mt-auto flex flex-col gap-1.5 pt-1">
                {option.points.map((point) => (
                  <li key={point} className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Check className="size-3.5 shrink-0 text-primary" strokeWidth={2.5} />
                    {point}
                  </li>
                ))}
              </ul>
            </button>
          ))}
        </div>
      </div>
    );
  }

  const isStudent = role === "STUDENT";

  return (
    <div className="flex flex-col gap-8">
      <StepIndicator step={2} />

      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-bold tracking-tight">
          {isStudent ? "Student details" : "Teacher details"}
        </h1>
        <p className="text-muted-foreground text-pretty">
          This information is submitted to your administrator for review.
        </p>
      </header>

      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-6">
        {formError && <FormAlert message={formError} />}

        <section className="flex flex-col gap-5 rounded-xl bg-card p-6 ring-1 ring-foreground/10">
          <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
            Personal
          </h2>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field
              id="fullName"
              label="Full name"
              autoComplete="name"
              value={values.fullName}
              onChange={update("fullName")}
              error={fieldErrors.fullName?.[0]}
              disabled={isSubmitting}
            />
            <Field
              id="phone"
              label="Phone"
              type="tel"
              autoComplete="tel"
              optional
              value={values.phone}
              onChange={update("phone")}
              disabled={isSubmitting}
            />
          </div>
        </section>

        <section className="flex flex-col gap-5 rounded-xl bg-card p-6 ring-1 ring-foreground/10">
          <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
            {isStudent ? "Academic" : "Professional"}
          </h2>

          {isStudent ? (
            <div className="grid gap-5 sm:grid-cols-2">
              <Field
                id="studentId"
                label="Student ID"
                optional
                value={values.studentId}
                onChange={update("studentId")}
                disabled={isSubmitting}
              />
              <Field
                id="department"
                label="Department"
                optional
                value={values.department}
                onChange={update("department")}
                disabled={isSubmitting}
              />
              <Field
                id="program"
                label="Program"
                optional
                value={values.program}
                onChange={update("program")}
                disabled={isSubmitting}
              />
              <Field
                id="academicSession"
                label="Academic session"
                optional
                placeholder="2024–2025"
                value={values.academicSession}
                onChange={update("academicSession")}
                disabled={isSubmitting}
              />
              <Field
                id="semester"
                label="Semester"
                optional
                value={values.semester}
                onChange={update("semester")}
                disabled={isSubmitting}
              />
              <Field
                id="section"
                label="Section"
                optional
                value={values.section}
                onChange={update("section")}
                disabled={isSubmitting}
              />
            </div>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2">
              <Field
                id="employeeId"
                label="Employee / staff ID"
                optional
                value={values.employeeId}
                onChange={update("employeeId")}
                disabled={isSubmitting}
              />
              <Field
                id="department"
                label="Department"
                optional
                value={values.department}
                onChange={update("department")}
                disabled={isSubmitting}
              />
              <div className="sm:col-span-2">
                <Field
                  id="qualification"
                  label="Qualification"
                  optional
                  placeholder="e.g. PhD in Computer Science"
                  value={values.qualification}
                  onChange={update("qualification")}
                  disabled={isSubmitting}
                />
              </div>
            </div>
          )}
        </section>

        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
          <Button
            type="button"
            variant="ghost"
            onClick={() => setRole(null)}
            disabled={isSubmitting}
            className="h-11 gap-2 text-sm"
          >
            <ArrowLeft className="size-4" />
            Back
          </Button>
          <Button type="submit" disabled={isSubmitting} className="h-11 gap-2 text-sm sm:px-8">
            {isSubmitting && <Loader2 className="size-4 animate-spin" />}
            {isSubmitting ? "Submitting…" : "Submit Application"}
          </Button>
        </div>
      </form>
    </div>
  );
}
