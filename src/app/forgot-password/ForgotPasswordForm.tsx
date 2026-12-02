'use client'

import React, { useState } from 'react'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { AlertCircle, ArrowLeft, CheckCircle2, Mail } from 'lucide-react'
import { requestPasswordReset } from '@/app/login/actions'

type ForgotPasswordFormProps = {
  role: string
  initialMessage?: string
}

export default function ForgotPasswordForm({ role, initialMessage }: ForgotPasswordFormProps) {
  const [isLoading, setIsLoading] = useState(false)
  const [sentEmail, setSentEmail] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(
    initialMessage && !initialMessage.toLowerCase().includes('check') ? initialMessage : null
  )
  const [infoMessage, setInfoMessage] = useState<string | null>(
    initialMessage && initialMessage.toLowerCase().includes('check') ? initialMessage : null
  )

  const loginHref = role && role !== 'guest' ? `/login?role=${encodeURIComponent(role)}` : '/login'

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setIsLoading(true)
    setError(null)
    setInfoMessage(null)

    const formData = new FormData(e.currentTarget)
    const result = await requestPasswordReset(formData)

    if (result.success) {
      setSentEmail(result.email || '')
    } else {
      setError(result.error || 'Could not send reset link. Please try again.')
    }

    setIsLoading(false)
  }

  if (sentEmail) {
    return (
      <div className="flex flex-col items-center text-center gap-4">
        <div className="w-14 h-14 rounded-2xl bg-green-50 border border-green-100 flex items-center justify-center text-green-600">
          <CheckCircle2 className="w-7 h-7" />
        </div>
        <div className="space-y-1.5">
          <h2 className="text-lg font-extrabold text-gray-900">Check your email</h2>
          <p className="text-sm text-gray-600 leading-relaxed">
            If an account exists for <span className="font-bold text-gray-900">{sentEmail}</span>, we&apos;ve sent a password reset link.
          </p>
          <p className="text-xs text-gray-400 leading-relaxed pt-1">
            Open the link in this browser to set a new password. Don&apos;t see it? Check your spam or junk folder.
          </p>
        </div>

        <div className="w-full flex flex-col gap-3 pt-3">
          <Button
            type="button"
            variant="outline"
            onClick={() => setSentEmail(null)}
            className="w-full h-11 rounded-xl border-gray-200 font-bold"
          >
            Try another email
          </Button>
          <Link
            href={loginHref}
            className="inline-flex items-center justify-center gap-2 text-sm font-bold text-blue-600 hover:text-blue-700 transition-colors py-1"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Sign In
          </Link>
        </div>
      </div>
    )
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col w-full justify-center gap-5 text-gray-700">
      <div className="flex flex-col gap-2">
        <Label htmlFor="email" className="font-bold">Email address</Label>
        <div className="relative">
          <Mail className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <Input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            required
            className="h-11 pl-10 rounded-xl bg-gray-50/50 border-gray-200 focus:border-blue-500 transition-colors"
          />
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2 p-3.5 bg-red-50 text-red-600 border border-red-200 rounded-xl text-sm font-medium">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {infoMessage && (
        <div className="flex items-start gap-2 p-3.5 bg-green-50 text-green-700 border border-green-200 rounded-xl text-sm font-medium">
          <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{infoMessage}</span>
        </div>
      )}

      <Button
        type="submit"
        disabled={isLoading}
        className="w-full h-11 rounded-xl bg-blue-600 hover:bg-blue-700 font-bold shadow-md transition-all"
      >
        {isLoading ? 'Sending reset link...' : 'Send Reset Link'}
      </Button>

      <Link
        href={loginHref}
        className="inline-flex items-center justify-center gap-2 text-sm font-bold text-gray-500 hover:text-blue-600 transition-colors mt-1"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Sign In
      </Link>
    </form>
  )
}
