import { GuestExploreSkeleton } from '@/components/skeletons/GuestExploreSkeleton'

export default function Loading() {
  return (
    <div className="min-h-screen bg-gray-50 px-4 py-10">
      <GuestExploreSkeleton />
    </div>
  )
}
