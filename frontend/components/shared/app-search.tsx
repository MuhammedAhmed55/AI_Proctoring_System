"use client";

import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import type { NavGroup } from "@/components/shared/app-sidebar";
import { cn } from "@/lib/utils";

/** The platform never changes mid-session, so there is nothing to subscribe to. */
const neverChanges = () => () => {};

interface AppSearchProps {
  /**
   * The same nav groups the sidebar renders, so there is one list of
   * destinations per console and search cannot drift out of step with it.
   */
  groups: NavGroup[];
}

/**
 * The topbar search field, and the palette behind it.
 *
 * It searches this console's own destinations — nothing more. That is a real,
 * finished feature rather than a decorative input: a field that looked like
 * search but did nothing would be worse than no field at all. Searching
 * records (users, tests, subjects) needs endpoints that do not exist yet, and
 * can be added here later without touching the shell around it.
 */
export function AppSearch({ groups }: AppSearchProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const listId = useId();
  const listRef = useRef<HTMLDivElement>(null);

  const destinations = useMemo(
    () => groups.flatMap((group) => group.items.map((item) => ({ ...item, group: group.label }))),
    [groups],
  );

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return destinations;
    return destinations.filter(
      (d) => d.label.toLowerCase().includes(q) || d.group.toLowerCase().includes(q),
    );
  }, [destinations, query]);

  // Clamped on read rather than stored clamped: the result list shrinks as the
  // user types, and a stale index would otherwise point past the end of it.
  const active = results.length === 0 ? -1 : Math.min(activeIndex, results.length - 1);

  // Only worth advertising the shortcut if it is the right one for the
  // platform, and the platform is not knowable during a server render. Read
  // through useSyncExternalStore rather than an effect + setState, so the
  // server and the first client render agree without a cascading re-render.
  const isMac = useSyncExternalStore(
    neverChanges,
    () => /Mac|iPhone|iPad|iPod/i.test(navigator.userAgent),
    () => false,
  );

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        setOpen((value) => !value);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Keep the highlighted row on screen when it is reached with the keyboard.
  useEffect(() => {
    listRef.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: "nearest" });
  }, [active]);

  function onOpenChange(next: boolean) {
    setOpen(next);
    if (next) {
      setQuery("");
      setActiveIndex(0);
    }
  }

  function go(href: string) {
    setOpen(false);
    router.push(href);
  }

  function onInputKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (results.length === 0) return;
    const last = results.length - 1;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((i) => (Math.min(i, last) + 1) % results.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((i) => (Math.min(i, last) + last) % results.length);
    } else if (event.key === "Home") {
      event.preventDefault();
      setActiveIndex(0);
    } else if (event.key === "End") {
      event.preventDefault();
      setActiveIndex(last);
    } else if (event.key === "Enter" && active >= 0) {
      event.preventDefault();
      go(results[active].href);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => onOpenChange(true)}
        aria-keyshortcuts={isMac ? "Meta+K" : "Control+K"}
        className="flex h-full min-w-0 flex-1 items-center gap-2 rounded-lg px-2 text-left text-sm text-muted-foreground transition-colors duration-(--duration-fast) outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
      >
        <Search className="size-4 shrink-0" strokeWidth={1.75} aria-hidden />
        <span className="truncate">Search pages…</span>
        <kbd className="ml-auto hidden shrink-0 items-center gap-0.5 rounded-md border border-border/70 bg-background/70 px-1.5 py-0.5 font-mono text-[10px] font-medium text-muted-foreground sm:inline-flex">
          {isMac ? "⌘" : "Ctrl"}K
        </kbd>
      </button>

      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent
          showCloseButton={false}
          // Anchored near the top rather than centred: a list that grows
          // downwards should not push itself back up the screen as it fills.
          // Only the sm+ width is widened: the base max-w-[calc(100%-2rem)] is what
          // keeps a gutter either side on a phone.
          className="top-[12%] -translate-y-0 gap-0 overflow-hidden p-0 sm:max-w-xl"
        >
          <DialogTitle className="sr-only">Search pages</DialogTitle>
          <DialogDescription className="sr-only">
            Type to filter this console&rsquo;s pages, then press Enter to open one.
          </DialogDescription>

          <div className="flex items-center gap-2.5 border-b border-border/60 px-3.5">
            <Search
              className="size-4 shrink-0 text-muted-foreground"
              strokeWidth={1.75}
              aria-hidden
            />
            <input
              autoFocus
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setActiveIndex(0);
              }}
              onKeyDown={onInputKeyDown}
              placeholder="Search pages…"
              role="combobox"
              aria-expanded
              aria-controls={listId}
              aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
              aria-autocomplete="list"
              className="h-12 w-full min-w-0 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
            />
          </div>

          <div ref={listRef} id={listId} role="listbox" className="max-h-80 overflow-y-auto p-1.5">
            {results.length === 0 ? (
              <p className="px-2.5 py-8 text-center text-sm text-muted-foreground">
                No page matches &ldquo;{query.trim()}&rdquo;.
              </p>
            ) : (
              groups.map((group) => {
                const items = results.filter((result) => result.group === group.label);
                if (items.length === 0) return null;
                return (
                  <div key={group.label} className="pb-1 last:pb-0">
                    <div className="px-2.5 py-1.5 text-[11px] font-medium tracking-wide text-muted-foreground/70">
                      {group.label}
                    </div>
                    {items.map((item) => {
                      const index = results.indexOf(item);
                      const isActive = index === active;
                      return (
                        <Link
                          key={item.href}
                          id={`${listId}-${index}`}
                          href={item.href}
                          role="option"
                          aria-selected={isActive}
                          data-active={isActive}
                          onClick={() => setOpen(false)}
                          onMouseMove={() => setActiveIndex(index)}
                          className={cn(
                            "flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm outline-none",
                            isActive ? "bg-muted text-foreground" : "text-foreground/80",
                          )}
                        >
                          <item.icon
                            className={cn("size-4 shrink-0", isActive && "text-primary")}
                            strokeWidth={1.5}
                            aria-hidden
                          />
                          <span className="truncate">{item.label}</span>
                        </Link>
                      );
                    })}
                  </div>
                );
              })
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
