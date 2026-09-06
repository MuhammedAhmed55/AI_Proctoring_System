"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Loader2, MoreVertical } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { DataTable, type Column } from "@/components/admin/data-table";
import { FormAlert } from "@/components/auth/form-parts";

export interface FieldDef {
  name: string;
  label: string;
  type?: "text" | "number" | "select" | "date" | "checkbox";
  options?: { value: string; label: string }[];
  required?: boolean;
  placeholder?: string;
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
  emptyTitle?: string;
  emptyDescription?: string;
  /** Set false for join tables, where editing a row makes no sense. */
  editable?: boolean;
}

export function ResourceManager<T extends ResourceRow>({
  slug,
  singular,
  rows,
  columns,
  fields,
  emptyTitle,
  emptyDescription,
  editable = true,
}: ResourceManagerProps<T>) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<T | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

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
      const res = await fetch(
        editing ? `/api/admin/resources/${slug}/${editing.id}` : `/api/admin/resources/${slug}`,
        {
          method: editing ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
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
      className: "w-16 text-right",
      skeleton: "actions",
      cell: (row) => (
        <div className="flex justify-end">
          <DropdownMenu>
            <DropdownMenuTrigger
              render={<Button variant="ghost" size="icon" aria-label={`Actions for ${singular}`} />}
            >
              <MoreVertical className="size-4" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {editable && (
                <>
                  <DropdownMenuItem onClick={() => openEdit(row)}>Edit</DropdownMenuItem>
                  <DropdownMenuSeparator />
                </>
              )}
              <DropdownMenuItem variant="destructive" onClick={() => handleDelete(row)}>
                Delete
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
        addLabel={`Add ${singular}`}
        onAdd={openCreate}
        emptyTitle={emptyTitle ?? `No ${singular.toLowerCase()}s yet`}
        emptyDescription={
          emptyDescription ?? `Create your first ${singular.toLowerCase()} to get started.`
        }
      />

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editing ? `Edit ${singular.toLowerCase()}` : `Add ${singular.toLowerCase()}`}
            </DialogTitle>
            <DialogDescription>
              {editing
                ? `Update this ${singular.toLowerCase()}.`
                : `Create a new ${singular.toLowerCase()}.`}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4 px-4">
            {error && <FormAlert message={error} />}

            {visibleFields.map((field) => (
              <div key={field.name} className="flex flex-col gap-2">
                <Label htmlFor={field.name}>
                  {field.label}
                  {!field.required && (
                    <span className="font-normal text-muted-foreground">Optional</span>
                  )}
                </Label>

                {field.type === "select" ? (
                  <select
                    id={field.name}
                    value={values[field.name] ?? ""}
                    onChange={(e) => setValues((p) => ({ ...p, [field.name]: e.target.value }))}
                    className="h-10 rounded-lg border border-input bg-transparent px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                  >
                    <option value="">Select…</option>
                    {field.options?.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                ) : field.type === "checkbox" ? (
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      id={field.name}
                      type="checkbox"
                      checked={values[field.name] === "true"}
                      onChange={(e) =>
                        setValues((p) => ({ ...p, [field.name]: String(e.target.checked) }))
                      }
                      className="size-4 rounded border-input"
                    />
                    {field.placeholder ?? "Enabled"}
                  </label>
                ) : (
                  <Input
                    id={field.name}
                    type={field.type === "number" ? "number" : field.type === "date" ? "date" : "text"}
                    value={values[field.name] ?? ""}
                    placeholder={field.placeholder}
                    onChange={(e) => setValues((p) => ({ ...p, [field.name]: e.target.value }))}
                    className="h-10 rounded-lg px-3"
                  />
                )}
              </div>
            ))}

            <DialogFooter className="px-0">
              <Button
                type="button"
                variant="outline"
                onClick={() => setOpen(false)}
                disabled={submitting}
                className="h-10"
              >
                Cancel
              </Button>
              <Button type="submit" disabled={submitting} className="h-10 gap-2">
                {submitting && <Loader2 className="size-4 animate-spin" />}
                {editing ? "Save changes" : `Create ${singular.toLowerCase()}`}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
