import { ProfileFormSkeleton } from '@/components/skeletons/ProfileFormSkeleton'

export default function Loading() {
  return (
    <div className="min-h-screen bg-gray-50 px-4 py-10">
      <ProfileFormSkeleton />
    </div>
  )
}
