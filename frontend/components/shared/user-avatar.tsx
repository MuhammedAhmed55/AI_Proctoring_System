import { cn } from "@/lib/utils";

/**
 * Fixed palette + stable hash, per the canonical table reference: every user
 * keeps the same colour everywhere in the app rather than one repeated colour
 * or a random one per render.
 */
const PALETTE = [
  "bg-sky-500",
  "bg-rose-500",
  "bg-fuchsia-600",
  "bg-emerald-600",
  "bg-amber-500",
  "bg-violet-600",
  "bg-teal-600",
  "bg-orange-500",
  "bg-cyan-600",
  "bg-pink-600",
];

function hashToIndex(seed: string) {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash << 5) - hash + seed.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash) % PALETTE.length;
}

export function initialsOf(name: string | null, fallback: string) {
  const source = name?.trim() || fallback;
  const parts = source.split(/[\s@._-]+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

export function UserAvatar({
  name,
  email,
  seed,
  className,
}: {
  name: string | null;
  email: string;
  seed?: string;
  className?: string;
}) {
  const color = PALETTE[hashToIndex(seed ?? email)];

  return (
    <span
      aria-hidden
      className={cn(
        "flex size-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white",
        color,
        className,
      )}
    >
      {initialsOf(name, email)}
    </span>
  );
}

/** Identity cell: avatar + bold name over muted subtitle. */
export function IdentityCell({
  name,
  email,
  seed,
}: {
  name: string | null;
  email: string;
  seed?: string;
}) {
  return (
    <div className="flex items-center gap-3">
      <UserAvatar name={name} email={email} seed={seed} />
      <div className="flex min-w-0 flex-col">
        <span className="truncate font-medium">{name || "—"}</span>
        <span className="truncate text-xs text-muted-foreground">{email}</span>
      </div>
    </div>
  );
}
