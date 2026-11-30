import { Skeleton } from "@/components/ui/skeleton"

export function InboxChatSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Loading messages"
      className="w-full max-w-4xl mx-auto"
    >
      <div className="bg-white border border-gray-100 rounded-2xl shadow-sm overflow-hidden flex flex-col h-[70vh] min-h-[460px]">
        {/* Chat Header */}
        <div className="p-4 sm:p-5 border-b border-gray-100 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Skeleton className="w-10 h-10 rounded-xl shrink-0" />
            <div className="space-y-2">
              <Skeleton className="h-5 w-40 rounded-lg" />
              <Skeleton className="h-3 w-28" />
            </div>
          </div>
          <Skeleton className="h-8 w-24 rounded-full" />
        </div>

        {/* Message Stream */}
        <div className="flex-1 p-5 space-y-5 overflow-hidden bg-gray-50/40">
          <div className="flex justify-start">
            <div className="space-y-2 max-w-[75%]">
              <Skeleton className="h-14 w-64 max-w-full rounded-2xl rounded-tl-sm" />
              <Skeleton className="h-3 w-16" />
            </div>
          </div>
          <div className="flex justify-end">
            <div className="space-y-2 max-w-[75%] flex flex-col items-end">
              <Skeleton className="h-12 w-56 max-w-full rounded-2xl rounded-tr-sm" />
              <Skeleton className="h-3 w-14" />
            </div>
          </div>
          <div className="flex justify-start">
            <div className="space-y-2 max-w-[75%]">
              <Skeleton className="h-20 w-72 max-w-full rounded-2xl rounded-tl-sm" />
              <Skeleton className="h-3 w-16" />
            </div>
          </div>
          <div className="flex justify-end">
            <div className="space-y-2 max-w-[75%] flex flex-col items-end">
              <Skeleton className="h-10 w-44 max-w-full rounded-2xl rounded-tr-sm" />
              <Skeleton className="h-3 w-14" />
            </div>
          </div>
        </div>

        {/* Composer */}
        <div className="p-4 border-t border-gray-100 bg-white flex items-center gap-3">
          <Skeleton className="w-10 h-10 rounded-xl shrink-0" />
          <Skeleton className="h-11 flex-1 rounded-xl" />
          <Skeleton className="w-20 h-11 rounded-xl shrink-0" />
        </div>
      </div>
    </div>
  )
}
