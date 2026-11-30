import { PortalSkeleton } from '@/components/skeletons/PortalSkeleton'

export default function Loading() {
  return (
    <div className="min-h-screen bg-gray-50 w-full pt-8">
      <PortalSkeleton />
    </div>
  )
}
