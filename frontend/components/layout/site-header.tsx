"use client";

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { Menu } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { ThemeToggle } from "@/components/theme-toggle";
import { cn } from "@/lib/utils";

const NAV_LINKS = [
  { label: "Platform", href: "#platform" },
  { label: "Proctoring", href: "#proctoring" },
  { label: "How it works", href: "#how-it-works" },
  { label: "Security", href: "#security" },
];

/**
 * The viewfinder-and-landmark mark: the same idea the product is built on,
 * at wordmark scale.
 */
function Mark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden>
      <path d="M2 6V3.5C2 2.67 2.67 2 3.5 2H6" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M18 6V3.5C18 2.67 17.33 2 16.5 2H14" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M2 14V16.5C2 17.33 2.67 18 3.5 18H6" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M18 14V16.5C18 17.33 17.33 18 16.5 18H14" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      <circle cx="7.5" cy="8" r="1.1" fill="currentColor" />
      <circle cx="12.5" cy="8" r="1.1" fill="currentColor" />
      <circle cx="10" cy="13" r="1.1" fill="currentColor" />
      <path d="M7.5 8L10 13M12.5 8L10 13" stroke="currentColor" strokeWidth="0.8" strokeOpacity="0.5" />
    </svg>
  );
}

/**
 * Whether the page has left the top.
 *
 * Read through useSyncExternalStore rather than an effect that calls setState
 * on mount: the server and the first client render agree, a reload halfway
 * down the page starts in the right state, and there is no cascading
 * re-render.
 */
function useScrolled() {
  return useSyncExternalStore(
    (onChange) => {
      window.addEventListener("scroll", onChange, { passive: true });
      return () => window.removeEventListener("scroll", onChange);
    },
    () => window.scrollY > 8,
    () => false,
  );
}

function NavLink({
  href,
  label,
  onClick,
  underline,
  className,
}: {
  href: string;
  label: string;
  onClick?: () => void;
  /** The hover rule. On in the bar, off in the mobile sheet — see below. */
  underline?: boolean;
  className?: string;
}) {
  return (
    <a
      href={href}
      onClick={onClick}
      className={cn(
        "group/nav relative rounded-lg px-3 py-1.5 text-sm text-muted-foreground transition-colors duration-(--duration-fast) outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50",
        className,
      )}
    >
      {label}
      {underline && (
        // Scaled rather than grown: a transform is composited, so the rule
        // arrives on the same tokens the tab indicator uses without asking the
        // browser to lay the header out again on every hover. origin-left makes
        // it read as the line being drawn in, left to right.
        <span
          aria-hidden
          className={cn(
            "absolute inset-x-3 bottom-1 h-0.5 origin-left scale-x-0 rounded-full bg-primary",
            "transition-transform duration-(--duration-base) ease-(--ease-entrance)",
            "group-hover/nav:scale-x-100 group-focus-visible/nav:scale-x-100",
            "motion-reduce:transition-none",
          )}
        />
      )}
    </a>
  );
}

/**
 * The marketing header: a floating bar rather than a full-width one.
 *
 * It sits inset from the page edges on its own surface, so the hero opens on
 * an uninterrupted background and the navigation reads as an object on the
 * page rather than a band across the top of it.
 *
 * The three regions are a grid, not a flex row with `justify-between`. With
 * flex, the centre group's position depends on how wide the brand and the
 * actions happen to be, so it drifts off centre as soon as either changes;
 * `auto 1fr auto` centres the links against the BAR, which is what makes the
 * composition hold when the CTA label or the wordmark changes length.
 *
 * Elevation, not position, responds to scroll: the bar gains a stronger
 * shadow and a more opaque surface once the page moves under it.
 */
export function SiteHeader() {
  const [open, setOpen] = useState(false);
  const scrolled = useScrolled();

  return (
    <header className="sticky top-0 z-50 px-4 pt-3 sm:px-6 sm:pt-4">
      <div
        data-scrolled={scrolled || undefined}
        className={cn(
          "mx-auto grid h-14 w-full max-w-5xl grid-cols-[auto_1fr_auto] items-center gap-3 rounded-2xl border px-2.5",
          "transition-[background-color,border-color,box-shadow] duration-(--duration-base) ease-(--ease-entrance)",
          "border-border/50 bg-card/80 shadow-raised backdrop-blur-lg",
          "data-scrolled:border-border/70 data-scrolled:bg-card/95 data-scrolled:shadow-overlay",
        )}
      >
        <Link
          href="/"
          className="flex shrink-0 items-center gap-2 rounded-lg pl-1.5 text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
        >
          <span className="flex size-7 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Mark className="size-4" />
          </span>
          <span className="text-[15px] font-semibold tracking-tight">ProctorAI</span>
        </Link>

        {/* The rule is a bar-only treatment. In the sheet these are full-width
            stacked rows, where a short line under the label reads as an
            underlined word rather than as navigation. */}
        <nav className="hidden items-center justify-center gap-0.5 md:flex">
          {NAV_LINKS.map((link) => (
            <NavLink key={link.href} href={link.href} label={link.label} underline />
          ))}
        </nav>

        {/* Empty centre cell on mobile keeps the grid's three regions intact
            so the actions stay hard right. */}
        <span className="md:hidden" aria-hidden />

        <div className="flex shrink-0 items-center gap-1">
          <ThemeToggle />

          <Button
            nativeButton={false}
            variant="ghost"
            size="sm"
            className="hidden md:inline-flex"
            render={<Link href="/login" />}
          >
            Log in
          </Button>
          <Button
            nativeButton={false}
            size="sm"
            className="hidden px-3.5 md:inline-flex"
            render={<Link href="/register" />}
          >
            Get started
          </Button>

          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger
              render={
                <Button variant="ghost" size="icon" className="md:hidden" aria-label="Open menu" />
              }
            >
              <Menu className="size-5" />
            </SheetTrigger>
            <SheetContent side="right" className="w-72">
              <SheetHeader>
                <SheetTitle className="flex items-center gap-2">
                  <span className="flex size-7 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                    <Mark className="size-4" />
                  </span>
                  ProctorAI
                </SheetTitle>
              </SheetHeader>

              <nav className="flex flex-col gap-1 px-4">
                {NAV_LINKS.map((link) => (
                  <NavLink
                    key={link.href}
                    href={link.href}
                    label={link.label}
                    onClick={() => setOpen(false)}
                    // Comfortable thumb targets in the sheet, where these are
                    // the only way to navigate.
                    className="px-3 py-3 text-base"
                  />
                ))}
                <NavLink
                  href="#faq"
                  label="FAQ"
                  onClick={() => setOpen(false)}
                  className="px-3 py-3 text-base"
                />

                <div className="mt-4 flex flex-col gap-2">
                  <Button
                    nativeButton={false}
                    variant="outline"
                    render={<Link href="/login" />}
                    onClick={() => setOpen(false)}
                  >
                    Log in
                  </Button>
                  <Button
                    nativeButton={false}
                    render={<Link href="/register" />}
                    onClick={() => setOpen(false)}
                  >
                    Get started
                  </Button>
                </div>
              </nav>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}
