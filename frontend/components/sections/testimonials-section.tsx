import { Quote, Star } from "lucide-react";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";

const TESTIMONIALS = [
  {
    quote:
      "We cut manual review time by 80% in the first semester. The flag reports are detailed enough that our academic integrity board trusts them without re-watching footage.",
    name: "Amara Okafor",
    role: "Director of Assessments, Northbridge University",
    initials: "AO",
    featured: true,
  },
  {
    quote:
      "Setup took an afternoon. Candidates barely notice it's running, but our fraud rate dropped noticeably the very first month.",
    name: "Daniel Reyes",
    role: "Head of Certification, Quantic Institute",
    initials: "DR",
  },
  {
    quote:
      "The multi-face and audio detection caught things our old proctoring vendor completely missed. It just works quietly in the background.",
    name: "Priya Nandakumar",
    role: "Operations Lead, Fairmont School of Business",
    initials: "PN",
  },
  {
    quote:
      "Support has been excellent, and the reporting dashboard makes it easy to explain decisions to students who dispute a flag.",
    name: "Lucas Bergström",
    role: "Registrar, Cedar Valley College",
    initials: "LB",
  },
];

function Stars() {
  return (
    <div className="flex gap-0.5 text-amber-500">
      {Array.from({ length: 5 }).map((_, i) => (
        <Star key={i} className="size-3.5 fill-current" />
      ))}
    </div>
  );
}

export function TestimonialsSection() {
  const [featured, ...rest] = TESTIMONIALS;

  return (
    <section id="testimonials" className="relative overflow-hidden py-24 sm:py-32">
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
        <div className="absolute left-1/2 top-0 h-[500px] w-[900px] -translate-x-1/2 rounded-full bg-primary/5 blur-3xl" />
      </div>

      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <span className="inline-flex items-center rounded-full border border-primary/20 bg-primary/5 px-3 py-1 text-xs font-medium tracking-wide text-primary">
            TESTIMONIALS
          </span>
          <h2 className="mt-5 text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
            Loved by academic and certification teams
          </h2>
          <p className="mt-4 text-balance text-muted-foreground">
            Institutions switch to ProctorAI to cut review time and catch what
            manual proctoring misses.
          </p>
        </div>

        <div className="mt-16 space-y-6">
          {/* Featured testimonial */}
          <div className="relative overflow-hidden rounded-2xl border border-border/60 bg-muted/30 p-10 sm:p-12">
            <Quote
              aria-hidden
              className="absolute -top-2 right-8 size-28 text-primary/[0.06]"
              strokeWidth={1}
              fill="currentColor"
            />
            <div className="relative">
              <Stars />
              <p className="mt-5 max-w-3xl text-xl font-medium leading-relaxed tracking-tight text-foreground text-pretty sm:text-2xl">
                &ldquo;{featured.quote}&rdquo;
              </p>
              <div className="mt-7 flex items-center gap-3">
                <Avatar className="size-11 border border-border/60">
                  <AvatarFallback className="bg-primary/10 text-primary">
                    {featured.initials}
                  </AvatarFallback>
                </Avatar>
                <div>
                  <p className="text-sm font-medium text-foreground">
                    {featured.name}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {featured.role}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Supporting testimonials */}
          <div className="grid gap-6 sm:grid-cols-3">
            {rest.map((testimonial) => (
              <div
                key={testimonial.name}
                className="flex flex-col gap-4 rounded-2xl border border-border/60 p-6 transition-colors duration-300 hover:bg-muted/30"
              >
                <Stars />
                <p className="flex-1 text-sm leading-relaxed text-muted-foreground text-pretty">
                  &ldquo;{testimonial.quote}&rdquo;
                </p>
                <div className="flex items-center gap-3 border-t border-border/60 pt-4">
                  <Avatar className="size-9 border border-border/60">
                    <AvatarFallback className="bg-primary/10 text-xs text-primary">
                      {testimonial.initials}
                    </AvatarFallback>
                  </Avatar>
                  <div>
                    <p className="text-sm font-medium text-foreground">
                      {testimonial.name}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {testimonial.role}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}