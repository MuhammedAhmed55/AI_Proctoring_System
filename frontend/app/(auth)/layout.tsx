import Link from "next/link";
import { FileCheck2, MonitorSmartphone, ScanFace, ShieldCheck } from "lucide-react";

import { ThemeToggle } from "@/components/theme-toggle";

const HIGHLIGHTS = [
  {
    icon: ScanFace,
    title: "Identity verified continuously",
    description: "Face matching runs before the exam starts and throughout the session.",
  },
  {
    icon: MonitorSmartphone,
    title: "Screen and audio awareness",
    description: "Tab switches, unauthorized apps, and background voices are flagged live.",
  },
  {
    icon: FileCheck2,
    title: "Evidence-backed reports",
    description: "Every flag is timestamped, so reviewers decide from evidence, not guesswork.",
  },
];

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-full flex-1 lg:grid-cols-[1.05fr_1fr]">
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-[linear-gradient(150deg,var(--cta-start),var(--cta-end))] p-12 text-white lg:flex">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(closest-side,rgba(255,255,255,0.16),transparent)] bg-[length:70%_70%] bg-[position:80%_-10%] bg-no-repeat opacity-60"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[repeating-linear-gradient(90deg,rgba(255,255,255,0.06)_0px,transparent_1px,transparent_72px)] [mask-image:linear-gradient(to_bottom,black,transparent)]"
        />

        <Link href="/" className="relative flex items-center gap-2.5 text-lg font-bold">
          <ShieldCheck className="size-6" />
          <span>ProctorAI</span>
        </Link>

        <div className="relative flex flex-col gap-10">
          <div className="flex flex-col gap-4">
            <h2 className="max-w-md text-3xl font-bold tracking-tight text-balance">
              Exam integrity, monitored by AI. Not guesswork.
            </h2>
            <p className="max-w-md text-white/70 text-pretty">
              Sign in to manage assessments, review integrity reports, and keep every exam fair.
            </p>
          </div>

          <ul className="flex flex-col gap-5">
            {HIGHLIGHTS.map((item) => (
              <li key={item.title} className="flex items-start gap-3.5">
                <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg bg-white/12 ring-1 ring-white/15">
                  <item.icon className="size-4.5" strokeWidth={1.75} />
                </span>
                <div className="flex flex-col gap-0.5">
                  <p className="text-sm font-medium">{item.title}</p>
                  <p className="max-w-sm text-sm text-white/60 text-pretty">{item.description}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-xs text-white/50">
          © {new Date().getFullYear()} ProctorAI. Built for exam integrity, at scale.
        </p>
      </aside>

      <div className="flex flex-col">
        <header className="flex items-center justify-between px-5 py-5 sm:px-8">
          <Link href="/" className="flex items-center gap-2 font-bold lg:invisible">
            <ShieldCheck className="size-5 text-primary" />
            <span>ProctorAI</span>
          </Link>
          <ThemeToggle />
        </header>

        <main className="flex flex-1 items-center justify-center px-5 pb-14 sm:px-8">
          <div className="w-full max-w-[26rem]">{children}</div>
        </main>
      </div>
    </div>
  );
}
