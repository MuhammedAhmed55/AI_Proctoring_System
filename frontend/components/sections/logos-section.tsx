import { Marquee } from "@/components/marquee";

const INSTITUTIONS = [
  "Northbridge University",
  "Cedar Valley College",
  "Quantic Institute",
  "BrightPath Academy",
  "Meridian State",
  "Fairmont School of Business",
  "Solace Learning Co.",
  "Harborview College",
];

function Logo({ name }: { name: string }) {
  const initials = name
    .split(" ")
    .filter((w) => w.length > 2 || w === w.toUpperCase())
    .slice(0, 2)
    .map((w) => w[0])
    .join("");

  return (
    <span className="group flex shrink-0 items-center gap-2.5 px-6">
      <span className="flex size-6 shrink-0 items-center justify-center rounded-md border border-muted-foreground/25 text-[11px] font-semibold text-muted-foreground/50 transition-colors duration-300 group-hover:border-primary/40 group-hover:text-primary">
        {initials}
      </span>
      <span
        className="whitespace-nowrap text-lg text-muted-foreground/50 transition-colors duration-300 group-hover:text-foreground"
        style={{
          fontFamily: "'Space Grotesk', ui-sans-serif, system-ui, sans-serif",
          fontWeight: 500,
        }}
      >
        {name}
      </span>
      <span
        aria-hidden
        className="ml-3.5 size-1 shrink-0 rounded-full bg-muted-foreground/20"
      />
    </span>
  );
}

export function LogosSection() {
  return (
    <section className="relative border-y border-border/60 py-16">
      {/* Faint ambient glow, consistent with other sections but toned down */}
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
        <div className="absolute left-1/2 top-1/2 h-[300px] w-[700px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary/[0.03] blur-3xl" />
      </div>

      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <p className="mb-10 text-center text-xs font-medium uppercase tracking-widest text-muted-foreground/70">
          Trusted by universities and certification bodies worldwide
        </p>

        <div
          className="relative"
          style={{
            maskImage:
              "linear-gradient(to right, transparent, black 10%, black 90%, transparent)",
            WebkitMaskImage:
              "linear-gradient(to right, transparent, black 10%, black 90%, transparent)",
          }}
        >
          <Marquee durationSeconds={35}>
            {INSTITUTIONS.map((name) => (
              <Logo key={name} name={name} />
            ))}
          </Marquee>
        </div>
      </div>
    </section>
  );
}