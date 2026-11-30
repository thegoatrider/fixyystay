import { createClient } from '@/utils/supabase/server'
import { isSuperAdminUser } from '@/utils/supabase/auth-roles'
import { redirect } from 'next/navigation'
import { DashboardHeader } from '@/components/DashboardHeader'

export const dynamic = 'force-dynamic'
export const revalidate = 0

// Default Admin Layout
export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  const isSuperAdmin = isSuperAdminUser(user)

  if (!user || !isSuperAdmin) {
    redirect('/')
  }

  const role = 'admin'

  return (
    <div className="min-h-screen bg-gray-50 text-gray-900 flex flex-col overflow-x-clip">
      <DashboardHeader userEmail={user.email} userRole={role} />
      <main className="flex-1 w-full max-w-7xl mx-auto px-3 py-3 sm:p-6 md:p-8 min-w-0">
        {children}
      </main>
    </div>
  )
}
