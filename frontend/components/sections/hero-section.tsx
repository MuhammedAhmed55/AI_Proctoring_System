import { ArrowRight, ShieldAlert, ShieldCheck, Sparkles } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

// Landmark points are laid out on a 240x280 face map. Each entry is
// [x, y]. This isn't a real detector's output — it's a plausible
// mesh drawn by hand to read as "68-point tracking" at a glance.
const LANDMARKS = [
  [85, 95], [100, 88], [115, 90], [125, 90], [140, 88], [155, 95],
  [85, 110], [95, 110], [105, 110], [135, 110], [145, 110], [155, 110],
  [70, 92], [170, 92], [78, 78], [162, 78],
  [120, 100], [120, 125], [120, 150], [110, 155], [130, 155],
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
  [[78, 78], [85, 95]], [[162, 78], [155, 95]],
  [[70, 92], [85, 95]], [[170, 92], [155, 95]],
  [[120, 100], [120, 125]], [[120, 125], [120, 150]],
  [[120, 150], [110, 155]], [[120, 150], [130, 155]],
  [[105, 110], [120, 100]], [[135, 110], [120, 100]],
  [[105, 110], [120, 125]], [[135, 110], [120, 125]],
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
  [[75, 130], [120, 125]], [[165, 130], [120, 125]],
];

const CALLOUTS = [
  { point: [95, 110], label: "EYE-L · 095,110", labelPos: [4, 74] },
  { point: [120, 150], label: "NOSE · 120,150", labelPos: [190, 148] },
  { point: [120, 235], label: "JAW-C · 120,235", labelPos: [160, 254] },
];

