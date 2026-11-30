import { Skeleton } from "@/components/ui/skeleton"

export function EditorialSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Loading article"
      className="w-full max-w-4xl mx-auto py-8 px-4 space-y-8"
    >
      <div className="space-y-3">
        <Skeleton className="h-4 w-28 rounded-lg" />
        <Skeleton className="h-10 w-80 max-w-full rounded-xl" />
        <Skeleton className="h-5 w-96 max-w-full" />
      </div>

      <div className="space-y-6">
        {[1, 2, 3].map((i) => (
          <div
            key={i}
            className="bg-white border border-gray-100 rounded-3xl overflow-hidden flex flex-col md:flex-row shadow-sm"
          >
            <Skeleton className="h-44 md:h-auto md:w-1/3 rounded-none" />
            <div className="md:w-2/3 p-6 sm:p-8 space-y-3">
              <div className="flex gap-2">
                <Skeleton className="h-5 w-20 rounded-full" />
                <Skeleton className="h-5 w-16 rounded-full" />
              </div>
              <Skeleton className="h-7 w-5/6 rounded-lg" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-4/5" />
              <Skeleton className="h-5 w-28 pt-2 rounded-lg" />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
