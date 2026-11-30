import { Skeleton } from "@/components/ui/skeleton"

export function ProfileFormSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Loading form and details"
      className="w-full max-w-4xl mx-auto space-y-6"
    >
      <div className="space-y-2.5">
        <Skeleton className="h-5 w-32 rounded-lg" />
        <Skeleton className="h-9 w-60 max-w-full rounded-xl" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>

      {/* Primary Profile / Plan Card */}
      <div className="bg-white border border-gray-100 rounded-2xl p-6 space-y-5 shadow-sm">
        <div className="flex items-center gap-4">
          <Skeleton className="w-14 h-14 rounded-2xl shrink-0" />
          <div className="space-y-2 flex-1">
            <Skeleton className="h-6 w-48 max-w-full rounded-lg" />
            <Skeleton className="h-4 w-36" />
          </div>
          <Skeleton className="h-8 w-24 rounded-full hidden sm:block" />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="space-y-2">
              <Skeleton className="h-3.5 w-24" />
              <Skeleton className="h-11 w-full rounded-xl" />
            </div>
          ))}
        </div>

        <div className="flex justify-end pt-2">
          <Skeleton className="h-11 w-36 rounded-xl" />
        </div>
      </div>

      {/* Secondary Section Card */}
      <div className="bg-white border border-gray-100 rounded-2xl p-6 space-y-4 shadow-sm">
        <Skeleton className="h-6 w-52 rounded-lg" />
        {[1, 2, 3].map((i) => (
          <div
            key={i}
            className="flex items-center justify-between gap-4 py-3 border-b border-gray-100 last:border-b-0"
          >
            <div className="space-y-2 flex-1">
              <Skeleton className="h-4 w-44 max-w-full" />
              <Skeleton className="h-3.5 w-28" />
            </div>
            <Skeleton className="h-8 w-24 rounded-lg shrink-0" />
          </div>
        ))}
      </div>
    </div>
  )
}
