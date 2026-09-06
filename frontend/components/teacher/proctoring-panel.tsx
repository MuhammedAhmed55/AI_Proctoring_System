"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { ProctoringSettings } from "@/lib/types/teacher";
import { cn } from "@/lib/utils";

/**
 * Per-test invigilation configuration.
 *
 * Every change is saved against this test alone. Nothing here reads or writes a
 * global setting, so a teacher cannot alter how other tests are invigilated,
 * and a live test keeps the configuration it was published with — the server
 * refuses edits once it starts.
 */

type ToggleKey =
  | "camera_enabled"
  | "fullscreen_enforced"
  | "tab_monitoring"
  | "phone_detection"
  | "book_detection"
  | "multiple_face_detection";

type ThresholdKey =
  | "tab_violation_threshold"
  | "phone_detection_threshold"
  | "book_detection_threshold"
  | "multiple_face_threshold";

/** Column name -> the API's camelCase field. One place, not scattered. */
const API_FIELD: Record<ToggleKey | ThresholdKey, string> = {
  camera_enabled: "cameraEnabled",
  fullscreen_enforced: "fullscreenEnforced",
  tab_monitoring: "tabMonitoring",
  phone_detection: "phoneDetection",
  book_detection: "bookDetection",
  multiple_face_detection: "multipleFaceDetection",
  tab_violation_threshold: "tabViolationThreshold",
  phone_detection_threshold: "phoneDetectionThreshold",
  book_detection_threshold: "bookDetectionThreshold",
  multiple_face_threshold: "multipleFaceThreshold",
};

const DETECTORS: {
  toggle: ToggleKey;
  threshold?: ThresholdKey;
  label: string;
  description: string;
}[] = [
  {
    toggle: "camera_enabled",
    label: "Camera",
    description: "Requires a working webcam for the whole attempt.",
  },
  {
    toggle: "fullscreen_enforced",
    label: "Fullscreen",
    description: "The test must be taken in fullscreen mode.",
  },
  {
    toggle: "tab_monitoring",
    threshold: "tab_violation_threshold",
    label: "Tab monitoring",
    description: "Flags switching away from the test.",
  },
  {
    toggle: "phone_detection",
    threshold: "phone_detection_threshold",
    label: "Phone detection",
    description: "Flags a phone appearing in frame.",
  },
  {
    toggle: "book_detection",
    threshold: "book_detection_threshold",
    label: "Book detection",
    description: "Flags books or notes appearing in frame.",
  },
  {
    toggle: "multiple_face_detection",
    threshold: "multiple_face_threshold",
    label: "Multiple faces",
    description: "Flags more than one person in frame.",
  },
];

export function ProctoringPanel({
  testId,
  settings,
  readOnly,
  readOnlyReason,
}: {
  testId: string;
  settings: ProctoringSettings;
  readOnly: boolean;
  readOnlyReason?: string;
}) {
  const router = useRouter();
  // Local overlay so a control reflects the click immediately rather than
  // snapping back to the server value while the request is in flight.
  const [pending, setPending] = useState<Partial<ProctoringSettings>>({});
  const [saving, setSaving] = useState<string | null>(null);

  const current = { ...settings, ...pending };

  async function save(key: ToggleKey | ThresholdKey, value: boolean | number) {
    setPending((prev) => ({ ...prev, [key]: value }));
    setSaving(key);
    try {
      const res = await fetch(`/api/teacher/tests/${testId}/proctoring`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ [API_FIELD[key]]: value }),
      });
      const json = await res.json();
      if (!res.ok) {
        setPending((prev) => {
          const next = { ...prev };
          delete next[key];
          return next;
        });
        toast.error(json.message ?? "Could not save that setting.");
        return;
      }
      router.refresh();
    } catch {
      setPending((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
      toast.error("Network error. Please check your connection and try again.");
    } finally {
      setSaving(null);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-0.5">
        <h2 className="text-sm font-semibold">Proctoring</h2>
        <p className="text-xs text-muted-foreground text-pretty">
          Saved against this test only. A live test keeps the configuration it was published with.
        </p>
      </div>

      {readOnly && readOnlyReason && (
        <p className="rounded-lg border border-border bg-muted/40 px-3.5 py-3 text-sm text-muted-foreground">
          {readOnlyReason}
        </p>
      )}

      <div className="divide-y divide-border rounded-lg border border-border bg-card">
        {DETECTORS.map((detector) => {
          const enabled = current[detector.toggle] as boolean;
          const thresholdValue = detector.threshold
            ? (current[detector.threshold] as number)
            : null;

          return (
            <div
              key={detector.toggle}
              className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6"
            >
              <div className="flex min-w-0 flex-col gap-0.5">
                <p className="flex items-center gap-2 text-sm font-medium">
                  {detector.label}
                  {saving === detector.toggle && (
                    <Loader2 className="size-3.5 animate-spin text-muted-foreground" aria-hidden />
                  )}
                </p>
                <p className="text-sm text-muted-foreground text-pretty">
                  {detector.description}
                </p>
              </div>

              <div className="flex shrink-0 items-center gap-3">
                {detector.threshold && (
                  <div className="flex items-center gap-2">
                    <Label
                      htmlFor={`${detector.threshold}-input`}
                      className="text-xs whitespace-nowrap text-muted-foreground"
                    >
                      Flag after
                    </Label>
                    <Input
                      id={`${detector.threshold}-input`}
                      type="number"
                      min={0}
                      max={50}
                      value={thresholdValue ?? 0}
                      disabled={readOnly || !enabled}
                      onChange={(e) => {
                        const next = Number(e.target.value);
                        if (Number.isNaN(next) || next < 0 || next > 50) return;
                        save(detector.threshold!, next);
                      }}
                      className="h-9 w-16 text-center"
                      aria-label={`${detector.label} threshold`}
                    />
                  </div>
                )}

                <label
                  className={cn(
                    "inline-flex cursor-pointer items-center gap-2 rounded-lg border border-input px-3 py-2 text-sm transition-colors",
                    "has-focus-visible:border-ring has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
                    readOnly && "cursor-not-allowed opacity-60",
                  )}
                >
                  <input
                    type="checkbox"
                    checked={enabled}
                    disabled={readOnly}
                    onChange={(e) => save(detector.toggle, e.target.checked)}
                    className="size-4 accent-primary outline-none"
                  />
                  <span className="w-7 text-xs font-medium">{enabled ? "On" : "Off"}</span>
                  <span className="sr-only">{detector.label}</span>
                </label>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
