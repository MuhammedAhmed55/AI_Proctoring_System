"use client";

import { useEffect } from "react";

/**
 * The last resort: a crash in the root layout itself, which no route-level
 * error boundary can catch.
 *
 * It replaces its own <html> and <body>, so none of the application's
 * providers, fonts or theme tokens are available — that is the whole reason
 * this file exists separately from the per-section error.tsx files. The styles
 * are therefore inline and the palette is hard-coded; a stylesheet may be
 * exactly what failed to load.
 *
 * Deliberately plain, and deliberately not Next's default, which prints a
 * stack trace in development and an unbranded message in production.
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[global]", error);
  }, [error]);

  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#141210",
          color: "#FAF7F5",
          fontFamily:
            "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
          padding: "2rem",
        }}
      >
        <main style={{ maxWidth: "26rem", textAlign: "center" }}>
          <p
            style={{
              margin: 0,
              fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
              fontSize: "0.7rem",
              letterSpacing: "0.18em",
              textTransform: "uppercase",
              color: "#A8A09B",
            }}
          >
            Application error
          </p>
          <h1 style={{ margin: "0.75rem 0 0", fontSize: "1.5rem", letterSpacing: "-0.02em" }}>
            ProctorAI could not start
          </h1>
          <p style={{ margin: "0.75rem 0 0", fontSize: "0.9rem", lineHeight: 1.6, color: "#A8A09B" }}>
            Something failed before the page could be built. Nothing you were working on has been
            changed. Reloading usually resolves it.
          </p>
          {/* The digest is the only handle anyone has on the server-side log
              entry for this crash, so it is shown rather than swallowed. */}
          {error.digest && (
            <p
              style={{
                margin: "1rem 0 0",
                fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
                fontSize: "0.72rem",
                color: "#7E7671",
              }}
            >
              Reference: {error.digest}
            </p>
          )}
          <button
            type="button"
            onClick={reset}
            style={{
              marginTop: "1.5rem",
              appearance: "none",
              border: "none",
              borderRadius: "0.5rem",
              background: "#E8590C",
              color: "#fff",
              font: "inherit",
              fontSize: "0.9rem",
              fontWeight: 500,
              padding: "0.6rem 1.1rem",
              cursor: "pointer",
            }}
          >
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
