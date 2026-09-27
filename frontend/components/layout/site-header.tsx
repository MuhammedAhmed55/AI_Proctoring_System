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
 * on mount: the server and the first client render agree, a reload halfway down
 * the page starts in the right state, and there is no cascading re-render.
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
  className,
}: {
  href: string;
  label: string;
  onClick?: () => void;
  className?: string;
}) {
  return (
    <a
      href={href}
      onClick={onClick}
      className={cn(
        "relative rounded-lg px-3 py-1.5 text-sm text-muted-foreground transition-colors duration-(--duration-fast) outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50",
        className,
      )}
    >
      {label}
    </a>
  );
}

/**
 * The marketing header.
 *
 * Full-width and transparent at the top of the page, settling into a blurred
 * bar with a hairline once the page moves — so the hero opens on an
 * uninterrupted surface and the navigation still separates itself from content
 * scrolling underneath it.
 *
 * The floating pill this replaces carried an "All systems live" indicator with
 * nothing behind it; there is no status page, so it is gone rather than
 * decorative.
 */
export function SiteHeader() {
  const [open, setOpen] = useState(false);
  const scrolled = useScrolled();

  return (
    <header
      data-scrolled={scrolled || undefined}
      className={cn(
        "sticky top-0 z-50 w-full transition-[background-color,border-color,backdrop-filter] duration-(--duration-base) ease-(--ease-entrance)",
        "border-b border-transparent",
        "data-scrolled:border-border/60 data-scrolled:bg-background/80 data-scrolled:backdrop-blur-xl",
      )}
    >
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4 px-5 sm:px-8">
        <Link
          href="/"
          className="flex shrink-0 items-center gap-2 rounded-lg text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
        >
          <span className="flex size-7 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Mark className="size-4" />
          </span>
          <span className="text-[15px] font-semibold tracking-tight">ProctorAI</span>
        </Link>

        <nav className="hidden items-center gap-1 md:flex">
          {NAV_LINKS.map((link) => (
            <NavLink key={link.href} href={link.href} label={link.label} />
          ))}
        </nav>

        <div className="hidden items-center gap-2 md:flex">
          <ThemeToggle />
          <Button nativeButton={false} variant="ghost" size="sm" render={<Link href="/login" />}>
            Log in
          </Button>
          <Button nativeButton={false} size="sm" className="px-3.5" render={<Link href="/register" />}>
            Get started
          </Button>
        </div>

        <div className="flex items-center gap-1 md:hidden">
          <ThemeToggle />
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger render={<Button variant="ghost" size="icon" aria-label="Open menu" />}>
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
                <a
                  href="#faq"
                  onClick={() => setOpen(false)}
                  className="rounded-lg px-3 py-3 text-base text-muted-foreground transition-colors hover:text-foreground"
                >
                  FAQ
                </a>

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
