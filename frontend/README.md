# ProctorAI — web application

The Next.js front end for ProctorAI: the marketing site, the sign-in and
onboarding flow, and the three consoles (admin, teacher, student) that the
product is actually used through.

This directory is one half of the system. The computer-vision service that
watches a live exam lives in `../backend`, and the database — schema, row level
security, and every privileged function — is defined by the migrations in
`../supabase/migrations`.

## Running it

```bash
npm install
npm run dev
```

The app expects a Supabase project and reads its configuration from
`.env.local`:

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public anon key, used by the browser and for the world-readable appearance settings |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-side only. Used solely to create the auth record for a new user; never sent to the browser |
| `NEXT_PUBLIC_API_URL` | Origin of the proctoring service in `../backend` |
| `NEXT_PUBLIC_SITE_URL` | The deployed origin, no trailing slash. Canonical URLs, the sitemap and the social card resolve against it; it falls back to `http://localhost:3000` |

Apply the migrations in `../supabase/migrations` in numerical order before
first run. They are the source of truth for the schema and for the policies the
application relies on — the front end re-checks roles, but the database is what
actually enforces them.

## How it is laid out

```
app/              routes; one folder per console, plus the public pages
  api/            route handlers — thin, they delegate to lib/controllers
components/
  ui/             shadcn primitives (Base UI under the hood, not Radix)
  shared/         cross-console building blocks: tables, page headers, tabs
  admin|teacher|student|onboarding|sections|marketing/
lib/
  controllers/    request parsing, validation, HTTP responses
  services/       business rules and error mapping
  repositories/   the only place that talks to Supabase
  types/          shapes mirroring the migrations
  validators/     zod schemas shared by routes and forms
```

Data access runs in one direction: route handler → controller → service →
repository → Supabase. A component never queries the database directly, and a
repository never formats an error message.

## Conventions worth knowing before changing anything

- **The database is the authority.** Role checks in the app are defence in
  depth; every privileged action is a `SECURITY DEFINER` function that
  re-checks the caller's role and writes an audit entry.
- **Appearance is global, density is local.** Theme, accent, gradient, font,
  heading font and motion live in `public.app_settings` and are rendered onto
  `<html>` by the root layout, so a signed-out visitor sees them too. Interface
  density is per-device and stays in `localStorage`.
- **Components read design tokens, never colours.** `bg-primary`, not an oklch
  literal. That is what lets a theme preset change the whole product.
- **Detections are observations, not verdicts.** Nothing in the pipeline passes
  or fails a student; the teacher records the decision.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server on port 3000 |
| `npm run build` | Production build |
| `npm run start` | Serve a production build |
| `npm run lint` | ESLint |
