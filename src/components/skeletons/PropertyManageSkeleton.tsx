import { Skeleton } from "@/components/ui/skeleton"

export function PropertyManageSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Loading property management"
      className="w-full max-w-6xl mx-auto space-y-6"
    >
      <Skeleton className="h-5 w-36 rounded-lg" />

      {/* Property Header Banner */}
      <div className="bg-white border border-gray-100 rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 shadow-sm">
        <div className="flex items-center gap-4">
          <Skeleton className="w-16 h-16 rounded-xl shrink-0" />
          <div className="space-y-2">
            <Skeleton className="h-7 w-56 max-w-full rounded-lg" />
            <Skeleton className="h-4 w-36" />
          </div>
        </div>
        <div className="flex gap-2 w-full sm:w-auto">
          <Skeleton className="h-10 flex-1 sm:flex-none sm:w-28 rounded-xl" />
          <Skeleton className="h-10 flex-1 sm:flex-none sm:w-28 rounded-xl" />
        </div>
      </div>

      {/* Calendar / Inventory Grid */}
      <div className="bg-white border border-gray-100 rounded-2xl p-5 sm:p-6 space-y-4 shadow-sm">
        <div className="flex justify-between items-center">
          <Skeleton className="h-6 w-48 rounded-lg" />
          <div className="flex gap-2">
            <Skeleton className="h-9 w-9 rounded-lg" />
            <Skeleton className="h-9 w-9 rounded-lg" />
          </div>
        </div>
        <div className="grid grid-cols-7 gap-2">
          {Array.from({ length: 28 }).map((_, idx) => (
            <Skeleton key={idx} className="h-12 w-full rounded-xl" />
          ))}
        </div>
      </div>

      {/* Categories & Form Card */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {[1, 2].map((i) => (
          <div
            key={i}
            className="bg-white border border-gray-100 rounded-2xl p-6 space-y-4 shadow-sm"
          >
            <Skeleton className="h-6 w-44 rounded-lg" />
            <Skeleton className="h-11 w-full rounded-xl" />
            <Skeleton className="h-11 w-full rounded-xl" />
            <Skeleton className="h-11 w-36 rounded-xl" />
          </div>
        ))}
      </div>
    </div>
  )
}
