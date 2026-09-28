"use client";

import { useEffect, useRef, useState } from "react";

import { cn } from "@/lib/utils";

export interface SegmentedTab<T extends string> {
  id: T;
  label: string;
  /** Optional count, e.g. the number of rows behind the tab. */
  count?: number;
}

interface SegmentedTabsProps<T extends string> {
  tabs: readonly SegmentedTab<T>[];
  value: T;
  onChange: (value: T) => void;
  "aria-label": string;
}

/**
 * The tab bar used across every console.
 *
 * It was a segmented control: a filled rail with the active tab as a raised
 * pill inside it. That is the right component for choosing a mode in place —
 * a unit toggle, a chart range — but every use here navigates between whole
 * report views, and a heavy container made the navigation compete with the
 * content it was introducing. It also read as a button inside a button.
 *
 * Now it is an underline bar that sits directly on the page: the row is a
 * hairline, the active tab is strong text over a brand-coloured rule, and the
 * rule slides between tabs. Closer to typography than to a widget, which is
 * what lets the reports and tables below it stay the focus.
 *
 * The indicator is measured rather than guessed, because the tabs are label
 * width — there is no fixed step to animate along. Measurement runs in a
 * rAF from a ResizeObserver, so it survives font loading, a container resize
 * and a count changing from 9 to 10.
 *
 * Semantics are unchanged: a real tablist, roving tabindex, arrow keys, Home
 * and End. Only the appearance moved.
 */
export function SegmentedTabs<T extends string>({
  tabs,
  value,
  onChange,
  "aria-label": ariaLabel,
}: SegmentedTabsProps<T>) {
  const listRef = useRef<HTMLDivElement>(null);
  const [indicator, setIndicator] = useState({ left: 0, width: 0 });

  useEffect(() => {
    const list = listRef.current;
    if (!list) return;

    let frame = 0;

    const measure = () => {
      const active = list.querySelector<HTMLElement>('[data-active="true"]');
      if (!active) return;
      setIndicator({ left: active.offsetLeft, width: active.offsetWidth });

      // Keep the active tab on screen when the row overflows, without
      // scrolling the page: only the row itself is nudged.
      //
      // The overflow lives on the wrapper, not on the list — the list is w-max,
      // so it is exactly as wide as its content and never reports an overflow
      // of its own. Measuring the list here silently disabled this.
      const scroller = list.parentElement;
      if (scroller && scroller.scrollWidth > scroller.clientWidth) {
        active.scrollIntoView({ inline: "nearest", block: "nearest" });
      }
    };

    // Never synchronously in the effect body — that is a cascading render, and
    // the layout it depends on may not be settled yet anyway.
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };

    schedule();

    const observer = new ResizeObserver(schedule);
    observer.observe(list);
    for (const child of list.children) observer.observe(child);

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [value, tabs.length]);

  function handleKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    const index = tabs.findIndex((tab) => tab.id === value);
    let next = index;

    if (event.key === "ArrowRight") next = (index + 1) % tabs.length;
    else if (event.key === "ArrowLeft") next = (index - 1 + tabs.length) % tabs.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = tabs.length - 1;
    else return;

    event.preventDefault();
    onChange(tabs[next].id);
  }

  return (
    // no-scrollbar so a narrow screen scrolls without a bar cutting across the
    // hairline. -mb-px lets the row's border sit on the section's own edge
    // rather than drawing a second line beneath it.
    <div className="no-scrollbar -mb-px overflow-x-auto">
      <div
        ref={listRef}
        role="tablist"
        aria-label={ariaLabel}
        onKeyDown={handleKeyDown}
        className="relative flex w-max min-w-full items-center gap-6 border-b border-border"
      >
        {tabs.map((tab) => {
          const active = tab.id === value;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              id={`tab-${tab.id}`}
              data-active={active}
              aria-selected={active}
              aria-controls={`panel-${tab.id}`}
              tabIndex={active ? 0 : -1}
              onClick={() => onChange(tab.id)}
              className={cn(
                "group relative -mb-px inline-flex items-baseline gap-1.5 border-b-2 border-transparent pb-3 text-sm whitespace-nowrap",
                "transition-colors duration-(--duration-fast) outline-none",
                "focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                active
                  ? "font-medium text-foreground"
                  : "text-muted-foreground hover:border-border hover:text-foreground",
              )}
            >
              {tab.label}
              {tab.count !== undefined && (
                <span
                  className={cn(
                    "text-xs tabular-nums transition-colors duration-(--duration-fast)",
                    active ? "text-primary" : "text-muted-foreground/60",
                  )}
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}

        {/* The moving rule. Hidden until the first measurement lands, so it
            never appears as a zero-width dot at the origin. */}
        <span
          aria-hidden
          style={{ translate: `${indicator.left}px 0`, width: `${indicator.width}px` }}
          className={cn(
            "absolute bottom-0 left-0 h-0.5 rounded-full bg-primary",
            "transition-[translate,width,opacity] duration-(--duration-base) ease-(--ease-entrance)",
            "motion-reduce:transition-none",
            indicator.width === 0 && "opacity-0",
          )}
        />
      </div>
    </div>
  );
}

/** Panel wrapper that pairs with SegmentedTabs for correct tab semantics. */
export function SegmentedTabPanel({
  id,
  children,
}: {
  id: string;
  children: React.ReactNode;
}) {
  return (
    <div role="tabpanel" id={`panel-${id}`} aria-labelledby={`tab-${id}`} tabIndex={0} className="outline-none">
      {children}
    </div>
  );
}
