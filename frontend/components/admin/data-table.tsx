"use client";

import type { ReactNode } from "react";
import { ChevronLeft, ChevronRight, Inbox, Plus, RefreshCw, Search } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export interface Column<T> {
  key: string;
  header: string;
  cell: (row: T) => ReactNode;
  className?: string;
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
  emptyTitle?: string;
  emptyDescription?: string;
}

const PAGE_SIZES = [10, 25, 50];
const SKELETON_ROWS = 6;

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
  emptyTitle = "Nothing here yet",
  emptyDescription = "Records you add will appear here.",
}: DataTableProps<T>) {
  const count = total ?? rows.length;
  const pageCount = Math.max(1, Math.ceil(count / pageSize));
  const first = count === 0 ? 0 : (page - 1) * pageSize + 1;
  const last = Math.min(page * pageSize, count);

  return (
    <div className="flex flex-col gap-4">
      {/* Toolbar — stays interactive during load, per the reference. */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          {onSearchChange && (
            <div className="relative w-full max-w-xs">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search ?? ""}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder={searchPlaceholder}
                className="h-9 rounded-full pl-9"
              />
            </div>
          )}
          {filters}
        </div>

        <div className="flex items-center gap-2">
          {onPageSizeChange && (
            <select
              value={pageSize}
              onChange={(e) => onPageSizeChange(Number(e.target.value))}
              aria-label="Rows per page"
              className="h-9 rounded-full border border-input bg-transparent px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              {PAGE_SIZES.map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
          )}
          {onRefresh && (
            <Button variant="outline" onClick={onRefresh} className="h-9 gap-2">
              <RefreshCw className={cn("size-4", loading && "animate-spin")} />
              Refresh
            </Button>
          )}
          {onAdd && addLabel && (
            <Button onClick={onAdd} className="h-9 gap-2">
              <Plus className="size-4" />
              {addLabel}
            </Button>
          )}
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[42rem] border-collapse text-sm">
            <thead>
              <tr className="border-b border-border">
                {columns.map((col) => (
                  <th
                    key={col.key}
                    scope="col"
                    className={cn(
                      "px-4 py-3.5 text-left font-medium text-muted-foreground",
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
                      <td key={col.key} className={cn("px-4 py-3", col.className)}>
                        <SkeletonCell kind={col.skeleton} />
                      </td>
                    ))}
                  </tr>
                ))
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={columns.length} className="px-4 py-16">
                    <div className="flex flex-col items-center gap-3 text-center">
                      <span className="flex size-11 items-center justify-center rounded-full bg-muted">
                        <Inbox className="size-5 text-muted-foreground" strokeWidth={1.75} />
                      </span>
                      <div className="flex flex-col gap-1">
                        <p className="font-medium">{emptyTitle}</p>
                        <p className="max-w-sm text-sm text-muted-foreground text-pretty">
                          {emptyDescription}
                        </p>
                      </div>
                      {onAdd && addLabel && (
                        <Button onClick={onAdd} className="mt-1 h-9 gap-2">
                          <Plus className="size-4" />
                          {addLabel}
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                rows.map((row) => (
                  <tr
                    key={rowKey(row)}
                    className="border-b border-border transition-colors last:border-0 hover:bg-muted/40"
                  >
                    {columns.map((col) => (
                      <td key={col.key} className={cn("px-4 py-3", col.className)}>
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
            <p className="text-sm text-muted-foreground">
              Showing {first} to {last} of {count} entries
            </p>
            <div className="flex items-center gap-1">
              <Button
                variant="ghost"
                onClick={() => onPageChange(page - 1)}
                disabled={page <= 1}
                className="h-8 gap-1 px-2.5 text-sm"
              >
                <ChevronLeft className="size-4" />
                Previous
              </Button>
              {pageNumbers(page, pageCount).map((n, i) =>
                n === null ? (
                  <span key={`gap-${i}`} className="px-1.5 text-sm text-muted-foreground">
                    …
                  </span>
                ) : (
                  <Button
                    key={n}
                    variant={n === page ? "default" : "outline"}
                    onClick={() => onPageChange(n)}
                    className="h-8 min-w-8 px-2.5 text-sm"
                  >
                    {n}
                  </Button>
                ),
              )}
              <Button
                variant="ghost"
                onClick={() => onPageChange(page + 1)}
                disabled={page >= pageCount}
                className="h-8 gap-1 px-2.5 text-sm"
              >
                Next
                <ChevronRight className="size-4" />
              </Button>
            </div>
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
  if (kind === "actions") return <Skeleton className="size-8 rounded-full" />;
  return <Skeleton className="h-3.5 w-24" />;
}

/** 1 … 4 5 6 … 12 — keeps the control narrow on large sets. */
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
