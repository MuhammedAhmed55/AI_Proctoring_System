"use client";

import { useState, type ReactNode } from "react";

import { SegmentedTabPanel, SegmentedTabs } from "@/components/shared/segmented-tabs";

type TabId = "details" | "questions" | "proctoring" | "preview";

/**
 * Tab switching only. Every panel is rendered on the server and handed in as
 * children, so the preview stays a server component and no test data is
 * duplicated into client state.
 */
export function TestEditorTabs({
  questionCount,
  details,
  questions,
  proctoring,
  preview,
}: {
  questionCount: number;
  details: ReactNode;
  questions: ReactNode;
  proctoring: ReactNode;
  preview: ReactNode;
}) {
  const [tab, setTab] = useState<TabId>("details");

  const TABS = [
    { id: "details" as const, label: "Details" },
    { id: "questions" as const, label: "Questions", count: questionCount },
    { id: "proctoring" as const, label: "Proctoring" },
    { id: "preview" as const, label: "Preview" },
  ];

  const panels: Record<TabId, ReactNode> = { details, questions, proctoring, preview };

  return (
    <div className="flex flex-col gap-5">
      <SegmentedTabs tabs={TABS} value={tab} onChange={setTab} aria-label="Test sections" />
      <SegmentedTabPanel id={tab}>{panels[tab]}</SegmentedTabPanel>
    </div>
  );
}
