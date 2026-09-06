import {
  effectiveTestStatus,
  percentage,
  type ResultRow,
  type TestWithContext,
} from "@/lib/types/teacher";

/**
 * Pure aggregation over rows already fetched and already authorized.
 *
 * No database access and no fetching: Reports and Analytics both derive from
 * the same teacherService.getOverview() read, so the two pages can never show
 * different numbers for the same thing. Everything is computed from real
 * attempts — an empty input produces nulls, never placeholder figures.
 */

export interface PerformanceSummary {
  /** Attempts that were actually graded. */
  graded: number;
  average: number | null;
  highest: number | null;
  lowest: number | null;
  passRate: number | null;
}

export interface GroupPerformance extends PerformanceSummary {
  key: string;
  label: string;
  sublabel?: string;
  /** Eligible-to-submitted ratio, where the denominator is known. */
  completionRate: number | null;
  attempts: number;
}

const PASS_MARK = 50;

function summarise(percentages: number[]): PerformanceSummary {
  if (percentages.length === 0) {
    return { graded: 0, average: null, highest: null, lowest: null, passRate: null };
  }
  return {
    graded: percentages.length,
    average: Math.round(percentages.reduce((a, b) => a + b, 0) / percentages.length),
    highest: Math.max(...percentages),
    lowest: Math.min(...percentages),
    passRate: Math.round(
      (percentages.filter((p) => p >= PASS_MARK).length / percentages.length) * 100,
    ),
  };
}

/** Percentages for attempts that carry a score. Unsubmitted attempts are excluded. */
function scoresOf(results: ResultRow[]): number[] {
  return results
    .map((r) => percentage(r.score, r.total_marks))
    .filter((p): p is number => p !== null);
}

export function overallPerformance(results: ResultRow[]): PerformanceSummary {
  return summarise(scoresOf(results));
}

/** Score bands, for the distribution chart. */
export function scoreDistribution(results: ResultRow[]) {
  const bands = [
    { label: "0-39", min: 0, max: 39, tone: 4 as const },
    { label: "40-49", min: 40, max: 49, tone: 4 as const },
    { label: "50-59", min: 50, max: 59, tone: 3 as const },
    { label: "60-69", min: 60, max: 69, tone: 3 as const },
    { label: "70-79", min: 70, max: 79, tone: 2 as const },
    { label: "80-89", min: 80, max: 89, tone: 1 as const },
    { label: "90-100", min: 90, max: 100, tone: 1 as const },
  ];
  const scores = scoresOf(results);
  return bands.map((band) => ({
    label: band.label,
    tone: band.tone,
    value: scores.filter((s) => s >= band.min && s <= band.max).length,
  }));
}

/**
 * Per-test performance. `eligibleByTest` is optional: without it the completion
 * rate is null rather than a guess, because the denominator is unknown.
 */
export function performanceByTest(
  tests: TestWithContext[],
  results: ResultRow[],
  eligibleByTest?: Map<string, number>,
): GroupPerformance[] {
  const now = new Date();

  return tests
    // A draft or not-yet-started test has nothing to report on.
    .filter((test) => ["LIVE", "COMPLETED"].includes(effectiveTestStatus(test, now)))
    .map((test) => {
      const scoped = results.filter((r) => r.test_id === test.id);
      const submitted = scoped.filter((r) => r.submitted_at !== null);
      const eligible = eligibleByTest?.get(test.id);

      return {
        key: test.id,
        label: test.title,
        sublabel: `${test.subject?.code ?? "—"} · Section ${test.section?.name ?? "—"}`,
        attempts: scoped.length,
        completionRate:
          eligible && eligible > 0
            ? Math.round((submitted.length / eligible) * 100)
            : null,
        ...summarise(scoresOf(scoped)),
      };
    })
    .sort((a, b) => (b.average ?? -1) - (a.average ?? -1));
}

/** Groups results by an arbitrary key drawn from the joined test row. */
function groupBy(
  results: ResultRow[],
  keyOf: (row: ResultRow) => { key: string; label: string } | null,
): GroupPerformance[] {
  const buckets = new Map<string, { label: string; rows: ResultRow[] }>();

  for (const row of results) {
    const group = keyOf(row);
    if (!group) continue;
    const bucket = buckets.get(group.key) ?? { label: group.label, rows: [] };
    bucket.rows.push(row);
    buckets.set(group.key, bucket);
  }

  return [...buckets]
    .map(([key, bucket]) => ({
      key,
      label: bucket.label,
      attempts: bucket.rows.length,
      completionRate: null,
      ...summarise(scoresOf(bucket.rows)),
    }))
    .sort((a, b) => (b.average ?? -1) - (a.average ?? -1));
}

export function performanceBySubject(results: ResultRow[]): GroupPerformance[] {
  return groupBy(results, (row) =>
    row.test?.subject
      ? { key: row.test.subject.code, label: row.test.subject.title }
      : null,
  );
}

export function performanceBySection(results: ResultRow[]): GroupPerformance[] {
  return groupBy(results, (row) =>
    row.test?.section ? { key: row.test.section.name, label: `Section ${row.test.section.name}` } : null,
  );
}

export function performanceByStudent(results: ResultRow[]): GroupPerformance[] {
  return groupBy(results, (row) =>
    row.student
      ? { key: row.student.id, label: row.student.full_name ?? row.student.email }
      : null,
  );
}
