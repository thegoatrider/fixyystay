import { EditorialSkeleton } from '@/components/skeletons/EditorialSkeleton'

export default function Loading() {
  return (
    <div className="min-h-screen bg-gray-50 pt-6">
      <EditorialSkeleton />
    </div>
  )
}
