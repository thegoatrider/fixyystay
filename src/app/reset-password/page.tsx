import Link from 'next/link'
import { createClient } from '@/utils/supabase/server'
import ResetPasswordForm from './ResetPasswordForm'

export default async function ResetPasswordPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  return (
    <div className="flex-1 flex flex-col w-full min-h-screen bg-gray-50 items-center justify-center p-4">
      <div className="w-full max-w-md bg-white border border-gray-100 rounded-2xl shadow-xl p-8">
        <div className="flex flex-col gap-2 mb-8 items-center text-center">
          <Link href="/">
            <h1 className="text-3xl font-extrabold text-blue-600 hover:text-blue-700 transition">Fixy Stays</h1>
          </Link>
          <p className="text-gray-900 font-bold text-lg">Choose a new password</p>
          <p className="text-sm text-gray-500 font-medium">
            Enter a strong password you&apos;ll use to sign in to your account.
          </p>
        </div>

        <ResetPasswordForm initialEmail={user?.email || null} />
      </div>
    </div>
  )
}
