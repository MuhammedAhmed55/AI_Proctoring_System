import { ArrowRight, ShieldAlert, ShieldCheck } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

// Landmark points are laid out on a 240x280 face map. Each entry is
// [x, y]. This isn't a real detector's output — it's a plausible
// mesh drawn by hand to read as "68-point tracking" at a glance.
const LANDMARKS = [
  [85, 95], [100, 88], [115, 90], [125, 90], [140, 88], [155, 95],
  [85, 110], [95, 110], [105, 110], [135, 110], [145, 110], [155, 110],
  [120, 100], [120, 150], [110, 155], [130, 155],
  [100, 185], [120, 178], [140, 185], [120, 195],
  [75, 130], [165, 130],
  [60, 140], [65, 175], [75, 205], [90, 225], [120, 235],
  [150, 225], [165, 205], [175, 175], [180, 140],
];

const MESH_LINES = [
  [[85, 95], [100, 88]], [[100, 88], [115, 90]],
  [[125, 90], [140, 88]], [[140, 88], [155, 95]],
  [[85, 110], [95, 110]], [[95, 110], [105, 110]],
  [[135, 110], [145, 110]], [[145, 110], [155, 110]],
  [[100, 88], [95, 110]], [[140, 88], [145, 110]],
  [[120, 100], [120, 150]], [[120, 150], [110, 155]], [[120, 150], [130, 155]],
  [[105, 110], [120, 100]], [[135, 110], [120, 100]],
  [[110, 155], [100, 185]], [[130, 155], [140, 185]],
  [[110, 155], [120, 178]], [[130, 155], [120, 178]],
  [[100, 185], [120, 178]], [[120, 178], [140, 185]],
  [[100, 185], [120, 195]], [[120, 195], [140, 185]],
  [[75, 130], [95, 110]], [[165, 130], [145, 110]],
  [[75, 130], [60, 140]], [[165, 130], [180, 140]],
  [[60, 140], [65, 175]], [[65, 175], [75, 205]], [[75, 205], [90, 225]],
  [[90, 225], [120, 235]], [[120, 235], [150, 225]], [[150, 225], [165, 205]],
  [[165, 205], [175, 175]], [[175, 175], [180, 140]],
  [[75, 205], [100, 185]], [[165, 205], [140, 185]],
  [[65, 175], [75, 130]], [[175, 175], [165, 130]],
];

const CALLOUTS = [
  { point: [95, 110], label: "EYE-L 095,110", labelPos: [10, 78] },
  { point: [120, 150], label: "NOSE 120,150", labelPos: [186, 148] },
  { point: [120, 235], label: "JAW-C 120,235", labelPos: [156, 252] },
];

function FaceMesh() {
  return (
    <svg
      viewBox="0 0 240 280"
      className="h-full w-full"
      role="img"
      aria-label="Diagram of facial landmark points tracked during an exam session"
    >
      <path
        d="M120,20 C170,20 200,60 200,120 C200,180 170,240 120,260 C70,240 40,180 40,120 C40,60 70,20 120,20 Z"
        fill="none"
        stroke="var(--scan)"
        strokeOpacity="0.22"
        strokeWidth="1"
      />

      {MESH_LINES.map(([[x1, y1], [x2, y2]], i) => (
        <line
          key={i}
          x1={x1}
          y1={y1}
          x2={x2}
          y2={y2}
          stroke="var(--scan)"
          strokeOpacity="0.35"
          strokeWidth="0.75"
        />
      ))}

      {LANDMARKS.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="2" fill="var(--scan)" fillOpacity="0.85" />
      ))}

      {CALLOUTS.map(({ point: [px, py], label, labelPos: [lx, ly] }, i) => (
        <g key={i}>
          <circle cx={px} cy={py} r="4" fill="none" stroke="var(--scan)" strokeWidth="1">
            <animate attributeName="r" values="4;7;4" dur="2.4s" repeatCount="indefinite" begin={`${i * 0.4}s`} />
            <animate attributeName="opacity" values="1;0;1" dur="2.4s" repeatCount="indefinite" begin={`${i * 0.4}s`} />
          </circle>
          <circle cx={px} cy={py} r="2.5" fill="var(--scan)" />
          <line x1={px} y1={py} x2={lx} y2={ly} stroke="var(--scan)" strokeOpacity="0.5" strokeWidth="0.75" />
          <text
            x={lx + (lx > 120 ? 4 : -4)}
            y={ly}
            fontFamily="var(--font-mono)"
            fontSize="8"
            fill="var(--scan)"
            fillOpacity="0.9"
            textAnchor={lx > 120 ? "start" : "end"}
            dominantBaseline="middle"
          >
            {label}
          </text>
        </g>
      ))}
    </svg>
  );
}

