import { Star } from "lucide-react";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Card } from "@/components/ui/card";

const TESTIMONIALS = [
  {
    quote:
      "We cut manual review time by 80% in the first semester. The flag reports are detailed enough that our academic integrity board trusts them without re-watching footage.",
    name: "Amara Okafor",
    role: "Director of Assessments, Northbridge University",
    initials: "AO",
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

export function TestimonialsSection() {
  return (
    <section id="testimonials" className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-2xl text-center">
        <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
          Loved by academic and certification teams
        </h2>
        <p className="mt-4 text-muted-foreground text-pretty">
          Institutions switch to ProctorAI to cut review time and catch what manual proctoring
          misses.
        </p>
      </div>

      <div className="mt-14 grid gap-6 sm:grid-cols-2">
        {TESTIMONIALS.map((testimonial) => (
          <Card key={testimonial.name} className="gap-4 p-6">
            <div className="flex gap-0.5 text-amber-500">
              {Array.from({ length: 5 }).map((_, i) => (
                <Star key={i} className="size-4 fill-current" />
              ))}
            </div>
            <p className="text-sm text-pretty">&ldquo;{testimonial.quote}&rdquo;</p>
            <div className="flex items-center gap-3 pt-2">
              <Avatar>
                <AvatarFallback>{testimonial.initials}</AvatarFallback>
              </Avatar>
              <div>
                <p className="text-sm font-medium">{testimonial.name}</p>
                <p className="text-xs text-muted-foreground">{testimonial.role}</p>
              </div>
            </div>
          </Card>
        ))}
      </div>
    </section>
  );
}