function FaceMesh() {
  return (
    <svg
      viewBox="0 0 240 280"
      className="h-full w-full overflow-visible"
      role="img"
      aria-label="Diagram of facial landmark points tracked during an exam session"
    >
      <defs>
        <radialGradient id="faceVolume" cx="42%" cy="34%" r="70%">
          <stop offset="0%" stopColor="var(--scan)" stopOpacity="0.16" />
          <stop offset="60%" stopColor="var(--scan)" stopOpacity="0.04" />
          <stop offset="100%" stopColor="var(--scan)" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Slowly rotating HUD ring for depth */}
      <g style={{ transformOrigin: "120px 140px", animation: "spin 18s linear infinite" }}>
        <circle
          cx="120"
          cy="140"
          r="128"
          fill="none"
          stroke="var(--scan)"
          strokeOpacity="0.16"
          strokeWidth="1"
          strokeDasharray="1 9"
        />
      </g>
      <g style={{ transformOrigin: "120px 140px", animation: "spin 26s linear infinite reverse" }}>
        <circle
          cx="120"
          cy="140"
          r="118"
          fill="none"
          stroke="var(--scan)"
          strokeOpacity="0.1"
          strokeWidth="1"
          strokeDasharray="10 6"
        />
      </g>

      {/* Face volume shading */}
      <path
        d="M120,20 C170,20 200,60 200,120 C200,180 170,240 120,260 C70,240 40,180 40,120 C40,60 70,20 120,20 Z"
        fill="url(#faceVolume)"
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
          strokeOpacity="0.32"
          strokeWidth="0.75"
        />
      ))}

      {LANDMARKS.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="2" fill="var(--scan)" fillOpacity="0.85" />
      ))}

      {CALLOUTS.map(({ point: [px, py], label, labelPos: [lx, ly] }, i) => (
        <g key={i}>
          <circle cx={px} cy={py} r="4" fill="none" stroke="var(--scan)" strokeWidth="1">
            <animate attributeName="r" values="4;8;4" dur="2.4s" repeatCount="indefinite" begin={`${i * 0.4}s`} />
            <animate attributeName="opacity" values="1;0;1" dur="2.4s" repeatCount="indefinite" begin={`${i * 0.4}s`} />
          </circle>
          <circle cx={px} cy={py} r="2.5" fill="var(--scan)" />
          <line x1={px} y1={py} x2={lx} y2={ly} stroke="var(--scan)" strokeOpacity="0.5" strokeWidth="0.75" />
          <text
            x={lx + (lx > 120 ? 4 : -4)}
            y={ly}
            fontFamily="var(--font-mono)"
            fontSize="7.5"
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
      style={
        {
          "--scan": "#3E7CFF",
          "--verify": "#35C48C",
          "--flag": "#E8A33D",
          "--console": "#0B0F17",
          "--console-line": "#1D2432",
          "--font-display": "'Space Grotesk', ui-sans-serif, system-ui, sans-serif",
          "--font-mono": "'IBM Plex Mono', ui-monospace, SFMono-Regular, monospace",
          // CSS custom properties are not in React's CSSProperties, so the cast
          // is what lets them be set inline. No runtime effect.
        } as React.CSSProperties
      }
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
        @keyframes spin {
          from { transform: rotate(0deg); }
          to   { transform: rotate(360deg); }
        }
        @keyframes floaty {
          0%, 100% { transform: translateY(0); }
          50%      { transform: translateY(-6px); }
        }
        .float-card { animation: floaty 5s ease-in-out infinite; }
        .float-card-delayed { animation: floaty 5s ease-in-out infinite; animation-delay: 1.4s; }
        @media (prefers-reduced-motion: reduce) {
          .scanline { animation: none; opacity: 0.6; top: 45%; }
          .float-card, .float-card-delayed { animation: none; }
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

      <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-16 sm:px-6 lg:grid-cols-2 lg:gap-12 lg:py-24 lg:px-8">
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
            <span className="rounded-lg bg-gradient-to-b from-primary/40 to-primary/10 p-px">
              <Button size="lg" className="gap-2 px-6">
                Book a demo <ArrowRight className="size-4" />
              </Button>
            </span>
            <Button size="lg" variant="outline" className="px-6">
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

        <div className="relative w-full max-w-md justify-self-center px-4 py-6 lg:justify-self-end lg:px-0">
          <div
            aria-hidden
            className="pointer-events-none absolute -inset-8 -z-10 rounded-[2.5rem] opacity-70 blur-3xl dark:opacity-90"
            style={{
              background:
                "radial-gradient(closest-side, color-mix(in oklch, var(--scan) 28%, transparent), transparent)",
            }}
          />

          {/* Floating stat card — overlaps the top-right corner for depth */}
          <div className="float-card absolute -top-2 right-2 z-20 hidden items-center gap-2.5 rounded-xl border border-border bg-background/95 px-3.5 py-2.5 shadow-xl backdrop-blur sm:flex">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10">
              <ShieldCheck className="size-4 text-emerald-500" />
            </span>
            <div className="leading-tight">
              <p className="text-sm font-semibold tabular-nums text-foreground">98.7%</p>
              <p className="text-[11px] text-muted-foreground">Match confidence</p>
            </div>
          </div>

          {/* Floating stat card — overlaps the bottom-left corner */}
          <div className="float-card-delayed absolute -bottom-2 left-0 z-20 hidden items-center gap-2.5 rounded-xl border border-border bg-background/95 px-3.5 py-2.5 shadow-xl backdrop-blur sm:flex">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10">
              <Sparkles className="size-4 text-primary" />
            </span>
            <div className="leading-tight">
              <p className="text-sm font-semibold tabular-nums text-foreground">68 pts</p>
              <p className="text-[11px] text-muted-foreground">Tracked live</p>
            </div>
          </div>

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
                <span
                  className="pointer-events-none absolute left-3 top-3 font-mono text-[9px] tracking-wider"
                  style={{ color: "var(--scan)", opacity: 0.7 }}
                >
                  SCAN ACTIVE
                </span>
                <span
                  className="pointer-events-none absolute bottom-3 right-3 font-mono text-[9px] tracking-wider"
                  style={{ color: "var(--scan)", opacity: 0.7 }}
                >
                  240×280 · 60FPS
                </span>
                <div className="scanline" />
                <div className="flex h-full items-center justify-center p-6 sm:p-8">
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