import { DashboardSkeleton } from '@/components/skeletons/DashboardSkeleton'

export default function Loading() {
  return (
    <div className="min-h-screen bg-gray-50 w-full max-w-7xl mx-auto p-4 sm:p-6 md:p-8">
      <DashboardSkeleton />
    </div>
  )
}
