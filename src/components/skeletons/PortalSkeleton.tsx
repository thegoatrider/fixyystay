import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"

interface PortalSkeletonProps {
  tone?: "light" | "dark"
}

export function PortalSkeleton({ tone = "light" }: PortalSkeletonProps) {
  const isDark = tone === "dark"

  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Loading page"
      className={cn(
        "w-full max-w-5xl mx-auto py-8 px-4 space-y-6",
        isDark && "text-white"
      )}
    >
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div className="space-y-2.5 w-full max-w-md">
          <Skeleton tone={tone} className="h-8 w-56 max-w-full rounded-xl" />
          <Skeleton tone={tone} className="h-4 w-72 max-w-full" />
        </div>
        <div className="flex gap-2">
          <Skeleton tone={tone} className="h-10 w-28 rounded-xl" />
          <Skeleton tone={tone} className="h-10 w-28 rounded-xl" />
        </div>
      </div>

      {/* Stat / Quick Action Tiles */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[1, 2, 3].map((i) => (
          <div
            key={i}
            className={cn(
              "rounded-2xl p-5 border space-y-3",
              isDark
                ? "bg-black/40 border-white/10"
                : "bg-white border-gray-100 shadow-sm"
            )}
          >
            <div className="flex items-center gap-3">
              <Skeleton tone={tone} className="w-11 h-11 rounded-xl shrink-0" />
              <div className="space-y-2 flex-1">
                <Skeleton tone={tone} className="h-3.5 w-20" />
                <Skeleton tone={tone} className="h-6 w-24 rounded-lg" />
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Main Content Card */}
      <div
        className={cn(
          "rounded-2xl p-6 border space-y-4",
          isDark
            ? "bg-black/40 border-white/10"
            : "bg-white border-gray-100 shadow-sm"
        )}
      >
        <Skeleton tone={tone} className="h-6 w-44 rounded-lg" />
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className={cn(
              "flex items-center justify-between gap-4 py-3 border-b last:border-b-0",
              isDark ? "border-white/5" : "border-gray-100"
            )}
          >
            <div className="space-y-2 flex-1">
              <Skeleton tone={tone} className="h-4 w-3/4 max-w-md" />
              <Skeleton tone={tone} className="h-3.5 w-1/2 max-w-xs" />
            </div>
            <Skeleton tone={tone} className="h-9 w-24 rounded-xl shrink-0" />
          </div>
        ))}
      </div>
    </div>
  )
}
