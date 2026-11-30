import { Skeleton } from "@/components/ui/skeleton"

export function PropertyDetailSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Loading property details"
      className="w-full max-w-6xl mx-auto space-y-6"
    >
      {/* Back breadcrumb */}
      <Skeleton className="h-5 w-32 rounded-lg" />

      {/* Title & Location bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-2.5 w-full max-w-lg">
          <Skeleton className="h-9 w-72 max-w-full rounded-xl" />
          <Skeleton className="h-4 w-48" />
        </div>
        <div className="flex gap-2">
          <Skeleton className="h-10 w-24 rounded-xl" />
          <Skeleton className="h-10 w-24 rounded-xl" />
        </div>
      </div>

      {/* Hero Photo Gallery */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <Skeleton className="md:col-span-2 h-64 sm:h-96 w-full rounded-2xl" />
        <div className="hidden md:grid grid-rows-2 gap-3">
          <Skeleton className="h-full w-full rounded-2xl" />
          <Skeleton className="h-full w-full rounded-2xl" />
        </div>
      </div>

      {/* Main Content + Booking Sidebar */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 pt-2">
        <div className="lg:col-span-2 space-y-6">
          {/* Amenities chips */}
          <div className="flex flex-wrap gap-2">
            {[1, 2, 3, 4, 5].map((i) => (
              <Skeleton key={i} className="h-8 w-24 rounded-full" />
            ))}
          </div>

          {/* Description */}
          <div className="bg-white border border-gray-100 rounded-2xl p-6 space-y-3 shadow-sm">
            <Skeleton className="h-6 w-40 rounded-lg" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-11/12" />
            <Skeleton className="h-4 w-3/4" />
          </div>

          {/* Room Categories */}
          <div className="space-y-4">
            <Skeleton className="h-6 w-44 rounded-lg" />
            {[1, 2].map((i) => (
              <div
                key={i}
                className="bg-white border border-gray-100 rounded-2xl p-5 flex flex-col sm:flex-row justify-between gap-4 shadow-sm"
              >
                <div className="flex gap-4">
                  <Skeleton className="w-24 h-20 rounded-xl shrink-0" />
                  <div className="space-y-2">
                    <Skeleton className="h-5 w-40" />
                    <Skeleton className="h-4 w-28" />
                    <Skeleton className="h-4 w-20" />
                  </div>
                </div>
                <Skeleton className="h-10 w-28 rounded-xl self-end sm:self-center" />
              </div>
            ))}
          </div>
        </div>

        {/* Sticky Booking Card */}
        <div className="bg-white border border-gray-100 rounded-2xl p-6 space-y-5 shadow-sm h-fit">
          <div className="flex justify-between items-baseline">
            <Skeleton className="h-7 w-28 rounded-lg" />
            <Skeleton className="h-4 w-16" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Skeleton className="h-12 w-full rounded-xl" />
            <Skeleton className="h-12 w-full rounded-xl" />
          </div>
          <Skeleton className="h-12 w-full rounded-xl" />
          <div className="space-y-2 pt-2 border-t border-gray-100">
            <div className="flex justify-between">
              <Skeleton className="h-4 w-28" />
              <Skeleton className="h-4 w-16" />
            </div>
            <div className="flex justify-between">
              <Skeleton className="h-5 w-24" />
              <Skeleton className="h-5 w-20" />
            </div>
          </div>
          <Skeleton className="h-12 w-full rounded-xl" />
        </div>
      </div>
    </div>
  )
}
