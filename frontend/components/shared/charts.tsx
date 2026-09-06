import { cn } from "@/lib/utils";

/**
 * Small, dependency-free charts.
 *
 * The project has no charting library, and the palette already defines
 * --chart-1..5 for exactly this. Adding a runtime charting dependency for a few
 * bar and ring visuals would be heavier than the visuals themselves, and it
 * would theme separately from the rest of the application. These read the same
 * design tokens as every other component, so they follow the administrator's
 * chosen theme automatically.
 */

export interface ChartDatum {
  label: string;
  value: number;
  /** 1-5, mapping to --chart-N. Defaults to 1. */
  tone?: 1 | 2 | 3 | 4 | 5;
  hint?: string;
}

const toneVar = (tone: ChartDatum["tone"] = 1) => `var(--chart-${tone})`;

/**
 * Horizontal bars. Preferred over vertical columns here because the labels are
 * subject and section names, which do not fit under a narrow column.
 */
export function BarList({
  data,
  max,
  unit = "",
  emptyLabel = "No data yet",
  className,
}: {
  data: ChartDatum[];
  /** Fixed scale, e.g. 100 for percentages. Defaults to the largest value. */
  max?: number;
  unit?: string;
  emptyLabel?: string;
  className?: string;
}) {
  if (data.length === 0) {
    return <p className={cn("text-sm text-muted-foreground", className)}>{emptyLabel}</p>;
  }

  const ceiling = max ?? Math.max(...data.map((d) => d.value), 1);

  return (
    <ul className={cn("flex flex-col gap-3", className)}>
      {data.map((datum) => {
        const pct = ceiling > 0 ? Math.min(100, (datum.value / ceiling) * 100) : 0;
        return (
          <li key={datum.label} className="flex flex-col gap-1.5">
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="truncate font-medium">{datum.label}</span>
              <span className="shrink-0 tabular-nums text-muted-foreground">
                {datum.value}
                {unit}
                {datum.hint && <span className="ml-1.5 text-xs">{datum.hint}</span>}
              </span>
            </div>
            <div
              className="h-2 overflow-hidden rounded-full bg-muted"
              role="img"
              aria-label={`${datum.label}: ${datum.value}${unit}`}
            >
              <div
                className="h-full rounded-full transition-[width] duration-500"
                style={{ width: `${pct}%`, backgroundColor: toneVar(datum.tone) }}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * A single percentage as a ring. Used for pass rate and completion rate, where
 * one number carries the meaning and a bar would be over-drawn.
 */
export function ProgressRing({
  value,
  label,
  caption,
  tone = 1,
  size = 120,
}: {
  /** 0-100. null renders an em dash rather than a misleading zero. */
  value: number | null;
  label: string;
  caption?: string;
  tone?: ChartDatum["tone"];
  size?: number;
}) {
  const radius = (size - 12) / 2;
  const circumference = 2 * Math.PI * radius;
  const pct = value === null ? 0 : Math.max(0, Math.min(100, value));
  const dash = (pct / 100) * circumference;

  return (
    <figure className="flex flex-col items-center gap-2">
      <div className="relative" style={{ width: size, height: size }}>
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          className="-rotate-90"
          role="img"
          aria-label={`${label}: ${value === null ? "no data" : `${pct}%`}`}
        >
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            strokeWidth={10}
            className="stroke-muted"
          />
          {value !== null && (
            <circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              strokeWidth={10}
              strokeLinecap="round"
              stroke={toneVar(tone)}
              strokeDasharray={`${dash} ${circumference - dash}`}
              className="transition-[stroke-dasharray] duration-700"
            />
          )}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span
            className={cn(
              "text-2xl font-semibold tabular-nums",
              value === null && "text-muted-foreground",
            )}
          >
            {value === null ? "—" : `${pct}%`}
          </span>
        </div>
      </div>
      <figcaption className="flex flex-col items-center gap-0.5 text-center">
        <span className="text-sm font-medium">{label}</span>
        {caption && <span className="text-xs text-muted-foreground">{caption}</span>}
      </figcaption>
    </figure>
  );
}

/**
 * Distribution across fixed buckets, e.g. score bands. A column chart works
 * here because the labels are short and ordered.
 */
export function ColumnChart({
  data,
  emptyLabel = "No data yet",
  className,
}: {
  data: ChartDatum[];
  emptyLabel?: string;
  className?: string;
}) {
  const total = data.reduce((sum, d) => sum + d.value, 0);
  if (total === 0) {
    return <p className={cn("text-sm text-muted-foreground", className)}>{emptyLabel}</p>;
  }

  const ceiling = Math.max(...data.map((d) => d.value), 1);

  return (
    <div className={cn("flex items-end gap-2", className)} style={{ minHeight: 140 }}>
      {data.map((datum) => {
        const pct = (datum.value / ceiling) * 100;
        return (
          <div key={datum.label} className="flex flex-1 flex-col items-center gap-2">
            <span className="text-xs font-medium tabular-nums">{datum.value}</span>
            <div className="flex h-24 w-full items-end">
              <div
                className="w-full rounded-t-md transition-[height] duration-500"
                style={{
                  height: `${Math.max(pct, datum.value > 0 ? 6 : 2)}%`,
                  backgroundColor: datum.value > 0 ? toneVar(datum.tone) : "var(--muted)",
                }}
                role="img"
                aria-label={`${datum.label}: ${datum.value}`}
              />
            </div>
            <span className="text-center text-[11px] leading-tight text-muted-foreground">
              {datum.label}
            </span>
          </div>
        );
      })}
    </div>
  );
}
