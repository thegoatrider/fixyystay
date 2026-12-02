'use client'

import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { AlertCircle, CheckCircle2, Eye, EyeOff, KeyRound, Loader2 } from 'lucide-react'
import { createClient } from '@/utils/supabase/client'
import { completePasswordReset } from '@/app/login/actions'

type ResetPasswordFormProps = {
  initialEmail: string | null
}

export default function ResetPasswordForm({ initialEmail }: ResetPasswordFormProps) {
  const router = useRouter()
  const [userEmail, setUserEmail] = useState<string | null>(initialEmail)
  const [checkingSession, setCheckingSession] = useState(!initialEmail)
  const [showPassword, setShowPassword] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [successRedirect, setSuccessRedirect] = useState<string | null>(null)

  useEffect(() => {
    if (initialEmail) return

    let active = true
    const supabase = createClient()

    async function hydrateFromHashOrSession() {
      try {
        // Fallback for implicit recovery links (#access_token=...&refresh_token=...&type=recovery)
        if (typeof window !== 'undefined' && window.location.hash) {
          const hashParams = new URLSearchParams(window.location.hash.substring(1))
          const accessToken = hashParams.get('access_token')
          const refreshToken = hashParams.get('refresh_token')
          if (accessToken && refreshToken) {
            const { data } = await supabase.auth.setSession({
              access_token: accessToken,
              refresh_token: refreshToken,
            })
            if (active && data.user?.email) {
              setUserEmail(data.user.email)
              window.history.replaceState(null, '', window.location.pathname)
              setCheckingSession(false)
              return
            }
          }
        }

        const { data } = await supabase.auth.getUser()
        if (active && data?.user?.email) {
          setUserEmail(data.user.email)
        }
      } catch {
        // Ignore and fall through to expired state
      } finally {
        if (active) setCheckingSession(false)
      }
    }

    hydrateFromHashOrSession()

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event: string, session: any) => {
      if ((event === 'PASSWORD_RECOVERY' || event === 'SIGNED_IN') && session?.user?.email && active) {
        setUserEmail(session.user.email)
        setCheckingSession(false)
      }
    })

    return () => {
      active = false
      subscription?.unsubscribe?.()
    }
  }, [initialEmail])

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError(null)
    setIsLoading(true)

    const formData = new FormData(e.currentTarget)
    const password = (formData.get('password') as string) || ''
    const confirmPassword = (formData.get('confirmPassword') as string) || ''

    if (password.length < 6) {
      setError('Password must be at least 6 characters long.')
      setIsLoading(false)
      return
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.')
      setIsLoading(false)
      return
    }

    const result = await completePasswordReset(formData)

    if (result.success) {
      const target = result.redirectTo || '/dashboard/owner'
      setSuccessRedirect(target)
      setTimeout(() => {
        router.push(target)
        router.refresh()
      }, 1500)
    } else {
      setError(result.error || 'Failed to update password. Please try again.')
    }

    setIsLoading(false)
  }

  if (checkingSession) {
    return (
      <div className="flex flex-col items-center justify-center py-8 gap-3 text-gray-500">
        <Loader2 className="w-7 h-7 animate-spin text-blue-600" />
        <p className="text-sm font-medium">Verifying your reset link...</p>
      </div>
    )
  }

  if (successRedirect) {
    return (
      <div className="flex flex-col items-center text-center gap-4">
        <div className="w-14 h-14 rounded-2xl bg-green-50 border border-green-100 flex items-center justify-center text-green-600">
          <CheckCircle2 className="w-7 h-7" />
        </div>
        <div className="space-y-1.5">
          <h2 className="text-lg font-extrabold text-gray-900">Password updated!</h2>
          <p className="text-sm text-gray-600">
            Your new password has been saved. Redirecting you to your dashboard...
          </p>
        </div>
        <Button asChild className="w-full h-11 rounded-xl bg-blue-600 hover:bg-blue-700 font-bold shadow-md mt-2">
          <Link href={successRedirect}>Continue to Dashboard</Link>
        </Button>
      </div>
    )
  }

  if (!userEmail) {
    return (
      <div className="flex flex-col items-center text-center gap-4">
        <div className="w-14 h-14 rounded-2xl bg-red-50 border border-red-100 flex items-center justify-center text-red-500">
          <AlertCircle className="w-7 h-7" />
        </div>
        <div className="space-y-1.5">
          <h2 className="text-lg font-extrabold text-gray-900">Reset link expired or invalid</h2>
          <p className="text-sm text-gray-600 leading-relaxed">
            This password reset link is no longer valid or was opened in a different browser. Request a fresh link to continue.
          </p>
        </div>
        <div className="w-full flex flex-col gap-3 pt-2">
          <Button asChild className="w-full h-11 rounded-xl bg-blue-600 hover:bg-blue-700 font-bold shadow-md">
            <Link href="/forgot-password">Request New Reset Link</Link>
          </Button>
          <Link href="/login?role=owner" className="text-sm font-bold text-gray-500 hover:text-blue-600 transition-colors">
            Back to Sign In
          </Link>
        </div>
      </div>
    )
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col w-full justify-center gap-5 text-gray-700">
      <div className="px-3.5 py-2.5 rounded-xl bg-blue-50/70 border border-blue-100 text-xs text-blue-800 font-medium text-center">
        Setting a new password for <span className="font-bold">{userEmail}</span>
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="password" className="font-bold">New Password</Label>
        <div className="relative">
          <KeyRound className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <Input
            id="password"
            name="password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="new-password"
            placeholder="At least 6 characters"
            minLength={6}
            required
            className="h-11 pl-10 pr-10 rounded-xl bg-gray-50/50 border-gray-200 focus:border-blue-500 transition-colors"
          />
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? 'Hide password' : 'Show password'}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors"
          >
            {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="confirmPassword" className="font-bold">Confirm New Password</Label>
        <Input
          id="confirmPassword"
          name="confirmPassword"
          type={showPassword ? 'text' : 'password'}
          autoComplete="new-password"
          placeholder="Re-enter your new password"
          minLength={6}
          required
          className="h-11 rounded-xl bg-gray-50/50 border-gray-200 focus:border-blue-500 transition-colors"
        />
      </div>

      {error && (
        <div className="flex items-start gap-2 p-3.5 bg-red-50 text-red-600 border border-red-200 rounded-xl text-sm font-medium">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <Button
        type="submit"
        disabled={isLoading}
        className="w-full h-11 rounded-xl bg-blue-600 hover:bg-blue-700 font-bold shadow-md transition-all"
      >
        {isLoading ? 'Updating password...' : 'Update Password'}
      </Button>
    </form>
  )
}
