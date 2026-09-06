"use client";

import type { ReactNode } from "react";
import { ChevronLeft, ChevronRight, Inbox, Plus, RefreshCw, Search } from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { EmptyState } from "@/components/shared/empty-state";
import { cn } from "@/lib/utils";

export interface Column<T> {
  key: string;
  header: string;
  cell: (row: T) => ReactNode;
  className?: string;
  /** Hide below the sm breakpoint, for columns that aren't essential on phones. */
  hideOnMobile?: boolean;
  /** Shape the skeleton mirrors, so nothing reflows when data lands. */
  skeleton?: "identity" | "pill" | "text" | "actions";
}

interface DataTableProps<T> {
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  loading?: boolean;

  total?: number;
  page?: number;
  pageSize?: number;
  onPageChange?: (page: number) => void;
  onPageSizeChange?: (size: number) => void;

  search?: string;
  onSearchChange?: (value: string) => void;
  searchPlaceholder?: string;

  onRefresh?: () => void;
  addLabel?: string;
  onAdd?: () => void;

  filters?: ReactNode;
  emptyIcon?: LucideIcon;
  emptyTitle?: string;
  emptyDescription?: string;
}

const PAGE_SIZES = ["10", "25", "50"];
const SKELETON_ROWS = 5;

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  loading = false,
  total,
  page = 1,
  pageSize = 10,
  onPageChange,
  onPageSizeChange,
  search,
  onSearchChange,
  searchPlaceholder = "Search...",
  onRefresh,
  addLabel,
  onAdd,
  filters,
  emptyIcon = Inbox,
  emptyTitle = "Nothing here yet",
  emptyDescription = "Records you add will appear here.",
}: DataTableProps<T>) {
  const count = total ?? rows.length;
  const pageCount = Math.max(1, Math.ceil(count / pageSize));
  const first = count === 0 ? 0 : (page - 1) * pageSize + 1;
  const last = Math.min(page * pageSize, count);

  const hasToolbar = Boolean(onSearchChange || filters || onRefresh || onAdd || onPageSizeChange);

  return (
    <div className="flex flex-col gap-4">
      {hasToolbar && (
        // Toolbar stays interactive during load so a slow request can't trap
        // the user with no way to refine or retry.
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="flex flex-1 flex-wrap items-center gap-2">
            {onSearchChange && (
              <div className="relative w-full sm:max-w-xs">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden
                />
                <Input
                  value={search ?? ""}
                  onChange={(e) => onSearchChange(e.target.value)}
                  placeholder={searchPlaceholder}
                  aria-label={searchPlaceholder}
                  className="h-9 pl-9"
                />
              </div>
            )}
            {filters}
          </div>

          <div className="flex items-center gap-2">
            {onPageSizeChange && (
              <Select
                value={String(pageSize)}
                onValueChange={(next) => onPageSizeChange(Number(next))}
              >
                <SelectTrigger aria-label="Rows per page" className="h-9 data-[size=default]:h-9">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent align="start" alignItemWithTrigger={false}>
                  {PAGE_SIZES.map((size) => (
                    <SelectItem key={size} value={size}>
                      {size} rows
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            {onRefresh && (
              <Button variant="outline" size="lg" onClick={onRefresh} className="gap-2">
                <RefreshCw className={cn("size-4", loading && "animate-spin")} aria-hidden />
                <span className="sr-only sm:not-sr-only">Refresh</span>
              </Button>
            )}
            {onAdd && addLabel && (
              <Button size="lg" onClick={onAdd} className="gap-1.5">
                <Plus className="size-4" aria-hidden />
                {addLabel}
              </Button>
            )}
          </div>
        </div>
      )}

      <div className="overflow-hidden rounded-lg border border-border bg-card">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/40">
                {columns.map((col) => (
                  <th
                    key={col.key}
                    scope="col"
                    className={cn(
                      "px-4 py-2.5 text-left text-xs font-medium tracking-wide text-muted-foreground uppercase",
                      col.hideOnMobile && "hidden sm:table-cell",
                      col.className,
                    )}
                  >
                    {col.header}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody>
              {loading ? (
                Array.from({ length: SKELETON_ROWS }).map((_, i) => (
                  <tr key={i} className="border-b border-border last:border-0">
                    {columns.map((col) => (
                      <td
                        key={col.key}
                        className={cn(
                          "px-4 py-3",
                          col.hideOnMobile && "hidden sm:table-cell",
                          col.className,
                        )}
                      >
                        <SkeletonCell kind={col.skeleton} />
                      </td>
                    ))}
                  </tr>
                ))
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={columns.length}>
                    <EmptyState
                      icon={emptyIcon}
                      title={emptyTitle}
                      description={emptyDescription}
                      action={
                        onAdd && addLabel ? (
                          <Button size="lg" onClick={onAdd} className="gap-1.5">
                            <Plus className="size-4" aria-hidden />
                            {addLabel}
                          </Button>
                        ) : undefined
                      }
                    />
                  </td>
                </tr>
              ) : (
                rows.map((row) => (
                  <tr
                    key={rowKey(row)}
                    className="border-b border-border transition-colors last:border-0 hover:bg-muted/40"
                  >
                    {columns.map((col) => (
                      <td
                        key={col.key}
                        className={cn(
                          "px-4 py-3",
                          col.hideOnMobile && "hidden sm:table-cell",
                          col.className,
                        )}
                      >
                        {col.cell(row)}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {onPageChange && !loading && rows.length > 0 && (
          <div className="flex flex-col gap-3 border-t border-border px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-muted-foreground">
              Showing <span className="font-medium text-foreground">{first}</span>
              {"–"}
              <span className="font-medium text-foreground">{last}</span> of{" "}
              <span className="font-medium text-foreground">{count}</span>
            </p>
            <nav aria-label="Pagination" className="flex items-center gap-1">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => onPageChange(page - 1)}
                disabled={page <= 1}
                aria-label="Previous page"
                className="gap-1"
              >
                <ChevronLeft className="size-4" aria-hidden />
                <span className="hidden sm:inline">Previous</span>
              </Button>
              {pageNumbers(page, pageCount).map((n, i) =>
                n === null ? (
                  <span key={`gap-${i}`} aria-hidden className="px-1 text-sm text-muted-foreground">
                    &hellip;
                  </span>
                ) : (
                  <Button
                    key={n}
                    variant={n === page ? "default" : "ghost"}
                    size="icon-sm"
                    onClick={() => onPageChange(n)}
                    aria-label={`Page ${n}`}
                    aria-current={n === page ? "page" : undefined}
                    className="tabular-nums"
                  >
                    {n}
                  </Button>
                ),
              )}
              <Button
                variant="ghost"
                size="sm"
                onClick={() => onPageChange(page + 1)}
                disabled={page >= pageCount}
                aria-label="Next page"
                className="gap-1"
              >
                <span className="hidden sm:inline">Next</span>
                <ChevronRight className="size-4" aria-hidden />
              </Button>
            </nav>
          </div>
        )}
      </div>
    </div>
  );
}

function SkeletonCell({ kind }: { kind?: Column<unknown>["skeleton"] }) {
  if (kind === "identity") {
    return (
      <div className="flex items-center gap-3">
        <Skeleton className="size-9 rounded-full" />
        <div className="flex flex-col gap-1.5">
          <Skeleton className="h-3.5 w-28" />
          <Skeleton className="h-3 w-40" />
        </div>
      </div>
    );
  }
  if (kind === "pill") return <Skeleton className="h-6 w-20 rounded-full" />;
  if (kind === "actions") return <Skeleton className="ml-auto size-8 rounded-full" />;
  return <Skeleton className="h-3.5 w-24" />;
}

/** 1 ... 4 5 6 ... 12 — keeps the control narrow on large sets. */
function pageNumbers(current: number, total: number): (number | null)[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const pages = new Set([1, total, current, current - 1, current + 1]);
  const sorted = [...pages].filter((n) => n >= 1 && n <= total).sort((a, b) => a - b);

  const out: (number | null)[] = [];
  let prev = 0;
  for (const n of sorted) {
    if (prev && n - prev > 1) out.push(null);
    out.push(n);
    prev = n;
  }
  return out;
}
