'use client'

import { useTransition } from 'react'
import { Button } from '@/components/ui/button'
import { approveInfluencer, rejectInfluencer } from './actions'

export default function InfluencerApprovalActions({ influencerId }: { influencerId: string }) {
  const [isPending, startTransition] = useTransition()

  const handleApprove = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const formData = new FormData(e.currentTarget)
    startTransition(async () => {
      const result = await approveInfluencer(formData)
      if (result?.error) {
        alert(result.error)
      }
    })
  }

  const handleReject = () => {
    if (!confirm('Are you sure you want to reject this influencer?')) return
    startTransition(async () => {
      const result = await rejectInfluencer(influencerId)
      if (result?.error) {
        alert(result.error)
      }
    })
  }

  return (
    <div className="mt-auto flex flex-col gap-2.5">
      <form onSubmit={handleApprove} className="flex flex-col gap-2.5">
        <input type="hidden" name="influencerId" value={influencerId} />
        <div className="grid grid-cols-3 gap-2">
          <div className="flex flex-col gap-1 col-span-1">
            <label className="text-[10px] uppercase text-gray-500 font-bold">Comm. %</label>
            <input 
              type="number" 
              name="commissionRate" 
              required 
              min="0" 
              max="100" 
              step="0.5" 
              defaultValue="5" 
              className="border rounded-lg px-2 py-2 focus:ring-blue-500 outline-none text-sm w-full font-bold h-9" 
            />
          </div>
          <div className="flex flex-col gap-1 col-span-2">
            <label className="text-[10px] uppercase text-gray-500 font-bold tracking-tighter truncate">Link to User UUID</label>
            <input 
              type="text" 
              name="userId" 
              placeholder="paste uuid from auth.users"
              className="border rounded-lg px-2 py-2 focus:ring-blue-500 outline-none text-[11px] font-mono w-full h-9" 
            />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Button 
            type="submit" 
            size="sm" 
            disabled={isPending}
            className="w-full bg-green-600 hover:bg-green-700 text-white h-9 font-bold"
          >
            {isPending ? '...' : 'Approve'}
          </Button>
          <Button 
            type="button" 
            variant="destructive" 
            size="sm" 
            disabled={isPending}
            onClick={handleReject}
            className="w-full h-9 font-bold"
          >
            Reject
          </Button>
        </div>
      </form>
    </div>
  )
}
