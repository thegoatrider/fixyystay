import { Skeleton } from "@/components/ui/skeleton"

export function DashboardSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Loading dashboard"
      className="flex flex-col gap-6 sm:gap-8 w-full"
    >
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div className="space-y-2.5 w-full max-w-md">
          <Skeleton className="h-9 w-56 max-w-full rounded-lg" />
          <Skeleton className="h-4 w-80 max-w-full" />
        </div>
        <div className="flex gap-2">
          <Skeleton className="h-10 w-28 rounded-xl" />
          <Skeleton className="h-10 w-28 rounded-xl" />
        </div>
      </div>

      <div className="flex border-b border-gray-100 w-full pb-2 gap-3 overflow-x-auto">
        {[1, 2, 3, 4].map((i) => (
          <Skeleton key={i} className="h-10 w-28 shrink-0 rounded-xl" />
        ))}
      </div>

      <div className="flex flex-col gap-6 items-start w-full">
        <div className="grid grid-cols-1 md:grid-cols-3 w-full gap-3 lg:bg-white lg:border lg:border-gray-100 lg:p-4 lg:shadow-sm lg:rounded-2xl">
          <Skeleton className="h-20 w-full rounded-xl" />
          <Skeleton className="h-20 w-full rounded-xl" />
          <Skeleton className="h-20 w-full rounded-xl" />
        </div>

        <div className="flex flex-col gap-4 w-full">
          <Skeleton className="h-7 w-44 rounded-lg" />
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="bg-white border border-gray-100 rounded-2xl p-5 flex flex-col md:flex-row justify-between items-start md:items-center gap-4 w-full shadow-sm"
            >
              <div className="flex items-start gap-4 w-full md:w-auto">
                <Skeleton className="w-20 h-20 rounded-xl shrink-0" />
                <div className="space-y-2.5 flex-1">
                  <Skeleton className="h-5 w-48 max-w-full" />
                  <Skeleton className="h-4 w-32" />
                  <Skeleton className="h-4 w-24" />
                </div>
              </div>
              <div className="flex gap-2 w-full md:w-auto">
                <Skeleton className="h-10 flex-1 md:flex-none md:w-24 rounded-xl" />
                <Skeleton className="h-10 flex-1 md:flex-none md:w-24 rounded-xl" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
