"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ClipboardList, MoreHorizontal } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { DataTable, type Column } from "@/components/shared/data-table";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { SegmentedTabPanel, SegmentedTabs } from "@/components/shared/segmented-tabs";
import { TestStatusBadge } from "@/components/teacher/test-status-badge";
import {
  effectiveTestStatus,
  type EffectiveTestStatus,
  type TestWithContext,
} from "@/lib/types/teacher";
import { formatDateTime } from "@/lib/utils";

type TabId = "all" | "upcoming" | "live" | "completed" | "drafts";

const TAB_STATUS: Record<Exclude<TabId, "all">, EffectiveTestStatus> = {
  upcoming: "SCHEDULED",
  live: "LIVE",
  completed: "COMPLETED",
  drafts: "DRAFT",
};

export function TestsTable({ tests }: { tests: TestWithContext[] }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [tab, setTab] = useState<TabId>("all");
  const [search, setSearch] = useState("");
  const [pendingDelete, setPendingDelete] = useState<TestWithContext | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Recomputed per render rather than stored, so a test flips to Live at its
  // start time without the row needing to be refetched.
  const statuses = useMemo(() => {
    const now = new Date();
    return new Map(tests.map((t) => [t.id, effectiveTestStatus(t, now)]));
  }, [tests]);

  const counts = useMemo(() => {
    const tally: Record<TabId, number> = {
      all: tests.length,
      upcoming: 0,
      live: 0,
      completed: 0,
      drafts: 0,
    };
    for (const test of tests) {
      const status = statuses.get(test.id);
      if (status === "SCHEDULED") tally.upcoming += 1;
      else if (status === "LIVE") tally.live += 1;
      else if (status === "COMPLETED") tally.completed += 1;
      else if (status === "DRAFT") tally.drafts += 1;
    }
    return tally;
  }, [tests, statuses]);

  const rows = useMemo(() => {
    const term = search.trim().toLowerCase();
    return tests.filter((test) => {
      if (tab !== "all" && statuses.get(test.id) !== TAB_STATUS[tab]) return false;
      if (!term) return true;
      return (
        test.title.toLowerCase().includes(term) ||
        (test.subject?.code ?? "").toLowerCase().includes(term) ||
        (test.subject?.title ?? "").toLowerCase().includes(term) ||
        (test.section?.name ?? "").toLowerCase().includes(term)
      );
    });
  }, [tests, tab, search, statuses]);

  async function act(url: string, method: string, testId: string, successMessage: string) {
    setBusyId(testId);
    try {
      const res = await fetch(url, { method });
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
      setBusyId(null);
    }
  }

  const columns: Column<TestWithContext>[] = [
    {
      key: "title",
      header: "Test",
      cell: (row) => (
        <div className="flex min-w-0 flex-col">
          <Link
            href={`/teacher/tests/${row.id}`}
            className="truncate rounded-md font-medium outline-none hover:text-primary hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            {row.title}
          </Link>
          <span className="truncate text-xs text-muted-foreground">
            {row.question_count} {row.question_count === 1 ? "question" : "questions"} ·{" "}
            {row.total_marks} marks
          </span>
        </div>
      ),
    },
    {
      key: "subject",
      header: "Subject",
      hideOnMobile: true,
      cell: (row) => (
        <div className="flex flex-col">
          <span className="font-mono text-xs text-muted-foreground">
            {row.subject?.code ?? "—"}
          </span>
          <span className="truncate text-sm text-muted-foreground">
            {row.subject?.title ?? "—"}
          </span>
        </div>
      ),
    },
    {
      key: "section",
      header: "Section",
      hideOnMobile: true,
      cell: (row) => (
        <span className="text-sm text-muted-foreground">{row.section?.name ?? "—"}</span>
      ),
    },
    {
      key: "schedule",
      header: "Starts",
      hideOnMobile: true,
      cell: (row) => (
        <span className="text-sm whitespace-nowrap text-muted-foreground">
          {row.scheduled_at ? formatDateTime(row.scheduled_at) : "Not scheduled"}
          {row.duration_minutes ? ` · ${row.duration_minutes}m` : ""}
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      skeleton: "pill",
      cell: (row) => <TestStatusBadge status={statuses.get(row.id) ?? "DRAFT"} />,
    },
    {
      key: "actions",
      header: "Actions",
      className: "w-14 text-right",
      skeleton: "actions",
      cell: (row) => {
        const status = statuses.get(row.id) ?? "DRAFT";
        const editable = status === "DRAFT" || status === "SCHEDULED";
        return (
          <div className="flex justify-end">
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="size-9 sm:size-7"
                    disabled={busyId === row.id}
                    aria-label={`Actions for ${row.title}`}
                  />
                }
              >
                <MoreHorizontal className="size-4" aria-hidden />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                <DropdownMenuItem render={<Link href={`/teacher/tests/${row.id}`} />}>
                  {editable ? "Edit test" : "View test"}
                </DropdownMenuItem>
                <DropdownMenuItem
                  render={<Link href={`/teacher/results?test=${row.id}`} />}
                >
                  View results
                </DropdownMenuItem>

                {status === "DRAFT" && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      onClick={() =>
                        act(
                          `/api/teacher/tests/${row.id}/publish`,
                          "POST",
                          row.id,
                          `"${row.title}" published`,
                        )
                      }
                    >
                      Publish test
                    </DropdownMenuItem>
                  </>
                )}

                {status === "SCHEDULED" && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      onClick={() =>
                        act(
                          `/api/teacher/tests/${row.id}/unpublish`,
                          "POST",
                          row.id,
                          `"${row.title}" returned to draft`,
                        )
                      }
                    >
                      Return to draft
                    </DropdownMenuItem>
                  </>
                )}

                {status !== "LIVE" && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      variant="destructive"
                      onClick={() => setPendingDelete(row)}
                    >
                      Delete test
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        );
      },
    },
  ];

  const TABS = [
    { id: "all" as const, label: "All", count: counts.all },
    { id: "upcoming" as const, label: "Upcoming", count: counts.upcoming },
    { id: "live" as const, label: "Live", count: counts.live },
    { id: "completed" as const, label: "Completed", count: counts.completed },
    { id: "drafts" as const, label: "Drafts", count: counts.drafts },
  ];

  const emptyCopy: Record<TabId, { title: string; description: string }> = {
    all: {
      title: "No tests yet",
      description: "Create your first test for one of your assigned subjects.",
    },
    upcoming: {
      title: "No upcoming tests",
      description: "Published tests scheduled in the future will appear here.",
    },
    live: {
      title: "No tests running",
      description: "A test appears here while students are sitting it.",
    },
    completed: {
      title: "No completed tests",
      description: "Tests appear here once their scheduled window has passed.",
    },
    drafts: {
      title: "No drafts",
      description: "Drafts are only visible to you and are never shown to students.",
    },
  };

  return (
    <div className="flex flex-col gap-5">
      <SegmentedTabs tabs={TABS} value={tab} onChange={setTab} aria-label="Test status" />

      <SegmentedTabPanel id={tab}>
        <DataTable
          columns={columns}
          rows={rows}
          rowKey={(row) => row.id}
          loading={isPending}
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder="Search tests..."
          onRefresh={() => startTransition(() => router.refresh())}
          emptyIcon={ClipboardList}
          emptyTitle={emptyCopy[tab].title}
          emptyDescription={emptyCopy[tab].description}
        />
      </SegmentedTabPanel>

      <ConfirmDialog
        open={pendingDelete !== null}
        onOpenChange={(next) => !next && setPendingDelete(null)}
        title="Delete this test?"
        description={
          <>
            <span className="font-medium text-foreground">{pendingDelete?.title}</span> and all of
            its questions will be permanently removed. This cannot be undone.
          </>
        }
        confirmLabel="Delete test"
        onConfirm={async () => {
          if (!pendingDelete) return;
          await act(
            `/api/teacher/tests/${pendingDelete.id}`,
            "DELETE",
            pendingDelete.id,
            `"${pendingDelete.title}" deleted`,
          );
          setPendingDelete(null);
        }}
      />
    </div>
  );
}
