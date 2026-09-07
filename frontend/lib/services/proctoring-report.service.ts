import "server-only";

/**
 * Bridge from Next.js to the FastAPI proctoring backend.
 *
 * Only the report endpoint is called from here — frames go straight from the
 * browser to FastAPI over the WebSocket, so they never pass through Next.js.
 *
 * The backend URL is server-side only. The browser needs the WebSocket URL
 * (NEXT_PUBLIC_PROCTORING_WS_URL) but has no reason to know the HTTP one.
 */

const BACKEND_URL = process.env.PROCTORING_API_URL ?? "http://localhost:8000";

/**
 * Ask the backend to build the proctoring report for a submitted attempt.
 *
 * Deliberately fire-and-forget from the caller's point of view: generating a
 * report involves a language-model round trip, and a student finishing an exam
 * should not wait on it — nor should their submission fail if the proctoring
 * service is down. The report can be regenerated later; the submission cannot
 * be undone.
 */
export async function requestProctoringReport(attemptId: string): Promise<void> {
  try {
    const response = await fetch(`${BACKEND_URL}/api/v1/reports/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ attempt_id: attemptId }),
      // Bounded so a hung backend cannot hold a request handler open.
      signal: AbortSignal.timeout(45_000),
    });

    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      console.error(
        "[proctoringReport] backend returned %s for attempt %s: %s",
        response.status,
        attemptId,
        detail.slice(0, 300),
      );
    }
  } catch (error) {
    // Logged, never thrown: the student's submission has already succeeded by
    // the time this runs.
    console.error("[proctoringReport] could not reach the proctoring backend:", error);
  }
}
