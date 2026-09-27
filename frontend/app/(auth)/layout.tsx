/**
 * The auth route group's shell.
 *
 * Deliberately thin. The two-column composition lives in AuthSplit, which each
 * page renders itself — sign in puts the showcase on the right, sign up puts it
 * on the left, and a layout has no way to know which of its children is
 * rendering.
 */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-full flex-1 flex-col">
      {/* Turns off the ambient body wash for these routes - see the
          body::before rule in globals.css. The showcase panel carries its own
          light source, and two washes across one split screen read as a smear
          rather than as depth. */}
      <div data-ambient="off" hidden />
      {children}
    </div>
  );
}
