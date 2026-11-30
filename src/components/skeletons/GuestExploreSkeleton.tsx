import { Skeleton } from "@/components/ui/skeleton"

export function GuestExploreSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Loading stays"
      className="w-full max-w-7xl mx-auto space-y-8"
    >
      {/* Heading & subtitle */}
      <div className="space-y-3">
        <Skeleton className="h-9 w-64 max-w-full rounded-xl" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>

      {/* Price / Category filter pills */}
      <div className="bg-white border border-gray-100 rounded-2xl p-4 sm:p-5 space-y-4 shadow-sm">
        <div className="flex items-center gap-2 overflow-hidden">
          {[1, 2, 3, 4, 5, 6, 7].map((i) => (
            <Skeleton key={i} className="h-9 w-20 shrink-0 rounded-full" />
          ))}
        </div>
        <div className="flex items-center gap-2 overflow-hidden">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <Skeleton key={i} className="h-8 w-24 shrink-0 rounded-full" />
          ))}
        </div>
      </div>

      {/* Property Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <div
            key={i}
            className="flex flex-col bg-white border border-gray-100 rounded-2xl overflow-hidden shadow-sm"
          >
            <Skeleton className="h-56 w-full rounded-none" />
            <div className="p-6 flex-1 flex flex-col space-y-3">
              <Skeleton className="h-6 w-3/4 rounded-lg" />
              <Skeleton className="h-3.5 w-1/3" />
              <div className="space-y-2 pt-1">
                <Skeleton className="h-3.5 w-full" />
                <Skeleton className="h-3.5 w-5/6" />
              </div>
              <div className="mt-auto flex justify-between items-center pt-4 border-t border-gray-100">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-8 w-24 rounded-lg" />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
