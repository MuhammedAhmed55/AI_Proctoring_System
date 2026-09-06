"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Loader2, UserPlus } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { SelectField, TextField, type SelectOption } from "@/components/shared/field";
import { FormAlert } from "@/components/auth/form-parts";
import { cn } from "@/lib/utils";

export interface CreateUserOptions {
  departments: SelectOption[];
  programs: SelectOption[];
  sessions: SelectOption[];
  sections: SelectOption[];
}

type Role = "STUDENT" | "TEACHER";

const EMPTY = {
  email: "",
  fullName: "",
  password: "",
  phone: "",
  studentId: "",
  departmentId: "",
  programId: "",
  academicSessionId: "",
  sectionId: "",
  employeeId: "",
  qualification: "",
};

/**
 * Admin-provisioned accounts. The server creates the auth.users row with the
 * service-role key and then fills the profile in through
 * public.admin_create_user(), so this form never touches privileged
 * credentials and never bypasses the approval rules — it only chooses whether
 * the new account starts APPROVED or PENDING_APPROVAL.
 */
export function CreateUserDialog({ options }: { options: CreateUserOptions }) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const [role, setRole] = useState<Role>("STUDENT");
  const [status, setStatus] = useState<"APPROVED" | "PENDING_APPROVAL">("APPROVED");
  const [values, setValues] = useState({ ...EMPTY });
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const set = (key: keyof typeof EMPTY) => (next: string) =>
    setValues((prev) => ({ ...prev, [key]: next }));

  function openDialog() {
    setValues({ ...EMPTY });
    setRole("STUDENT");
    setStatus("APPROVED");
    setError(null);
    setOpen(true);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/admin/users/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...values, role, status }),
      });
      const json = await res.json();

      if (!res.ok) {
        const fieldMsg = json.fieldErrors
          ? Object.values(json.fieldErrors as Record<string, string[]>)
              .flat()
              .join(" ")
          : null;
        setError(fieldMsg || json.message || "Something went wrong. Please try again.");
        return;
      }

      setOpen(false);
      toast.success(`${values.fullName} added`, {
        description:
          status === "APPROVED"
            ? `Signed up as a ${role.toLowerCase()} and approved.`
            : `Created as a ${role.toLowerCase()}, awaiting approval.`,
      });
      startTransition(() => router.refresh());
    } catch {
      setError("Network error. Please check your connection and try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <Button size="lg" onClick={openDialog} className="gap-1.5">
        <UserPlus className="size-4" aria-hidden />
        Add user
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Add user</DialogTitle>
            <DialogDescription>
              Creates the account and its academic placement in one step. The person signs in with
              the email and password you set here.
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={handleSubmit}
            noValidate
            className="flex max-h-[60vh] flex-col gap-4 overflow-y-auto"
          >
            {error && <FormAlert message={error} />}

            <RoleToggle value={role} onChange={setRole} disabled={submitting} />

            <TextField
              label="Full name"
              value={values.fullName}
              onChange={set("fullName")}
              placeholder="Ayesha Khan"
              required
            />
            <TextField
              label="Email"
              value={values.email}
              onChange={set("email")}
              placeholder="ayesha.khan@university.edu"
              required
            />
            <TextField
              label="Temporary password"
              value={values.password}
              onChange={set("password")}
              placeholder="At least 8 characters"
              required
              hint="Share this with the user so they can sign in and change it."
            />
            <TextField
              label="Phone"
              value={values.phone}
              onChange={set("phone")}
              placeholder="+92 300 0000000"
            />

            <SelectField
              label="Account status"
              value={status}
              onChange={(next) => setStatus(next as typeof status)}
              required
              options={[
                { value: "APPROVED", label: "Approved — can sign in immediately" },
                { value: "PENDING_APPROVAL", label: "Pending approval — needs approving first" },
              ]}
            />

            {role === "STUDENT" ? (
              <>
                <TextField
                  label="Student ID"
                  value={values.studentId}
                  onChange={set("studentId")}
                  placeholder="FA22-BSCS-014"
                />
                <SelectField
                  label="Department"
                  value={values.departmentId}
                  onChange={set("departmentId")}
                  options={options.departments}
                  emptyHint="Create a department under Academic first."
                />
                <SelectField
                  label="Program"
                  value={values.programId}
                  onChange={set("programId")}
                  options={options.programs}
                  emptyHint="Create a program under Academic first."
                />
                <SelectField
                  label="Academic session"
                  value={values.academicSessionId}
                  onChange={set("academicSessionId")}
                  options={options.sessions}
                  emptyHint="Create an academic session under Academic first."
                />
                <SelectField
                  label="Section"
                  value={values.sectionId}
                  onChange={set("sectionId")}
                  options={options.sections}
                  emptyHint="Create a section under Academic first."
                  hint="Choosing a section also enrols the student in it."
                />
              </>
            ) : (
              <>
                <TextField
                  label="Employee ID"
                  value={values.employeeId}
                  onChange={set("employeeId")}
                  placeholder="EMP-2043"
                />
                <SelectField
                  label="Department"
                  value={values.departmentId}
                  onChange={set("departmentId")}
                  options={options.departments}
                  emptyHint="Create a department under Academic first."
                />
                <TextField
                  label="Qualification"
                  value={values.qualification}
                  onChange={set("qualification")}
                  placeholder="PhD Computer Science"
                />
              </>
            )}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                size="lg"
                onClick={() => setOpen(false)}
                disabled={submitting}
              >
                Cancel
              </Button>
              <Button type="submit" size="lg" disabled={submitting} className="gap-2">
                {submitting && <Loader2 className="size-4 animate-spin" aria-hidden />}
                Create {role.toLowerCase()}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

function RoleToggle({
  value,
  onChange,
  disabled,
}: {
  value: Role;
  onChange: (role: Role) => void;
  disabled: boolean;
}) {
  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm leading-none font-medium">Role</span>
      <div
        role="radiogroup"
        aria-label="Role"
        className="inline-flex items-center gap-1 rounded-lg bg-muted p-1"
      >
        {(["STUDENT", "TEACHER"] as const).map((option) => {
          const active = option === value;
          return (
            <label
              key={option}
              className={cn(
                "inline-flex h-8 flex-1 cursor-pointer items-center justify-center rounded-md px-3 text-sm font-medium capitalize transition-colors",
                "has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
                active
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <input
                type="radio"
                name="new-user-role"
                value={option}
                checked={active}
                disabled={disabled}
                onChange={() => onChange(option)}
                className="sr-only"
              />
              {option.toLowerCase()}
            </label>
          );
        })}
      </div>
    </div>
  );
}
