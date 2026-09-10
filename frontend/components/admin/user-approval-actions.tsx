"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, ChevronDown, Loader2, X } from "lucide-react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { Profile, Role } from "@/lib/types/auth";

/**
 * The decision, on the page where the evidence for it is.
 *
 * Approving was only reachable from the row menu on /admin/users — so an
 * administrator who opened someone's details to read their onboarding
 * submission, which is the whole reason to open it, then had to navigate back
 * and find the row again to act on what they had just read.
 *
 * Every endpoint here is the one the users table already calls. Nothing new is
 * granted: these are the same four admin routes, which re-check the caller's
 * role server-side.
 */
export function UserApprovalActions({ profile }: { profile: Profile }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState<null | "reject" | "deactivate">(null);

  const who = profile.full_name || profile.email;
  const requested = profile.requested_role;
  const disabled = busy || isPending;

  async function call(url: string, body: Record<string, unknown>, success: string) {
    setBusy(true);
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.message ?? "Something went wrong. Please try again.");
        return;
      }
      toast.success(success);
      startTransition(() => router.refresh());
    } catch {
      toast.error("Network error. Please check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  const approve = (role?: Role) =>
    call(
      "/api/admin/users/approve",
      role ? { userId: profile.id, role } : { userId: profile.id },
      `${who} approved as ${(role ?? requested ?? "user").toLowerCase()}`,
    );

  const setRole = (role: Role) =>
    call("/api/admin/users/role", { userId: profile.id, role }, `${who} is now a ${role.toLowerCase()}`);

  const setActive = (isActive: boolean) =>
    call(
      "/api/admin/users/active",
      { userId: profile.id, isActive },
      isActive ? `${who} reactivated` : `${who} deactivated`,
    );

  const pending = profile.status === "PENDING_APPROVAL";
  const rejected = profile.status === "REJECTED";
  const approved = profile.status === "APPROVED";
  const inactive = profile.status === "INACTIVE";

  // Someone who never finished onboarding has no requested role, so there is
  // nothing to approve them AS. Say that rather than offering a button that
  // cannot work.
  if ((pending || rejected) && !requested) {
    return (
      <p className="text-sm text-muted-foreground text-pretty">
        This account has not completed onboarding, so there is no application to approve yet.
      </p>
    );
  }

  const otherRole: Role = requested === "STUDENT" ? "TEACHER" : "STUDENT";

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        {(pending || rejected) && requested && (
          <>
            <Button onClick={() => approve()} disabled={disabled} className="gap-2">
              {disabled ? (
                <Loader2 className="size-4 animate-spin" aria-hidden />
              ) : (
                <Check className="size-4" aria-hidden />
              )}
              Approve as {requested.toLowerCase()}
            </Button>

            {/* The other role is a correction, not the expected path, so it
                lives behind the caret rather than beside the primary action. */}
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    variant="outline"
                    disabled={disabled}
                    aria-label="More approval options"
                    className="gap-1.5"
                  />
                }
              >
                More
                <ChevronDown className="size-4" aria-hidden />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuItem onClick={() => approve(otherRole)}>
                  Approve as {otherRole.toLowerCase()} instead
                </DropdownMenuItem>
                {pending && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      variant="destructive"
                      onClick={() => setConfirming("reject")}
                    >
                      <X className="size-4" aria-hidden />
                      Reject application
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        )}

        {(approved || inactive) && (
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button variant="outline" disabled={disabled} className="gap-1.5" />
              }
            >
              {disabled && <Loader2 className="size-4 animate-spin" aria-hidden />}
              Manage access
              <ChevronDown className="size-4" aria-hidden />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              {profile.role !== "STUDENT" && (
                <DropdownMenuItem onClick={() => setRole("STUDENT")}>
                  Change role to student
                </DropdownMenuItem>
              )}
              {profile.role !== "TEACHER" && (
                <DropdownMenuItem onClick={() => setRole("TEACHER")}>
                  Change role to teacher
                </DropdownMenuItem>
              )}
              <DropdownMenuSeparator />
              {inactive ? (
                <DropdownMenuItem onClick={() => setActive(true)}>
                  Reactivate account
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem
                  variant="destructive"
                  onClick={() => setConfirming("deactivate")}
                >
                  Deactivate account
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>

      <ConfirmDialog
        open={confirming === "reject"}
        onOpenChange={(open) => !open && setConfirming(null)}
        tone="destructive"
        title="Reject this application?"
        description={
          <>
            <span className="font-medium text-foreground">{who}</span> will be marked as rejected
            and will not gain access. You can approve them later.
          </>
        }
        confirmLabel="Reject application"
        onConfirm={() =>
          call("/api/admin/users/reject", { userId: profile.id }, `${who} rejected`)
        }
      />

      <ConfirmDialog
        open={confirming === "deactivate"}
        onOpenChange={(open) => !open && setConfirming(null)}
        tone="destructive"
        title="Deactivate this account?"
        description={
          <>
            <span className="font-medium text-foreground">{who}</span> will lose access
            immediately. Their data is kept and you can reactivate them at any time.
          </>
        }
        confirmLabel="Deactivate account"
        onConfirm={() => setActive(false)}
      />
    </>
  );
}
