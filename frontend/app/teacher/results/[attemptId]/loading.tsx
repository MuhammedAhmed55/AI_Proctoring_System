import { Skeleton } from "@/components/ui/skeleton";

/**
 * The review page's own skeleton, rather than the teacher module's generic one.
 *
 * The shared loading state draws a title and three equal cards, which is the
 * shape of a dashboard and not the shape of this page — the result arriving
 * into a differently-shaped placeholder is a visible jump. This traces the
 * real layout: identity row, the three-part result strip, the tab rail, then
 * the panel.
 */
export default function AttemptLoading() {
  return (
    <>
      <div className="flex flex-col gap-5">
        <Skeleton className="h-4 w-32" />
        <div className="flex flex-col gap-5 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex items-start gap-4">
            <Skeleton className="size-11 rounded-full sm:size-12" />
            <div className="flex flex-col gap-2">
              <Skeleton className="h-7 w-48" />
              <Skeleton className="h-4 w-64 max-w-full" />
            </div>
          </div>
          <div className="flex items-center gap-6">
            <div className="flex flex-col gap-2">
              <Skeleton className="h-7 w-16" />
              <Skeleton className="h-3 w-20" />
            </div>
            <Skeleton className="h-8 w-32" />
            <Skeleton className="h-8 w-28" />
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-6">
        <div className="flex gap-6 border-b border-border pb-3">
          {[64, 72, 78, 70, 82, 66].map((width, index) => (
            <Skeleton key={index} className="h-4" style={{ width }} />
          ))}
        </div>

        <Skeleton className="h-32 rounded-xl" />

        <div className="grid grid-cols-2 gap-x-6 gap-y-5 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className="flex flex-col gap-2">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-4 w-32 max-w-full" />
            </div>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
          {Array.from({ length: 6 }).map((_, index) => (
            <Skeleton key={index} className="h-[5.25rem] rounded-lg" />
          ))}
        </div>
      </div>
    </>
  );
}
