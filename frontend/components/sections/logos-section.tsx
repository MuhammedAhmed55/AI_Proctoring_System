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

export function LogosSection() {
  return (
    <section className="border-y border-border/50 bg-muted/30 py-10">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <p className="mb-6 text-center text-sm text-muted-foreground">
          Trusted by universities and certification bodies around the world
        </p>
        <Marquee durationSeconds={35}>
          {INSTITUTIONS.map((name) => (
            <span
              key={name}
              className="text-lg font-semibold whitespace-nowrap text-muted-foreground/60 grayscale"
            >
              {name}
            </span>
          ))}
        </Marquee>
      </div>
    </section>
  );
}
