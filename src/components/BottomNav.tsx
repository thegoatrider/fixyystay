'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Home, LayoutDashboard, Search, User, Wallet } from 'lucide-react'
import { useEffect, useState } from 'react'
import { createClient } from '@/utils/supabase/client'
import { getEffectiveUserRole } from '@/utils/supabase/auth-roles'
import { useNavigationFeedback } from '@/components/navigation/NavigationProvider'

export function BottomNav() {
  const pathname = usePathname()
  const { isNavigating, targetPath } = useNavigationFeedback()
  const [role, setRole] = useState<string | null>(null)

  useEffect(() => {
    let isMounted = true
    const supabase = createClient()
    async function getRole() {
      const { data: { session } } = await supabase.auth.getSession()
      if (session?.user && isMounted) {
        setRole(getEffectiveUserRole(session.user))
      }
    }
    getRole()
    return () => { isMounted = false }
  }, [])

  // Don't show on login/signup pages, Guest Hub QR portal (/g/), or Staff console (/staff)
  const hideOn = ['/login', '/signup']
  if (hideOn.includes(pathname) || pathname.startsWith('/g/') || pathname.startsWith('/staff')) return null

  const dashboardPath = role ? (role === 'guest' ? '/guest' : `/dashboard/${role}`) : '/login'
  const pendingPathname = isNavigating && targetPath ? targetPath.split('?')[0] : null
  const isHomeActive = pendingPathname ? pendingPathname === '/' : pathname === '/'
  const isExploreActive = pendingPathname ? pendingPathname === '/guest' : pathname === '/guest'
  const isPanelActive = pendingPathname ? pendingPathname.includes('/dashboard') : pathname.includes('/dashboard')
  const isWalletActive = pendingPathname
    ? Boolean(targetPath?.includes('tab=wallet'))
    : pathname.includes('wallet')
  const isProfileActive = pendingPathname ? pendingPathname.includes('/profile') : pathname.includes('/profile')

  return (
    <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-gray-100 px-6 py-3 flex justify-between items-center z-50 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] shadow-[0_-4px_12px_rgba(0,0,0,0.05)]">
      <Link 
        href="/" 
        prefetch={false}
        className={`flex flex-col items-center gap-1 transition-all active:scale-95 ${isHomeActive ? 'text-blue-600' : 'text-gray-400'} ${pendingPathname === '/' ? 'animate-pulse' : ''}`}
      >
        <Home className="w-6 h-6" />
        <span className="text-[10px] font-bold uppercase tracking-tighter">Home</span>
      </Link>

      <Link 
        href="/guest" 
        prefetch={false}
        className={`flex flex-col items-center gap-1 transition-all active:scale-95 ${isExploreActive ? 'text-blue-600' : 'text-gray-400'} ${pendingPathname === '/guest' ? 'animate-pulse' : ''}`}
      >
        <Search className="w-6 h-6" />
        <span className="text-[10px] font-bold uppercase tracking-tighter">Explore</span>
      </Link>

      <Link 
        href={dashboardPath} 
        prefetch={false}
        className={`flex flex-col items-center gap-1 transition-all active:scale-95 ${isPanelActive ? 'text-blue-600' : 'text-gray-400'} ${pendingPathname?.includes('/dashboard') && !targetPath?.includes('tab=wallet') ? 'animate-pulse' : ''}`}
      >
        <LayoutDashboard className="w-6 h-6" />
        <span className="text-[10px] font-bold uppercase tracking-tighter">Panel</span>
      </Link>

      {role === 'owner' || role === 'influencer' ? (
        <Link 
          href={`${dashboardPath}?tab=wallet`} 
          prefetch={false}
          onClick={(e) => {
            if (pathname === '/dashboard/owner') {
              e.preventDefault()
              const url = new URL(window.location.href)
              url.searchParams.set('tab', 'wallet')
              window.history.pushState(null, '', url.pathname + url.search)
              window.dispatchEvent(new PopStateEvent('popstate'))
            }
          }}
          className={`flex flex-col items-center gap-1 transition-all active:scale-95 ${isWalletActive ? 'text-blue-600' : 'text-gray-400'} ${isNavigating && targetPath?.includes('tab=wallet') ? 'animate-pulse' : ''}`}
        >
          <Wallet className="w-6 h-6" />
          <span className="text-[10px] font-bold uppercase tracking-tighter">Wallet</span>
        </Link>
      ) : (
        <Link 
          href={role ? "/guest/profile" : "/login?next=/guest/profile"} 
          prefetch={false}
          className={`flex flex-col items-center gap-1 transition-all active:scale-95 ${isProfileActive ? 'text-blue-600' : 'text-gray-400'} ${pendingPathname?.includes('/profile') ? 'animate-pulse' : ''}`}
        >
          <User className="w-6 h-6" />
          <span className="text-[10px] font-bold uppercase tracking-tighter">Profile</span>
        </Link>
      )}
    </nav>
  )
}
