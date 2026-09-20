"use client";

import { useId, type ReactNode } from "react";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

export interface SelectOption {
  value: string;
  label: string;
}

interface FieldShellProps {
  label: string;
  htmlFor: string;
  required?: boolean;
  hint?: string;
  error?: string;
  children: ReactNode;
}

/**
 * One label/control/message rhythm for every admin form. Controls are always
 * full width and left-aligned with the dialog title — the previous forms added
 * their own horizontal padding on top of the dialog's, which inset every input
 * relative to the header.
 */
function FieldShell({ label, htmlFor, required, hint, error, children }: FieldShellProps) {
  const describedBy = error ? `${htmlFor}-error` : hint ? `${htmlFor}-hint` : undefined;

  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={htmlFor}>
        {label}
        {!required && (
          <span className="text-xs font-normal text-muted-foreground">Optional</span>
        )}
      </Label>
      <div aria-describedby={describedBy}>{children}</div>
      {error ? (
        <p id={`${htmlFor}-error`} className="text-xs text-destructive">
          {error}
        </p>
      ) : hint ? (
        <p id={`${htmlFor}-hint`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

interface TextFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: "text" | "number" | "date" | "time" | "email" | "datetime-local";
  placeholder?: string;
  required?: boolean;
  hint?: string;
  error?: string;
  name?: string;
}

export function TextField({
  label,
  value,
  onChange,
  type = "text",
  placeholder,
  required,
  hint,
  error,
  name,
}: TextFieldProps) {
  const id = useId();

  return (
    <FieldShell label={label} htmlFor={id} required={required} hint={hint} error={error}>
      <Input
        id={id}
        name={name}
        type={type}
        value={value}
        placeholder={placeholder}
        aria-invalid={error ? true : undefined}
        onChange={(event) => onChange(event.target.value)}
        className="h-9 w-full"
      />
    </FieldShell>
  );
}

interface SelectFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  required?: boolean;
  hint?: string;
  error?: string;
  /** Shown in place of the control when there is nothing to pick yet. */
  emptyHint?: string;
}

/**
 * Base UI Select rather than a native <select>. The native control rendered the
 * operating system's own option list, which ignored the app theme entirely and
 * could not be aligned with its trigger.
 */
export function SelectField({
  label,
  value,
  onChange,
  options,
  placeholder = "Select…",
  required,
  hint,
  error,
  emptyHint,
}: SelectFieldProps) {
  const id = useId();
  const isEmpty = options.length === 0;

  return (
    <FieldShell
      label={label}
      htmlFor={id}
      required={required}
      hint={isEmpty ? (emptyHint ?? hint) : hint}
      error={error}
    >
      <Select
        items={options}
        value={value === "" ? null : value}
        onValueChange={(next) => onChange((next as string | null) ?? "")}
      >
        <SelectTrigger
          id={id}
          disabled={isEmpty}
          aria-invalid={error ? true : undefined}
          // The trigger sets its height through a data-size variant, so a plain
          // h-9 loses to it. Matching the variant keeps selects level with inputs.
          className="h-9 w-full data-[size=default]:h-9"
        >
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        {/* Base UI defaults to aligning the selected item over the trigger text,
            which offsets the popup from the trigger box. Align to the box instead. */}
        <SelectContent align="start" alignItemWithTrigger={false} className="max-h-64">
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </FieldShell>
  );
}

interface CheckboxFieldProps {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

export function CheckboxField({ label, description, checked, onChange }: CheckboxFieldProps) {
  const id = useId();

  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      <label
        htmlFor={id}
        className={cn(
          "flex cursor-pointer items-center gap-2.5 rounded-lg border border-input px-3 py-2.5 text-sm transition-colors",
          "hover:bg-muted/50 has-focus-visible:border-ring has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
        )}
      >
        <input
          id={id}
          type="checkbox"
          checked={checked}
          onChange={(event) => onChange(event.target.checked)}
          className="size-4 shrink-0 accent-primary outline-none"
        />
        <span className="text-muted-foreground">{description ?? "Enabled"}</span>
      </label>
    </div>
  );
}
