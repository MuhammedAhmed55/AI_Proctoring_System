"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Send, Undo2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import type { EffectiveTestStatus } from "@/lib/types/teacher";

/**
 * Publishing is a single server call. Every precondition — a future start time,
 * a duration, at least one question, and a correct answer on each of them — is
 * checked inside teacher_publish_test(), so a test cannot be half-published if
 * one of them fails.
 */
export function PublishActions({
  testId,
  title,
  status,
  eligibleCount,
}: {
  testId: string;
  title: string;
  status: EffectiveTestStatus;
  eligibleCount: number;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [busy, setBusy] = useState(false);
  const [confirmPublish, setConfirmPublish] = useState(false);

  async function call(action: "publish" | "unpublish", successMessage: string) {
    setBusy(true);
    try {
      const res = await fetch(`/api/teacher/tests/${testId}/${action}`, { method: "POST" });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.message ?? "Something went wrong. Please try again.");
        return;
      }
      toast.success(successMessage);
      startTransition(() => router.refresh());
    } catch {
      toast.error("Network error. Please check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  const disabled = busy || isPending;

  if (status === "DRAFT") {
    return (
      <>
        <Button
          size="lg"
          disabled={disabled}
          onClick={() => setConfirmPublish(true)}
          className="gap-2"
        >
          {disabled ? (
            <Loader2 className="size-4 animate-spin" aria-hidden />
          ) : (
            <Send className="size-4" aria-hidden />
          )}
          Publish test
        </Button>

        <ConfirmDialog
          open={confirmPublish}
          onOpenChange={setConfirmPublish}
          tone="default"
          title="Publish this test?"
          description={
            <>
              <span className="font-medium text-foreground">{title}</span> becomes visible to{" "}
              <span className="font-medium text-foreground">
                {eligibleCount} eligible {eligibleCount === 1 ? "student" : "students"}
              </span>{" "}
              and opens automatically at the scheduled time. You can return it to draft until it
              starts.
            </>
          }
          confirmLabel="Publish test"
          onConfirm={() => call("publish", `"${title}" published`)}
        />
      </>
    );
  }

  if (status === "SCHEDULED") {
    return (
      <Button
        variant="outline"
        size="lg"
        disabled={disabled}
        onClick={() => call("unpublish", `"${title}" returned to draft`)}
        className="gap-2"
      >
        {disabled ? (
          <Loader2 className="size-4 animate-spin" aria-hidden />
        ) : (
          <Undo2 className="size-4" aria-hidden />
        )}
        Return to draft
      </Button>
    );
  }

  return null;
}
