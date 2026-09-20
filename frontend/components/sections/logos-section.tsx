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
        style={{ fontFamily: "'Space Grotesk', ui-sans-serif, system-ui, sans-serif", fontWeight: 500 }}
      >
        {name}
      </span>
    </span>
  );
}

export function LogosSection() {
  return (
    <section className="py-14">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <p className="mb-8 text-center text-sm text-muted-foreground">
          Trusted by universities and certification bodies around the world
        </p>

        <div
          style={{
            maskImage: "linear-gradient(to right, transparent, black 10%, black 90%, transparent)",
            WebkitMaskImage: "linear-gradient(to right, transparent, black 10%, black 90%, transparent)",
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