"use client";

import { useState } from "react";
import { Download, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";

/**
 * Downloads the printable proctoring report.
 *
 * Fetched rather than linked so a failure can be reported in the interface.
 * A plain anchor to the route would navigate away and leave the teacher on a
 * JSON error page when the reporting backend is not running — which, since
 * FastAPI is a separate process, is a realistic everyday state rather than an
 * edge case.
 *
 * The filename comes from the backend's Content-Disposition, so the browser
 * and the PDF agree on what the document is called.
 */
export function DownloadReportButton({ attemptId }: { attemptId: string }) {
  const [busy, setBusy] = useState(false);

  async function download() {
    setBusy(true);
    try {
      const response = await fetch(`/api/teacher/attempts/${attemptId}/report`);

      if (!response.ok) {
        const message = await response
          .json()
          .then((body: { message?: string }) => body.message)
          .catch(() => undefined);
        toast.error(message ?? "The report could not be generated.");
        return;
      }

      const blob = await response.blob();
      const disposition = response.headers.get("Content-Disposition") ?? "";
      const match = /filename="([^"]+)"/.exec(disposition);

      // A short-lived object URL and a synthetic click: the alternative is a
      // navigation, which is what this component exists to avoid.
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = match?.[1] ?? "proctoring_report.pdf";
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch {
      toast.error("Network error. Please check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Button variant="outline" size="sm" onClick={download} disabled={busy}>
      {busy ? (
        <Loader2 className="size-4 animate-spin" aria-hidden />
      ) : (
        <Download className="size-4" aria-hidden />
      )}
      Download PDF
    </Button>
  );
}
