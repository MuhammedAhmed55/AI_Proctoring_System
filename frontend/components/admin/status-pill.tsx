import { GraduationCap, ShieldCheck, User, Users } from "lucide-react";

import type { AccountStatus, Role } from "@/lib/types/auth";
import { cn } from "@/lib/utils";

/**
 * Soft-tinted status pill (light fill + darker text), per the canonical table
 * reference — not a hard-coloured badge.
 */
const STATUS_STYLES: Record<AccountStatus, { label: string; className: string }> = {
  APPROVED: {
    label: "Active",
    className: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-400",
  },
  PENDING_APPROVAL: {
    label: "Pending",
    className: "bg-amber-500/12 text-amber-700 dark:text-amber-400",
  },
  ONBOARDING_REQUIRED: {
    label: "Onboarding",
    className: "bg-sky-500/12 text-sky-700 dark:text-sky-400",
  },
  REJECTED: {
    label: "Rejected",
    className: "bg-destructive/12 text-destructive",
  },
  INACTIVE: {
    label: "Inactive",
    className: "bg-muted text-muted-foreground",
  },
};

export function StatusPill({ status }: { status: AccountStatus }) {
  const style = STATUS_STYLES[status];
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium",
        style.className,
      )}
    >
      {style.label}
    </span>
  );
}

/**
 * Icon-before-label for the role column — the reference calls these out as
 * functional (scan the column without reading), not decorative.
 */
const ROLE_ICONS = {
  ADMIN: { icon: Users, label: "Admin" },
  TEACHER: { icon: GraduationCap, label: "Teacher" },
  STUDENT: { icon: User, label: "Student" },
} as const;

export function RoleCell({ role }: { role: Role | null }) {
  if (!role) {
    return <span className="text-sm text-muted-foreground">—</span>;
  }
  const { icon: Icon, label } = ROLE_ICONS[role];
  return (
    <span className="inline-flex items-center gap-2 text-sm">
      <Icon className="size-4 text-muted-foreground" strokeWidth={1.75} />
      {label}
    </span>
  );
}

/** Requested role, shown while a user is still pending. */
export function RequestedRoleCell({ role }: { role: Role | null }) {
  if (!role) return <span className="text-sm text-muted-foreground">—</span>;
  const { icon: Icon, label } = ROLE_ICONS[role];
  return (
    <span className="inline-flex items-center gap-2 text-sm text-muted-foreground">
      <Icon className="size-4" strokeWidth={1.75} />
      {label}
      <ShieldCheck className="size-3.5 opacity-0" aria-hidden />
    </span>
  );
}
