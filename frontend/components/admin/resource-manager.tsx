"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Inbox, Loader2, MoreHorizontal } from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { DataTable, type Column } from "@/components/shared/data-table";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { CheckboxField, SelectField, TextField } from "@/components/shared/field";
import { FormAlert } from "@/components/auth/form-parts";

export interface FieldDef {
  name: string;
  label: string;
  type?: "text" | "number" | "select" | "date" | "datetime" | "checkbox";
  options?: { value: string; label: string }[];
  required?: boolean;
  placeholder?: string;
  /** Shown under the control when `options` is empty. */
  emptyHint?: string;
  /** Hide from the form (e.g. a parent id fixed by context). */
  hidden?: boolean;
}

/** Every managed record needs an id; nothing else is assumed about its shape. */
export interface ResourceRow {
  id: string;
}

interface ResourceManagerProps<T extends ResourceRow> {
  slug: string;
  singular: string;
  rows: T[];
  columns: Column<T>[];
  fields: FieldDef[];
  emptyIcon?: LucideIcon;
  emptyTitle?: string;
  emptyDescription?: string;
  /** Set false for join tables, where editing a row makes no sense. */
  editable?: boolean;
  /** Describes a row in the delete confirmation, e.g. name or code. */
  describeRow?: (row: T) => string;
  /**
   * Send creates somewhere other than the generic resource route.
   *
   * Used where creating the record is more than inserting a row — placing a
   * student also derives their subject enrolments, so that create has to go
   * through its own RPC. Editing and deleting still use the generic route,
   * because those really are one-row operations.
   */
  createUrl?: string;
  /** Reshapes the form values for `createUrl`, whose RPC names differ. */
  toCreatePayload?: (values: Record<string, unknown>) => unknown;
}

/** Lower-cases a singular for mid-sentence use, but leaves acronyms alone. */
const lower = (value: string) => (value === value.toUpperCase() ? value : value.toLowerCase());

export function ResourceManager<T extends ResourceRow>({
  slug,
  singular,
  rows,
  columns,
  fields,
  emptyIcon = Inbox,
  emptyTitle,
  emptyDescription,
  editable = true,
  describeRow,
  createUrl,
  toCreatePayload,
}: ResourceManagerProps<T>) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<T | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<T | null>(null);

  const noun = lower(singular);

  function openCreate() {
    setEditing(null);
    setValues(
      Object.fromEntries(fields.map((f) => [f.name, f.type === "checkbox" ? "false" : ""])),
    );
    setError(null);
    setOpen(true);
  }

  function openEdit(row: T) {
    setEditing(row);
    const record = row as Record<string, unknown>;
    setValues(
      Object.fromEntries(
        fields.map((f) => {
          const raw = record[f.name];
          return [f.name, raw === null || raw === undefined ? "" : String(raw)];
        }),
      ),
    );
    setError(null);
    setOpen(true);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);

    const payload: Record<string, unknown> = {};
    for (const f of fields) {
      const raw = values[f.name] ?? "";
      if (f.type === "checkbox") payload[f.name] = raw === "true";
      else if (raw === "") payload[f.name] = f.required ? "" : null;
      else payload[f.name] = raw;
    }

    try {
      const url = editing
        ? `/api/admin/resources/${slug}/${editing.id}`
        : (createUrl ?? `/api/admin/resources/${slug}`);
      const body = !editing && toCreatePayload ? toCreatePayload(payload) : payload;

      const res = await fetch(url, {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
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
      startTransition(() => router.refresh());
    } catch {
      setError("Network error. Please check your connection and try again.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(row: T) {
    setListError(null);
    try {
      const res = await fetch(`/api/admin/resources/${slug}/${row.id}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok) {
        setListError(json.message ?? "Could not delete that record.");
        return;
      }
      startTransition(() => router.refresh());
    } catch {
      setListError("Network error. Please check your connection and try again.");
    }
  }

  const allColumns: Column<T>[] = [
    ...columns,
    {
      key: "actions",
      header: "Actions",
      className: "w-14 text-right",
      skeleton: "actions",
      cell: (row) => (
        <div className="flex justify-end">
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className="size-9 sm:size-7"
                  aria-label={`Actions for this ${noun}`}
                />
              }
            >
              <MoreHorizontal className="size-4" aria-hidden />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-40">
              {editable && (
                <>
                  <DropdownMenuItem onClick={() => openEdit(row)}>Edit {noun}</DropdownMenuItem>
                  <DropdownMenuSeparator />
                </>
              )}
              <DropdownMenuItem variant="destructive" onClick={() => setPendingDelete(row)}>
                Delete {noun}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      ),
    },
  ];

  const visibleFields = fields.filter((f) => !f.hidden);

  return (
    <div className="flex flex-col gap-4">
      {listError && <FormAlert message={listError} />}

      <DataTable
        columns={allColumns}
        rows={rows}
        rowKey={(row) => row.id}
        loading={isPending}
        onRefresh={() => startTransition(() => router.refresh())}
        addLabel={`Add ${noun}`}
        onAdd={openCreate}
        emptyIcon={emptyIcon}
        emptyTitle={emptyTitle ?? `No ${noun}s yet`}
        emptyDescription={emptyDescription ?? `Create your first ${noun} to get started.`}
      />

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editing ? `Edit ${noun}` : `Add ${noun}`}
            </DialogTitle>
            <DialogDescription>
              {editing
                ? `Update the details of this ${noun}.`
                : `Fill in the details to create a new ${noun}.`}
            </DialogDescription>
          </DialogHeader>

          {/* No horizontal padding here — DialogContent already provides it.
              Adding more inset every control relative to the title. */}
          <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
            {error && <FormAlert message={error} />}

            {visibleFields.map((field) => {
              const value = values[field.name] ?? "";
              const set = (next: string) =>
                setValues((prev) => ({ ...prev, [field.name]: next }));

              if (field.type === "select") {
                return (
                  <SelectField
                    key={field.name}
                    label={field.label}
                    value={value}
                    onChange={set}
                    options={field.options ?? []}
                    required={field.required}
                    emptyHint={field.emptyHint ?? "Nothing to choose from yet."}
                  />
                );
              }

              if (field.type === "checkbox") {
                return (
                  <CheckboxField
                    key={field.name}
                    label={field.label}
                    description={field.placeholder}
                    checked={value === "true"}
                    onChange={(checked) => set(String(checked))}
                  />
                );
              }

              return (
                <TextField
                  key={field.name}
                  label={field.label}
                  value={value}
                  onChange={set}
                  type={
                    field.type === "number"
                      ? "number"
                      : field.type === "date"
                        ? "date"
                        : field.type === "datetime"
                          ? "datetime-local"
                          : "text"
                  }
                  placeholder={field.placeholder}
                  required={field.required}
                />
              );
            })}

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
                {editing ? "Save changes" : `Create ${noun}`}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={pendingDelete !== null}
        onOpenChange={(next) => !next && setPendingDelete(null)}
        title={`Delete this ${noun}?`}
        description={
          <>
            {describeRow && pendingDelete ? (
              <>
                <span className="font-medium text-foreground">{describeRow(pendingDelete)}</span>{" "}
                will be permanently removed.
              </>
            ) : (
              `This ${noun} will be permanently removed.`
            )}{" "}
            This cannot be undone.
          </>
        }
        confirmLabel={`Delete ${noun}`}
        onConfirm={async () => {
          if (pendingDelete) await handleDelete(pendingDelete);
        }}
      />
    </div>
  );
}
