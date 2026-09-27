"use client";

import { useEffect, useRef, useState, type ElementType, type ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * The marketing page's one motion primitive.
 *
 * Everything that animates on scroll goes through this. No animation library is
 * added for it — the project ships none, and a scroll reveal does not justify a
 * runtime dependency.
 *
 * It is driven by a shared, rAF-throttled scroll pass rather than an
 * IntersectionObserver, and that is a correctness decision, not a preference.
 * An observer only reports a CHANGE of intersection state: when a nav anchor
 * jumps the viewport from above a section to below it, every element in
 * between goes from "not intersecting" straight to "not intersecting" without
 * ever crossing a threshold, so no callback fires and they stay at opacity 0
 * for the rest of the visit. Measured on this page that was 37 of 47 elements
 * permanently blank after one anchor click. A position check cannot miss.
 *
 * The rest of the behaviour:
 *   - it fires ONCE per element, then unregisters itself, so the shared pass
 *     shrinks to nothing as the page is read and costs literally zero after.
 *   - it animates only opacity and translate, both compositor properties, so a
 *     reveal cannot cause layout or paint work mid-scroll.
 *   - it collapses to nothing under prefers-reduced-motion, and the <noscript>
 *     rule keeps the content visible with JavaScript disabled.
 */

type Check = () => void;

/** Everything still waiting to be revealed. Empties as the page is read. */
const waiting = new Set<Check>();
let queued = false;

function runPass() {
  queued = false;
  // Copied, because a check that fires removes itself from the set.
  for (const check of [...waiting]) check();
}

function schedule() {
  if (queued) return;
  queued = true;
  requestAnimationFrame(runPass);
}

function watch(check: Check) {
  waiting.add(check);
  if (waiting.size === 1) {
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule, { passive: true });
  }
  // One pass on registration, so content already on screen at load — the hero —
  // does not wait for a scroll that may never come.
  schedule();

  return () => {
    waiting.delete(check);
    if (waiting.size === 0) {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    }
  };
}

export function Reveal({
  children,
  className,
  delay = 0,
  as: Tag = "div",
  distance = "sm",
}: {
  children: ReactNode;
  className?: string;
  /** Stagger, in ms. Keep siblings under ~240ms apart or the group drifts apart. */
  delay?: number;
  as?: ElementType;
  /** How far it travels. Larger is not better; this is a nudge, not an entrance. */
  distance?: "none" | "sm" | "md";
}) {
  const ref = useRef<HTMLElement>(null);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;

    const check = () => {
      const { top } = node.getBoundingClientRect();
      // Slightly inside the bottom edge, so the motion is finishing as the
      // element settles into view rather than starting there. No lower bound:
      // anything already scrolled past must show, which is the whole point.
      if (top < window.innerHeight * 0.92) {
        setShown(true);
        // Unregistering from inside the pass is safe: it iterates a copy.
        unwatch();
      }
    };

    const unwatch = watch(check);
    return unwatch;
  }, []);

  return (
    <Tag
      ref={ref}
      data-reveal
      data-shown={shown || undefined}
      style={delay ? { transitionDelay: `${delay}ms` } : undefined}
      className={cn(
        "opacity-0 transition-[opacity,translate] duration-700 ease-(--ease-entrance)",
        distance === "sm" && "translate-y-3",
        distance === "md" && "translate-y-6",
        "data-shown:translate-y-0 data-shown:opacity-100",
        "motion-reduce:translate-y-0 motion-reduce:opacity-100 motion-reduce:transition-none",
        className,
      )}
    >
      {children}
    </Tag>
  );
}

/**
 * Keeps the page readable when scripting is off.
 *
 * Rendered once per page rather than per Reveal — a hundred copies of the same
 * rule is not a fallback, it is a payload.
 */
export function RevealFallback() {
  return (
    <noscript>
      <style>{`[data-reveal]{opacity:1!important;transform:none!important}`}</style>
    </noscript>
  );
}
