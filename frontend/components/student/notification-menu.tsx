"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell, CheckCheck, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { KIND_STYLES } from "@/components/student/notification-kinds";
import type { StudentNotification } from "@/lib/types/student";
import { cn, formatWhen } from "@/lib/utils";

interface NotificationMenuProps {
  /** The most recent notifications — the panel shows a window, not the archive. */
  notifications: StudentNotification[];
  /**
   * Unread across the whole table, not just the window above, so the badge is
   * still right when more is unread than the panel can show.
   */
  unread: number;
  viewAllHref: string;
}

/**
 * The top bar's notification panel.
 *
 * Reads the same `notifications` table the notifications page does and writes
 * through the same endpoint, so marking something read here is read there on
 * the next render — there is one source of truth, not a panel with its own
 * copy of the news.
 *
 * Anchored to the bell through the existing Popover (Base UI), which portals
 * the popup: it cannot be clipped by an ancestor's overflow, it does not
 * reflow the page, and open-on-click, close-on-click-again, close-on-outside
 * and close-on-Escape all come from the primitive rather than being
 * re-implemented here.
 */
export function NotificationMenu({ notifications, unread, viewAllHref }: NotificationMenuProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [isPending, startTransition] = useTransition();

  const working = busy || isPending;

  /**
   * The unread count this component last marked against.
   *
   * The count itself is read on the server, so between a successful write and
   * the refresh that re-renders the layout there is a window where the dot is
   * still lit although nothing is unread any more. Holding the basis — rather
   * than a boolean — is what makes this self-expiring: the moment the server
   * reports a different count, the value below stops matching and the real
   * number takes over again. It bridges the round trip; it does not become a
   * second source of truth.
   */
  const [readBasis, setReadBasis] = useState<number | null>(null);
  const allMarkedRead = readBasis !== null && readBasis === unread;
  const effectiveUnread = allMarkedRead ? 0 : unread;

  async function markRead(payload: { ids?: string[]; all?: boolean }) {
    setBusy(true);
    try {
      const res = await fetch("/api/student/notifications/read", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.message ?? "Could not update those notifications.");
        return;
      }
      if (payload.all) setReadBasis(unread);
      // The layout counts unread on the server, so the refresh is what makes
      // the badge authoritative again.
      startTransition(() => router.refresh());
    } catch {
      toast.error("Network error. Please check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            variant="ghost"
            size="icon"
            className="relative"
            aria-label={
              effectiveUnread > 0 ? `Notifications, ${effectiveUnread} unread` : "Notifications"
            }
          />
        }
      >
        <Bell className="size-4" strokeWidth={1.75} aria-hidden />
        {/* Driven by the real unread count, so no dot means nothing is
            waiting. Ringed in the bar's own background so it stays legible
            wherever it lands on the icon. */}
        {effectiveUnread > 0 && (
          <span
            className="absolute top-1.5 right-1.5 size-2 rounded-full bg-destructive ring-2 ring-background"
            aria-hidden
          />
        )}
      </PopoverTrigger>

      <PopoverContent
        align="end"
        // The bell is a 32px control centred in the 64px header row, so it
        // sits 16px above the header's bottom border. Offsetting by that plus
        // a 4px gap drops the panel just below the rule instead of straddling
        // it, which is what makes it read as belonging to the header.
        sideOffset={20}
        // p-0 because the rows run edge to edge; the width is capped against
        // the viewport so the panel stays on screen on a narrow phone.
        className="w-[min(22rem,calc(100vw-1.5rem))] p-0"
      >
        <div className="flex items-center justify-between gap-2 border-b border-border/60 px-3 py-2.5">
          <p className="text-sm font-medium">Notifications</p>
          {/* Driven by the global count, not by what this window happens to
              hold: there can be unread notifications below the newest few. */}
          {effectiveUnread > 0 && (
            <Button
              variant="ghost"
              size="xs"
              disabled={working}
              onClick={() => markRead({ all: true })}
              className="gap-1.5 text-muted-foreground hover:text-foreground"
            >
              {working ? (
                <Loader2 className="size-3 animate-spin" aria-hidden />
              ) : (
                <CheckCheck className="size-3" aria-hidden />
              )}
              Mark all read
            </Button>
          )}
        </div>

        {notifications.length === 0 ? (
          <div className="flex flex-col items-center gap-1 px-6 py-10 text-center">
            <Bell className="size-5 text-muted-foreground/60" strokeWidth={1.5} aria-hidden />
            <p className="text-sm font-medium">You are all caught up</p>
            <p className="text-xs text-muted-foreground text-pretty">
              New tests, results and review decisions will appear here.
            </p>
          </div>
        ) : (
          <ul className="max-h-80 divide-y divide-border/60 overflow-y-auto">
            {notifications.map((n) => {
              const isUnread = n.read_at === null && !allMarkedRead;
              const style = KIND_STYLES[n.kind];
              const Icon = style?.icon;

              const body = (
                <span className="flex w-full items-start gap-2.5 px-3 py-2.5 text-left">
                  {Icon ? (
                    <Icon
                      aria-hidden
                      className={cn(
                        "mt-0.5 size-4 shrink-0",
                        isUnread ? style.className : "text-muted-foreground",
                      )}
                    />
                  ) : (
                    <span
                      aria-hidden
                      className={cn(
                        "mt-1.5 size-2 shrink-0 rounded-full",
                        isUnread ? "bg-primary" : "bg-muted",
                      )}
                    />
                  )}
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span
                      className={cn(
                        "truncate text-sm",
                        isUnread ? "font-medium" : "text-muted-foreground",
                      )}
                    >
                      {n.title}
                    </span>
                    {n.body && (
                      <span className="line-clamp-2 text-xs text-muted-foreground text-pretty">
                        {n.body}
                      </span>
                    )}
                    <span className="text-[11px] text-muted-foreground/80">
                      {formatWhen(n.created_at)}
                    </span>
                  </span>
                  {/* The read/unread distinction is carried by weight, colour
                      and the row tint; this is the unambiguous version of it
                      for anyone scanning down the right edge. */}
                  {isUnread && (
                    <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary" aria-hidden />
                  )}
                </span>
              );

              const rowClass = cn(
                "flex w-full transition-colors duration-(--duration-fast) outline-none hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset",
                isUnread && "bg-primary/5",
              );

              return (
                <li key={n.id}>
                  {n.link ? (
                    <Link
                      href={n.link}
                      className={rowClass}
                      onClick={() => {
                        setOpen(false);
                        if (isUnread) markRead({ ids: [n.id] });
                      }}
                    >
                      {body}
                    </Link>
                  ) : (
                    <button
                      type="button"
                      className={rowClass}
                      disabled={!isUnread || working}
                      onClick={() => markRead({ ids: [n.id] })}
                    >
                      {body}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        <div className="border-t border-border/60 p-1">
          <Link
            href={viewAllHref}
            onClick={() => setOpen(false)}
            className="flex items-center justify-center rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground transition-colors duration-(--duration-fast) outline-none hover:bg-muted/50 hover:text-foreground focus-visible:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            View all notifications
          </Link>
        </div>
      </PopoverContent>
    </Popover>
  );
}
