import { NextResponse } from "next/server";

import { createClient } from "@/lib/supabase/server";

/**
 * Streams the printable proctoring report from the FastAPI backend.
 *
 * A proxy rather than a direct link because the backend URL is server-side
 * only — the browser has no reason to know it, and exposing it would put an
 * unauthenticated-looking endpoint one guess away from a student's report.
 *
 * Authorisation is NOT performed here. This route proves the caller is signed
 * in and forwards their own Supabase access token; the backend then verifies
 * that token, checks the role, and confirms this teacher owns the test the
 * attempt belongs to. Doing the ownership check only here would leave the
 * backend endpoint open to anyone who could reach it.
 */
export async function GET(
  _request: Request,
  ctx: { params: Promise<{ attemptId: string }> },
) {
  const { attemptId } = await ctx.params;
  const supabase = await createClient();

  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session?.access_token) {
    return NextResponse.json({ message: "Not authenticated." }, { status: 401 });
  }

  const backend = process.env.PROCTORING_API_URL ?? "http://localhost:8000";

  let response: Response;
  try {
    response = await fetch(
      `${backend}/api/v1/reports/attempts/${encodeURIComponent(attemptId)}/pdf`,
      {
        headers: { Authorization: `Bearer ${session.access_token}` },
        // Rendering is fast, but a hung backend must not hold this handler
        // open indefinitely.
        signal: AbortSignal.timeout(30_000),
      },
    );
  } catch (error) {
    console.error("[teacher/report] could not reach the proctoring backend:", error);
    return NextResponse.json(
      {
        message:
          "The reporting service is not reachable. Start the FastAPI backend and try again.",
      },
      { status: 503 },
    );
  }

  if (!response.ok) {
    // The backend's own message is already phrased for a person and reveals
    // nothing about attempts the caller cannot see.
    const detail = await response
      .json()
      .then((body: { detail?: string }) => body.detail)
      .catch(() => undefined);
    return NextResponse.json(
      { message: detail ?? "The report could not be generated." },
      { status: response.status },
    );
  }

  return new NextResponse(response.body, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition":
        response.headers.get("Content-Disposition") ??
        `attachment; filename="proctoring_report.pdf"`,
      // Personal data about a named student: never cached by a shared proxy.
      "Cache-Control": "private, no-store",
    },
  });
}
