"use client";

import { useMemo, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, Clock } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

/**
 * Date and time controls that belong to this application.
 *
 * These replace `<input type="date">` and `<input type="time">`. Native pickers
 * are rendered by the operating system: they ignore the theme entirely, so a
 * dark ProctorAI form opened a light Windows calendar in a font and palette
 * that shared nothing with the page around it, and there was no way to style
 * it — a browser gives you no hook into that popup.
 *
 * Both controls keep the SAME value format the form already stores, so nothing
 * downstream changes:
 *
 *     date  "YYYY-MM-DD"     time  "HH:mm"  (24-hour, as the form submits)
 *
 * The value stays a plain string rather than a Date. A Date would carry a
 * timezone this form has no opinion about, and converting back and forth is
 * where scheduling bugs come from.
 *
 * No calendar dependency. react-day-picker plus date-fns is roughly 60KB for a
 * month grid that is a nested loop over a fortnight of arithmetic, and it would
 * bring its own class names to fight with these tokens.
 */

const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"] as const;
const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
] as const;

/** Local-time parts of a "YYYY-MM-DD" string, or null. */
function parseISODate(value: string): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const [, y, m, d] = match;
  const year = Number(y);
  const month = Number(m) - 1;
  const day = Number(d);
  // Round-trip through a Date so 2026-02-31 is rejected rather than rolled
  // forward into March without the teacher noticing.
  const probe = new Date(year, month, day);
  if (probe.getFullYear() !== year || probe.getMonth() !== month || probe.getDate() !== day) {
    return null;
  }
  return { year, month, day };
}

