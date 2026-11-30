'use client'

import React, { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { CheckCircle, Copy, Briefcase, AlertCircle } from 'lucide-react'
import { onboardAgent } from './actions'

export function CreateAgentForm() {
  const [isLoading, setIsLoading] = useState(false)
  const [successData, setSuccessData] = useState<{ email: string, pass: string } | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setIsLoading(true)
    setError(null)
    setSuccessData(null)

    const formData = new FormData(e.currentTarget)
    const result = await onboardAgent(formData)

    if (result.success) {
      setSuccessData({
        email: formData.get('email') as string,
        pass: result.tempPassword || 'Agent@2026'
      })
      e.currentTarget.reset()
    } else {
      setError(result.error || 'Failed to create agent account.')
    }
    setIsLoading(false)
  }

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text)
    alert('Copied to clipboard!')
  }

  if (successData) {
    return (
      <div className="p-4 sm:p-6 bg-green-50 border-2 border-green-200 rounded-2xl animate-in zoom-in-95">
        <div className="flex items-center gap-3 mb-4 text-green-700">
          <CheckCircle className="w-6 h-6 font-black shrink-0" />
          <h3 className="text-base sm:text-lg font-black uppercase tracking-tight">Travel Agent Onboarded Successfully!</h3>
        </div>
        <div className="space-y-4">
          <div className="p-3.5 sm:p-4 bg-white rounded-xl border border-green-100">
            <p className="text-xs font-black text-gray-400 uppercase mb-2">Login Credentials</p>
            <div className="flex justify-between items-center gap-2 bg-gray-50 p-2.5 sm:p-3 rounded-lg border">
              <span className="font-mono text-xs sm:text-sm break-all">{successData.email}</span>
              <Button type="button" variant="ghost" size="sm" className="shrink-0" onClick={() => copyToClipboard(successData.email)}><Copy className="w-4 h-4" /></Button>
            </div>
            <div className="mt-2 flex justify-between items-center gap-2 bg-gray-50 p-2.5 sm:p-3 rounded-lg border">
              <span className="font-mono text-xs sm:text-sm font-bold text-blue-600 break-all">{successData.pass}</span>
              <Button type="button" variant="ghost" size="sm" className="shrink-0" onClick={() => copyToClipboard(successData.pass)}><Copy className="w-4 h-4" /></Button>
            </div>
          </div>
          <Button type="button" onClick={() => setSuccessData(null)} className="w-full bg-green-600 hover:bg-green-700">
            Add Another Travel Agent
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="bg-white border rounded-2xl p-4 sm:p-6 shadow-sm">
      <div className="flex items-center gap-3 mb-5 sm:mb-6">
        <div className="p-2 bg-blue-50 text-blue-600 rounded-xl shrink-0">
          <Briefcase className="w-5 h-5 sm:w-6 sm:h-6" />
        </div>
        <div className="min-w-0">
          <h2 className="text-lg sm:text-xl font-bold text-gray-900 leading-tight">Create Travel Agent</h2>
          <p className="text-xs text-gray-500 font-medium">Onboard a new travel partner as an affiliate.</p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5 sm:space-y-2">
          <Label htmlFor="name_aw" className="text-[10px] font-black uppercase text-gray-400 tracking-widest">Full Name</Label>
          <Input id="name_aw" name="name" placeholder="e.g. Ramesh Bhai" required className="rounded-xl h-11 sm:h-12" />
        </div>
        <div className="space-y-1.5 sm:space-y-2">
          <Label htmlFor="email_aw" className="text-[10px] font-black uppercase text-gray-400 tracking-widest">Email Address</Label>
          <Input id="email_aw" name="email" type="email" placeholder="partner@fixystays.com" required className="rounded-xl h-11 sm:h-12" />
        </div>
        <div className="space-y-1.5 sm:space-y-2">
          <Label htmlFor="password_aw" className="text-[10px] font-black uppercase text-gray-400 tracking-widest">Password (Optional)</Label>
          <Input id="password_aw" name="password" placeholder="Defaults to Agent@2026" className="rounded-xl h-11 sm:h-12" />
        </div>

        {error && (
          <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-100 text-red-600 rounded-xl text-xs sm:text-sm font-bold">
            <AlertCircle className="w-4 h-4 shrink-0" /> {error}
          </div>
        )}

        <Button type="submit" disabled={isLoading} className="w-full h-11 sm:h-12 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-base sm:text-lg font-black shadow-md">
          {isLoading ? 'Creating...' : 'Register Travel Agent'}
        </Button>
      </form>
    </div>
  )
}
