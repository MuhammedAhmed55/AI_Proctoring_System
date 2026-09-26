"use client";

import Link from "next/link";
import { useState } from "react";
import { Menu } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { ThemeToggle } from "@/components/theme-toggle";

const NAV_LINKS = [
  { label: "Features", href: "#features" },
  { label: "How it works", href: "#how-it-works" },
  { label: "Testimonials", href: "#testimonials" },
  { label: "FAQ", href: "#faq" },
];

// A small viewfinder-and-landmark mark, echoing the face-tracking
// diagram used in the hero, at wordmark scale.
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

function NavLink({ href, label, onClick }: { href: string; label: string; onClick?: () => void }) {
  return (
    <a
      href={href}
      onClick={onClick}
      className="rounded-full px-3.5 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
    >
      {label}
    </a>
  );
}

export function SiteHeader() {
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-50 w-full px-3 pt-3 sm:px-4 sm:pt-4">
      <style>{`@import url('https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@600;700&display=swap');`}</style>

      <div className="mx-auto flex h-14 max-w-5xl items-center justify-between rounded-2xl border border-border/60 bg-background/70 px-3 shadow-lg shadow-black/[0.03] backdrop-blur-xl sm:px-4">
        <Link href="/" className="flex shrink-0 items-center gap-2 text-foreground">
          <span className="flex size-7 items-center justify-center rounded-full border border-border text-primary">
            <Mark className="size-4" />
          </span>
          <span
            className="text-[15px] font-semibold tracking-tight"
            style={{ fontFamily: "'Space Grotesk', ui-sans-serif, system-ui, sans-serif" }}
          >
            ProctorAI
          </span>
        </Link>

        <nav className="hidden items-center gap-0.5 rounded-full border border-transparent md:flex">
          {NAV_LINKS.map((link) => (
            <NavLink key={link.href} href={link.href} label={link.label} />
          ))}
        </nav>

        <div className="hidden items-center gap-3 md:flex">
          <div className="flex items-center gap-1.5 rounded-full border border-border/60 px-2.5 py-1 text-xs text-muted-foreground">
            <span className="relative flex size-1.5">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-500/70" />
              <span className="relative inline-flex size-1.5 rounded-full bg-emerald-500" />
            </span>
            All systems live
          </div>

          <div className="h-5 w-px bg-border" />

          <ThemeToggle />

          <Button
            nativeButton={false}
            variant="ghost"
            size="sm"
            render={<Link href="/login" />}
          >
            Log in
          </Button>

          {/* Radius follows the Button primitive (8px) rather than being pinned
              here - the hairline wrapper has to match it or it shows as a
              crescent at the corners. */}
          <span className="rounded-lg bg-gradient-to-b from-primary/40 to-primary/10 p-px">
            <Button
              nativeButton={false}
              size="sm"
              className="px-4 shadow-sm"
              render={<Link href="/register" />}
            >
              Sign up
            </Button>
          </span>
        </div>

        <div className="flex items-center gap-1 md:hidden">
          <ThemeToggle />
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger
              render={<Button variant="ghost" size="icon" aria-label="Open menu" />}
            >
              <Menu className="size-5" />
            </SheetTrigger>
            <SheetContent side="right" className="w-72">
              <SheetHeader>
                <SheetTitle className="flex items-center gap-2">
                  <span className="flex size-7 items-center justify-center rounded-full border border-border text-primary">
                    <Mark className="size-4" />
                  </span>
                  <span style={{ fontFamily: "'Space Grotesk', ui-sans-serif, system-ui, sans-serif" }}>
                    ProctorAI
                  </span>
                </SheetTitle>
              </SheetHeader>
              <nav className="flex flex-col gap-1 px-4">
                {NAV_LINKS.map((link) => (
                  <a
                    key={link.href}
                    href={link.href}
                    onClick={() => setOpen(false)}
                    className="rounded-full px-3 py-2.5 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                  >
                    {link.label}
                  </a>
                ))}
                <div className="mt-4 flex flex-col gap-2">
                  <Button
                    nativeButton={false}
                    variant="outline"
                    render={<Link href="/login" />}
                  >
                    Log in
                  </Button>
                  <Button nativeButton={false} render={<Link href="/register" />}>
                    Sign up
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