function toISODate(year: number, month: number, day: number): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${year}-${pad(month + 1)}-${pad(day)}`;
}

function isSameDay(a: Date, y: number, m: number, d: number): boolean {
  return a.getFullYear() === y && a.getMonth() === m && a.getDate() === d;
}

/**
 * The days to render for one month, padded to whole weeks.
 *
 * Weeks start on Monday, which is what an academic timetable assumes.
 */
function monthGrid(year: number, month: number) {
  const first = new Date(year, month, 1);
  // getDay() is Sunday-first; shift so Monday is 0.
  const lead = (first.getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const daysInPrev = new Date(year, month, 0).getDate();

  const cells: { day: number; month: number; year: number; outside: boolean }[] = [];

  for (let i = lead - 1; i >= 0; i -= 1) {
    const d = new Date(year, month - 1, daysInPrev - i);
    cells.push({ day: d.getDate(), month: d.getMonth(), year: d.getFullYear(), outside: true });
  }
  for (let day = 1; day <= daysInMonth; day += 1) {
    cells.push({ day, month, year, outside: false });
  }
  // Pad to complete weeks so the grid never changes height between months,
  // which would make the popup jump as you page through it.
  while (cells.length % 7 !== 0 || cells.length < 42) {
    const d = new Date(year, month + 1, cells.length - lead - daysInMonth + 1);
    cells.push({ day: d.getDate(), month: d.getMonth(), year: d.getFullYear(), outside: true });
    if (cells.length >= 42) break;
  }

  return cells;
}

// --------------------------------------------------------------------------
// Date
// --------------------------------------------------------------------------

export function DateField({
  label,
  value,
  onChange,
  id,
  required,
  hint,
  error,
  /** Days before this are shown disabled. An exam cannot be scheduled in the past. */
  minDate,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  id: string;
  required?: boolean;
  hint?: string;
  error?: string;
  minDate?: Date;
}) {
  const parsed = parseISODate(value);
  const today = useMemo(() => new Date(), []);
  const [open, setOpen] = useState(false);
  const [view, setView] = useState(() => ({
    year: parsed?.year ?? today.getFullYear(),
    month: parsed?.month ?? today.getMonth(),
  }));

  const cells = useMemo(() => monthGrid(view.year, view.month), [view]);
  const floor = minDate ? new Date(minDate.getFullYear(), minDate.getMonth(), minDate.getDate()) : null;

  function select(year: number, month: number, day: number) {
    onChange(toISODate(year, month, day));
    setOpen(false);
  }

  function shiftMonth(delta: number) {
    setView((prev) => {
      const next = new Date(prev.year, prev.month + delta, 1);
      return { year: next.getFullYear(), month: next.getMonth() };
    });
  }

  const display = parsed
    ? new Date(parsed.year, parsed.month, parsed.day).toLocaleDateString(undefined, {
        weekday: "short",
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : null;

  return (
    <FieldShell label={label} htmlFor={id} required={required} hint={hint} error={error}>
      <Popover
        open={open}
        onOpenChange={setOpen}
        // Re-open on the selected month rather than wherever the teacher last
        // browsed to, which is almost never what they want next.
        onOpenChangeComplete={(isOpen) => {
          if (!isOpen) return;
          const current = parseISODate(value);
          setView({
            year: current?.year ?? today.getFullYear(),
            month: current?.month ?? today.getMonth(),
          });
        }}
      >
        <PopoverTrigger
          render={
            <button
              id={id}
              type="button"
              // A data attribute, not aria-invalid: that is for form controls
              // with a value, and a button has none. The error itself is
              // announced through the aria-describedby the shell already sets.
              data-invalid={error ? "" : undefined}
              className={cn(
                "flex h-9 w-full items-center gap-2 rounded-lg border border-input bg-transparent px-3 text-sm transition-colors outline-none",
                "hover:bg-muted/40 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50",
                "data-invalid:border-destructive data-invalid:ring-3 data-invalid:ring-destructive/20",
                "dark:bg-input/30 dark:hover:bg-input/50",
              )}
            />
          }
        >
          <CalendarDays className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          <span className={cn("truncate", !display && "text-muted-foreground")}>
            {display ?? "Pick a date"}
          </span>
        </PopoverTrigger>

        <PopoverContent className="w-[17.5rem] p-3">
          <div className="mb-2 flex items-center justify-between gap-2">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={() => shiftMonth(-1)}
              aria-label="Previous month"
            >
              <ChevronLeft className="size-4" aria-hidden />
            </Button>
            <span aria-live="polite" className="text-sm font-medium">
              {MONTHS[view.month]} {view.year}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={() => shiftMonth(1)}
              aria-label="Next month"
            >
              <ChevronRight className="size-4" aria-hidden />
            </Button>
          </div>

          <div
            role="grid"
            aria-label={`${MONTHS[view.month]} ${view.year}`}
            className="grid grid-cols-7 gap-0.5"
          >
            {WEEKDAYS.map((day) => (
              <span
                key={day}
                role="columnheader"
                className="flex h-7 items-center justify-center text-[11px] font-medium text-muted-foreground"
              >
                {day}
              </span>
            ))}

            {cells.map((cell, index) => {
              const isSelected =
                parsed !== null &&
                parsed.year === cell.year &&
                parsed.month === cell.month &&
                parsed.day === cell.day;
              const isToday = isSameDay(today, cell.year, cell.month, cell.day);
              const cellDate = new Date(cell.year, cell.month, cell.day);
              const disabled = floor !== null && cellDate < floor;

              return (
                <button
                  key={`${cell.year}-${cell.month}-${cell.day}-${index}`}
                  type="button"
                  role="gridcell"
                  disabled={disabled}
                  aria-selected={isSelected}
                  aria-current={isToday ? "date" : undefined}
                  onClick={() => select(cell.year, cell.month, cell.day)}
                  className={cn(
                    "flex h-8 items-center justify-center rounded-md text-sm tabular-nums transition-colors outline-none",
                    "focus-visible:ring-3 focus-visible:ring-ring/50",
                    "disabled:pointer-events-none disabled:opacity-30",
                    cell.outside && "text-muted-foreground/50",
                    !isSelected && "hover:bg-muted",
                    // Today is marked with a ring, not a fill — a fill would
                    // read as selected when it is not.
                    isToday && !isSelected && "ring-1 ring-inset ring-border font-medium",
                    isSelected && "bg-primary font-medium text-primary-foreground",
                  )}
                >
                  {cell.day}
                </button>
              );
            })}
          </div>

          <div className="mt-2 flex items-center justify-between gap-2 border-t border-border pt-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                onChange("");
                setOpen(false);
              }}
            >
              Clear
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => select(today.getFullYear(), today.getMonth(), today.getDate())}
            >
              Today
            </Button>
          </div>
        </PopoverContent>
      </Popover>
    </FieldShell>
  );
}

// --------------------------------------------------------------------------
// Time
// --------------------------------------------------------------------------

const HOURS = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, "0"));
// Five-minute steps. An exam starting at 09:07 is not a thing anyone schedules,
// and 60 options in a dropdown is a scroll rather than a choice.
const MINUTES = Array.from({ length: 12 }, (_, i) => String(i * 5).padStart(2, "0"));

function parse24(value: string): { hour12: string; minute: string; meridiem: "AM" | "PM" } | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) return null;

  const meridiem: "AM" | "PM" = hour >= 12 ? "PM" : "AM";
  const hour12 = hour % 12 === 0 ? 12 : hour % 12;
  return {
    hour12: String(hour12).padStart(2, "0"),
    // Snap to the nearest step so a value saved earlier still selects something.
    minute: String(Math.round(minute / 5) * 5 === 60 ? 55 : Math.round(minute / 5) * 5).padStart(2, "0"),
    meridiem,
  };
}

function to24(hour12: string, minute: string, meridiem: "AM" | "PM"): string {
  let hour = Number(hour12) % 12;
  if (meridiem === "PM") hour += 12;
  return `${String(hour).padStart(2, "0")}:${minute}`;
}

/**
 * Hour / minute / AM-PM, as three selects inside one bordered group.
 *
 * The native time input opened an OS spinner — the tall scrolling column in the
 * bug report, unstyleable and awkward with a mouse. Three short lists are
 * faster to hit and use the same popup surface as every other select here.
 *
 * The group reads as one control: the border belongs to the wrapper, and the
 * triggers inside are borderless.
 */
export function TimeField({
  label,
  value,
  onChange,
  id,
  required,
  hint,
  error,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  id: string;
  required?: boolean;
  hint?: string;
  error?: string;
}) {
  /**
   * The three parts are held HERE, not derived from `value`.
   *
   * They used to be read back out of the committed 24-hour string, which made
   * the field impossible to fill: `commit` deliberately emits nothing until all
   * three parts are known, so choosing an hour left `value` empty, and the next
   * render read that empty value straight back and reset the hour to "--".
   * Every part was a no-op waiting on two others that could never arrive.
   *
   * Local state lets a half-finished time exist on screen — which is the whole
   * point of picking one part at a time — while `onChange` still only ever sees
   * a complete one.
   */
  const [parts, setParts] = useState(() => {
    const initial = parse24(value);
    return {
      h: initial?.hour12 ?? "",
      m: initial?.minute ?? "",
      p: (initial?.meridiem ?? "") as "AM" | "PM" | "",
    };
  });

  /**
   * Re-sync when the value is replaced from outside — an existing test loading
   * in, or the form being reset. Adjusting state during render rather than in
   * an effect, so there is no flash of the stale time.
   *
   * Our own commits land here too, harmlessly: parsing back what we just
   * formatted yields the same three parts.
   */
  const [lastValue, setLastValue] = useState(value);
  if (value !== lastValue) {
    setLastValue(value);
    const next = parse24(value);
    setParts({
      h: next?.hour12 ?? "",
      m: next?.minute ?? "",
      p: (next?.meridiem ?? "") as "AM" | "PM" | "",
    });
  }

  const { h: hour12, m: minute, p: meridiem } = parts;

  /**
   * Record the part, and emit only once all three are known.
   *
   * Half a time is not a time, and writing "09:00" the moment an hour is picked
   * would silently schedule something the teacher never chose.
   */
  function commit(next: { h?: string; m?: string; p?: string }) {
    const h = next.h ?? hour12;
    const m = next.m ?? minute;
    const p = (next.p ?? meridiem) as "AM" | "PM" | "";

    setParts({ h, m, p });
    if (!h || !m || !p) return;

    const emitted = to24(h, m, p);
    // Guard against re-emitting an unchanged value, which would loop back
    // through the resync above for nothing.
    if (emitted !== value) onChange(emitted);
  }

  return (
    <FieldShell label={label} htmlFor={id} required={required} hint={hint} error={error}>
      <div
        className={cn(
          "flex h-9 w-full items-center rounded-lg border border-input bg-transparent pl-3 transition-colors",
          "has-focus-visible:border-ring has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
          "dark:bg-input/30",
          error && "border-destructive",
        )}
      >
        <Clock className="mr-1.5 size-4 shrink-0 text-muted-foreground" aria-hidden />

        <TimePart
          id={id}
          ariaLabel="Hour"
          value={hour12}
          placeholder="--"
          options={HOURS}
          columns={3}
          onChange={(next) => commit({ h: next })}
        />
        <span aria-hidden className="text-sm text-muted-foreground">
          :
        </span>
        <TimePart
          ariaLabel="Minute"
          value={minute}
          placeholder="--"
          options={MINUTES}
          columns={3}
          onChange={(next) => commit({ m: next })}
        />
        <TimePart
          ariaLabel="AM or PM"
          value={meridiem}
          placeholder="--"
          options={["AM", "PM"]}
          onChange={(next) => commit({ p: next })}
          className="ml-1"
        />
      </div>
    </FieldShell>
  );
}

function TimePart({
  id,
  ariaLabel,
  value,
  placeholder,
  options,
  onChange,
  className,
  columns = 1,
}: {
  id?: string;
  ariaLabel: string;
  value: string;
  placeholder: string;
  options: readonly string[];
  onChange: (value: string) => void;
  className?: string;
  /**
   * How many columns to lay the options out in.
   *
   * Twelve hours in a single column is 300-odd pixels of scrolling list about
   * as wide as a thumbnail — and with no room below the field it flips upward
   * and covers whatever is above it. Three columns fit without scrolling at
   * all, so the popup is short, readable, and stays where it opens.
   */
  columns?: 1 | 3;
}) {
  const items = options.map((option) => ({ value: option, label: option }));

  return (
    <Select
      items={items}
      value={value === "" ? null : value}
      onValueChange={(next) => onChange((next as string | null) ?? "")}
    >
      <SelectTrigger
        id={id}
        aria-label={ariaLabel}
        className={cn(
          // Borderless: the wrapper owns the border, so the three parts read as
          // one control rather than three boxes crammed together.
          "h-8 w-auto border-0 bg-transparent px-1.5 shadow-none tabular-nums data-[size=default]:h-8",
          "focus-visible:ring-0 dark:bg-transparent dark:hover:bg-transparent",
          "[&>svg]:hidden",
          className,
        )}
      >
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent
        align="start"
        alignItemWithTrigger={false}
        className={cn(
          "max-h-64 w-auto",
          // Wide enough that the options are not a sliver; the grid below does
          // the rest of the work.
          columns === 3 ? "min-w-36" : "min-w-20",
        )}
        listClassName={cn(columns === 3 && "grid grid-cols-3 gap-0.5")}
      >
        {items.map((item) => (
          <SelectItem
            key={item.value}
            value={item.value}
            className={cn(
              columns === 3 &&
                // The tick is absolutely positioned in the item's right
                // padding, which in a narrow grid cell lands on top of the
                // number. Hide it and let the selected state say which one is
                // chosen — clearer at this size than a check over a digit.
                cn(
                  "justify-center px-1.5 tabular-nums",
                  "[&_[data-slot=select-item-indicator]]:hidden",
                  "data-selected:bg-primary/15 data-selected:font-medium data-selected:text-primary",
                ),
            )}
          >
            {item.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

// --------------------------------------------------------------------------
// Shared shell
// --------------------------------------------------------------------------

/**
 * Mirrors FieldShell in field.tsx so these controls sit on the same label,
 * spacing and message rhythm as every other field in a form.
 */
function FieldShell({
  label,
  htmlFor,
  required,
  hint,
  error,
  children,
}: {
  label: string;
  htmlFor: string;
  required?: boolean;
  hint?: string;
  error?: string;
  children: React.ReactNode;
}) {
  const describedBy = error ? `${htmlFor}-error` : hint ? `${htmlFor}-hint` : undefined;

  return (
    <div className="flex flex-col gap-2">
      <label
        htmlFor={htmlFor}
        className="flex items-center gap-2 text-sm leading-none font-medium select-none"
      >
        {label}
        {!required && <span className="text-xs font-normal text-muted-foreground">Optional</span>}
      </label>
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
