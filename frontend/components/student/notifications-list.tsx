"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BellRing,
  CheckCheck,
  CircleCheck,
  CircleX,
  Flag,
  Loader2,
  MessageSquare,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import type { StudentNotification } from "@/lib/types/student";
import { cn, formatWhen } from "@/lib/utils";

/**
 * How each kind reads at a glance.
 *
 * A decision on an exam attempt is not the same news as a new test being
 * published, and a student scanning this list should be able to tell them
 * apart before reading a word. Kinds without an entry fall back to the plain
 * unread dot, so a new kind added to the enum degrades rather than crashing.
 */
const KIND_STYLES: Partial<
  Record<
    StudentNotification["kind"],
    { icon: typeof BellRing; className: string; label: string }
  >
> = {
  TEST_ACCEPTED: {
    icon: CircleCheck,
    className: "text-emerald-600 dark:text-emerald-400",
    label: "Accepted",
  },
  TEST_REJECTED: {
    icon: CircleX,
    className: "text-destructive",
    label: "Rejected",
  },
  PROCTORING_REVIEW_COMPLETED: {
    icon: Flag,
    className: "text-amber-600 dark:text-amber-400",
    label: "Under review",
  },
  TEACHER_FEEDBACK: {
    icon: MessageSquare,
    className: "text-sky-600 dark:text-sky-400",
    label: "Feedback",
  },
};

/**
 * Marking as read is the only write a student has on this table, and it is
 * enforced by a column grant: `authenticated` holds UPDATE on read_at alone
 * (migration 018), so an UPDATE touching anything else is refused by Postgres
 * before RLS is even reached.
 */
export function NotificationsList({ notifications }: { notifications: StudentNotification[] }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [busy, setBusy] = useState(false);

  const unread = notifications.filter((n) => n.read_at === null);

  async function markRead(ids: string[]) {
    if (ids.length === 0) return;
    setBusy(true);
    try {
      const res = await fetch("/api/student/notifications/read", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.message ?? "Could not update those notifications.");
        return;
      }
      startTransition(() => router.refresh());
    } catch {
      toast.error("Network error. Please check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  if (notifications.length === 0) {
    return (
      <EmptyState
        icon={BellRing}
        title="No notifications"
        description="You will be told here when a teacher publishes a test for you, when a result is ready, and when your attempt has been reviewed."
        variant="block"
      />
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {unread.length > 0 && (
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            {unread.length} unread {unread.length === 1 ? "notification" : "notifications"}
          </p>
          <Button
            variant="outline"
            size="lg"
            disabled={busy || isPending}
            onClick={() => markRead(unread.map((n) => n.id))}
            className="gap-1.5"
          >
            {busy || isPending ? (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            ) : (
              <CheckCheck className="size-4" aria-hidden />
            )}
            Mark all read
          </Button>
        </div>
      )}

      <ul className="flex flex-col divide-y divide-border rounded-lg border border-border">
        {notifications.map((n) => {
          const body = (
            <div className="flex w-full items-start gap-3 px-4 py-3.5 text-left">
              {(() => {
                const style = KIND_STYLES[n.kind];
                if (!style) {
                  return (
                    <span
                      aria-hidden
                      className={cn(
                        "mt-1.5 size-2 shrink-0 rounded-full",
                        n.read_at === null ? "bg-primary" : "bg-muted",
                      )}
                    />
                  );
                }
                const Icon = style.icon;
                return (
                  <Icon
                    aria-hidden
                    className={cn(
                      "mt-0.5 size-4 shrink-0",
                      n.read_at === null ? style.className : "text-muted-foreground",
                    )}
                  />
                );
              })()}
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span
                  className={cn(
                    "text-sm",
                    n.read_at === null ? "font-medium" : "text-muted-foreground",
                  )}
                >
                  {n.title}
                </span>
                {n.body && (
                  <span className="text-xs text-muted-foreground text-pretty">{n.body}</span>
                )}
              </div>
              <time
                dateTime={n.created_at}
                title={new Date(n.created_at).toLocaleString()}
                className="shrink-0 text-xs whitespace-nowrap text-muted-foreground"
              >
                {formatWhen(n.created_at)}
              </time>
            </div>
          );

          return (
            <li key={n.id}>
              {n.link ? (
                <Link
                  href={n.link}
                  onClick={() => n.read_at === null && markRead([n.id])}
                  className="flex transition-colors outline-none hover:bg-muted/40 focus-visible:bg-muted/40 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
                >
                  {body}
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={() => n.read_at === null && markRead([n.id])}
                  className="flex w-full transition-colors outline-none hover:bg-muted/40 focus-visible:bg-muted/40 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
                >
                  {body}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