export function HeroSection() {
  return (
    <section
      style={{
        "--scan": "#3E7CFF",
        "--verify": "#35C48C",
        "--flag": "#E8A33D",
        "--console": "#0D1117",
        "--console-line": "#212938",
        "--font-display": "'Space Grotesk', ui-sans-serif, system-ui, sans-serif",
        "--font-mono": "'IBM Plex Mono', ui-monospace, SFMono-Regular, monospace",
        // CSS custom properties are not in React's CSSProperties, so the cast
        // is what lets them be set inline. No runtime effect.
      } as React.CSSProperties}
      className="relative overflow-hidden bg-background"
    >
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;600;700&family=IBM+Plex+Mono:wght@400;500&display=swap');

        .scanline {
          position: absolute;
          left: 6%;
          right: 6%;
          height: 2px;
          background: linear-gradient(90deg, transparent, var(--scan), transparent);
          box-shadow: 0 0 12px 1px var(--scan);
          animation: sweep 3.6s ease-in-out infinite;
        }
        @keyframes sweep {
          0%   { top: 8%; opacity: 0; }
          8%   { opacity: 1; }
          50%  { top: 88%; opacity: 1; }
          58%  { opacity: 0; }
          100% { top: 8%; opacity: 0; }
        }
        @media (prefers-reduced-motion: reduce) {
          .scanline { animation: none; opacity: 0.6; top: 45%; }
        }
      `}</style>

      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 -top-40 -z-10 h-[560px]"
        style={{
          background:
            "radial-gradient(closest-side, color-mix(in oklch, var(--scan) 9%, transparent), transparent)",
        }}
      />

      <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-16 sm:px-6 lg:grid-cols-2 lg:gap-12 lg:py-20 lg:px-8">
        <div className="flex flex-col items-start gap-7">
          <Badge
            variant="secondary"
            className="flex items-center gap-1.5 rounded-full border border-border px-3 py-1 font-normal"
          >
            <span className="relative flex size-1.5">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-500/70" />
              <span className="relative inline-flex size-1.5 rounded-full bg-emerald-500" />
            </span>
            Trusted by 500+ institutions worldwide
          </Badge>

          <h1
            className="text-4xl leading-[1.06] tracking-tight text-balance sm:text-5xl lg:text-[3.4rem]"
            style={{ fontFamily: "var(--font-display)", fontWeight: 600 }}
          >
            AI that watches the exam, not the candidate&apos;s browser history.
          </h1>

          <p className="max-w-xl text-lg text-muted-foreground text-pretty">
            ProctorAI tracks 68 points across a candidate&apos;s face alongside tab
            and audio activity, then turns what it sees into flags your team
            can actually review — not a raw recording to scrub through.
          </p>

          <div className="flex flex-col gap-3 sm:flex-row">
            <span className="rounded-full bg-gradient-to-b from-primary/40 to-primary/10 p-px">
              <Button size="lg" className="gap-2 rounded-full px-6 shadow-sm">
                Book a demo <ArrowRight className="size-4" />
              </Button>
            </span>
            <Button size="lg" variant="outline" className="rounded-full px-6">
              Explore features
            </Button>
          </div>

          <div className="flex items-center gap-5 pt-1 text-sm text-muted-foreground">
            <div className="flex items-baseline gap-1.5">
              <span className="text-base font-semibold tabular-nums text-foreground">99.6%</span>
              flag accuracy
            </div>
            <div className="h-4 w-px bg-border" />
            <div className="flex items-baseline gap-1.5">
              <span className="text-base font-semibold tabular-nums text-foreground">2M+</span>
              exams proctored
            </div>
          </div>
        </div>

        <div className="relative w-full max-w-md justify-self-center lg:justify-self-end">
          <div
            aria-hidden
            className="pointer-events-none absolute -inset-8 -z-10 rounded-[2.5rem] opacity-60 blur-3xl"
            style={{
              background:
                "radial-gradient(closest-side, color-mix(in oklch, var(--scan) 28%, transparent), transparent)",
            }}
          />

          <div className="rounded-[1.75rem] bg-gradient-to-b from-white/10 to-transparent p-px shadow-2xl">
            <div
              className="relative overflow-hidden rounded-[1.7rem] p-4 sm:p-5"
              style={{ background: "var(--console)", border: "1px solid var(--console-line)" }}
            >
              <div className="flex items-center justify-between text-sm">
                <div className="flex items-center gap-2 font-medium text-white">
                  <span className="relative flex size-2">
                    <span className="absolute inline-flex size-full animate-ping rounded-full bg-red-500/70" />
                    <span className="relative inline-flex size-2 rounded-full bg-red-500" />
                  </span>
                  Candidate #4821 — live session
                </div>
                <span
                  className="rounded-full px-2 py-0.5 text-xs"
                  style={{ color: "var(--scan)", border: "1px solid var(--console-line)" }}
                >
                  68-pt tracking
                </span>
              </div>

              <div
                className="relative mt-3 aspect-[5/4] overflow-hidden rounded-2xl"
                style={{ background: "radial-gradient(closest-side, #131a26, #0a0d12)" }}
              >
                {[
                  "top-2 left-2 border-t border-l",
                  "top-2 right-2 border-t border-r",
                  "bottom-2 left-2 border-b border-l",
                  "bottom-2 right-2 border-b border-r",
                ].map((pos, i) => (
                  <span
                    key={i}
                    className={`pointer-events-none absolute size-4 rounded-[2px] ${pos}`}
                    style={{ borderColor: "var(--scan)", opacity: 0.7 }}
                  />
                ))}
                <div className="scanline" />
                <div className="flex h-full items-center justify-center p-5 sm:p-7">
                  <FaceMesh />
                </div>
              </div>

              <div className="mt-3 flex flex-col gap-2.5 text-sm">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-white">
                    <ShieldCheck className="size-3.5" style={{ color: "var(--verify)" }} />
                    Face match verified
                  </span>
                  <span style={{ fontFamily: "var(--font-mono)", color: "#8892A4" }} className="text-xs tabular-nums">
                    00:02:14
                  </span>
                </div>
                <div className="h-px w-full" style={{ background: "var(--console-line)" }} />
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2" style={{ color: "var(--flag)" }}>
                    <ShieldAlert className="size-3.5" />
                    Tab switch detected
                  </span>
                  <span style={{ fontFamily: "var(--font-mono)", color: "#8892A4" }} className="text-xs tabular-nums">
                    00:01:58
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}