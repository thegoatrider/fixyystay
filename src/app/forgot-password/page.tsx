import Link from 'next/link'
import ForgotPasswordForm from './ForgotPasswordForm'

type PageProps = {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}

export default async function ForgotPasswordPage({ searchParams }: PageProps) {
  const resolvedParams = await searchParams
  const role = typeof resolvedParams.role === 'string' ? resolvedParams.role : 'owner'
  const message = typeof resolvedParams.message === 'string' ? resolvedParams.message : ''

  return (
    <div className="flex-1 flex flex-col w-full min-h-screen bg-gray-50 items-center justify-center p-4">
      <div className="w-full max-w-md bg-white border border-gray-100 rounded-2xl shadow-xl p-8">
        <div className="flex flex-col gap-2 mb-8 items-center text-center">
          <Link href="/">
            <h1 className="text-3xl font-extrabold text-blue-600 hover:text-blue-700 transition">Fixy Stays</h1>
          </Link>
          <p className="text-gray-900 font-bold text-lg">Reset your password</p>
          <p className="text-sm text-gray-500 font-medium">
            Enter your registered email address and we&apos;ll send you a link to set a new password.
          </p>
        </div>

        <ForgotPasswordForm role={role} initialMessage={message} />
      </div>
    </div>
  )
}
