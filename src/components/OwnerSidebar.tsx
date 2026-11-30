'use client'

import Link from 'next/link'
import { usePathname, useSearchParams, useRouter } from 'next/navigation'
import { 
  Home, 
  MessageSquare, 
  Users, 
  Wallet, 
  TrendingUp, 
  User, 
  Settings, 
  LogOut, 
  ChevronDown, 
  Building,
  Sparkles,
  Inbox,
  Lock,
  ChevronRight,
  QrCode
} from 'lucide-react'
import React, { useState, useEffect } from 'react'
import { createClient } from '@/utils/supabase/client'
import { useNavigationFeedback } from '@/components/navigation/NavigationProvider'

type OwnerSidebarProps = {
  userEmail?: string
  userRole?: string
}

export default function OwnerSidebar({ userEmail, userRole }: OwnerSidebarProps) {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const { isNavigating, targetPath } = useNavigationFeedback()
  const [activeTab, setActiveTab] = useState<string>(() => searchParams.get('tab') || 'properties')
  const [userName, setUserName] = useState<string>('Owner')

  useEffect(() => {
    setActiveTab(searchParams.get('tab') || 'properties')
  }, [searchParams])

  useEffect(() => {
    const handlePopState = () => {
      const params = new URLSearchParams(window.location.search)
      setActiveTab(params.get('tab') || 'properties')
    }
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])

  useEffect(() => {
    let isMounted = true
    const supabase = createClient()
    async function getUserName() {
      const { data: { user } } = await supabase.auth.getUser()
      if (user && isMounted) {
        setUserName(user.user_metadata?.name || user.email?.split('@')[0] || 'Partner')
      }
    }
    getUserName()
    return () => { isMounted = false }
  }, [])

  const menuItems = [
    {
      id: 'properties',
      label: 'Properties',
      icon: Home,
      href: '/dashboard/owner?tab=properties',
      isActive: (pathname === '/dashboard/owner' && activeTab === 'properties') || pathname.startsWith('/dashboard/owner/property')
    },
    {
      id: 'guest-hub',
      label: 'Guest Hub',
      icon: QrCode,
      href: '/dashboard/owner?tab=guest-hub',
      isActive: pathname === '/dashboard/owner' && activeTab === 'guest-hub'
    },
    {
      id: 'leads',
      label: 'Leads',
      icon: MessageSquare,
      href: '/dashboard/owner?tab=leads',
      isActive: pathname === '/dashboard/owner' && activeTab === 'leads'
    },
    {
      id: 'guests',
      label: 'Guest Records',
      icon: Users,
      href: '/dashboard/owner?tab=guests',
      isActive: pathname === '/dashboard/owner' && activeTab === 'guests'
    },
    {
      id: 'employees',
      label: 'Employees',
      icon: Users,
      href: '/dashboard/owner?tab=employees',
      isActive: pathname === '/dashboard/owner' && activeTab === 'employees',
      subtext: 'Staff'
    },
    {
      id: 'influencers',
      label: 'Influencers',
      icon: Sparkles,
      href: '/dashboard/owner?tab=influencers',
      isActive: pathname === '/dashboard/owner' && activeTab === 'influencers'
    },
    {
      id: 'wallet',
      label: 'Wallet',
      icon: Wallet,
      href: '/dashboard/owner?tab=wallet',
      isActive: pathname === '/dashboard/owner' && activeTab === 'wallet'
    },
    {
      id: 'marketing',
      label: 'Marketing',
      icon: TrendingUp,
      href: '/dashboard/owner?tab=marketing',
      isActive: pathname === '/dashboard/owner' && activeTab === 'marketing'
    }
  ]

  const isProfileActive =
    (isNavigating && targetPath === '/dashboard/owner/profile') ||
    (!isNavigating && pathname === '/dashboard/owner/profile')
  const isOwnerDashboard = pathname === '/dashboard/owner'

  const handleTabClick = (tabId: string) => {
    setActiveTab(tabId)
    const url = new URL(window.location.href)
    url.searchParams.set('tab', tabId)
    window.history.pushState(null, '', url.pathname + url.search)
    window.dispatchEvent(new PopStateEvent('popstate'))
  }

  return (
    <aside className="hidden md:flex flex-col flex-shrink-0 bg-white border-r border-gray-150 h-screen sticky top-0 z-40 transition-all duration-300 md:w-20 lg:w-64 shadow-sm select-none">
      {/* Top: Logo section */}
      <Link href="/" className="p-4 border-b border-gray-100 flex items-center justify-center lg:justify-start gap-3 h-16 hover:opacity-85 transition-opacity">
        <div className="w-8 h-8 rounded-xl bg-blue-600 flex items-center justify-center text-white font-black text-sm shadow-md shadow-blue-200">
          FS
        </div>
        <span className="hidden lg:inline-block font-black text-lg text-blue-600 tracking-tight leading-none italic uppercase">
          Fixy Stays
        </span>
      </Link>

      {/* Navigation Links */}
      <nav className="flex-1 px-3 py-4 space-y-1.5 overflow-y-auto max-h-[calc(100vh-16rem)]">
        {menuItems.map((item) => {
          const Icon = item.icon
          const itemClasses = `flex items-center justify-center lg:justify-start gap-3 px-3 py-3 rounded-xl font-bold text-xs sm:text-sm tracking-wide transition-all group w-full text-left active:scale-[0.98] ${
            item.isActive 
              ? 'bg-blue-600 text-white shadow-md shadow-blue-200/50' 
              : 'text-gray-500 hover:bg-blue-50/50 hover:text-blue-600'
          }`

          if (isOwnerDashboard) {
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleTabClick(item.id)}
                className={itemClasses}
                title={item.label}
              >
                <Icon className={`w-5 h-5 flex-shrink-0 transition-transform duration-200 group-hover:scale-105 ${item.isActive ? 'text-white' : 'text-gray-400 group-hover:text-blue-600'}`} />
                <span className="hidden lg:inline-block truncate">
                  {item.label}
                </span>
              </button>
            )
          }

          return (
            <Link
              key={item.id}
              href={item.href}
              prefetch={false}
              className={itemClasses}
              title={item.label}
            >
              <Icon className={`w-5 h-5 flex-shrink-0 transition-transform duration-200 group-hover:scale-105 ${item.isActive ? 'text-white' : 'text-gray-400 group-hover:text-blue-600'}`} />
              <span className="hidden lg:inline-block truncate">
                {item.label}
              </span>
            </Link>
          )
        })}
      </nav>

      {/* Bottom: Settings & User Profile */}
      <div className="p-3 border-t border-gray-100 bg-gray-50/50 flex flex-col gap-2">
        {/* Settings Shortcut */}
        <Link
          href="/dashboard/owner/profile"
          prefetch={false}
          className={`flex items-center justify-center lg:justify-start gap-3 px-3 py-2.5 rounded-xl font-bold text-sm transition-all group active:scale-[0.98] ${
            isProfileActive 
              ? 'bg-blue-600 text-white shadow-md' 
              : 'text-gray-500 hover:bg-blue-50/50 hover:text-blue-600'
          }`}
          title="Profile & Plan Settings"
        >
          <Settings className={`w-5 h-5 flex-shrink-0 ${isProfileActive ? 'text-white' : 'text-gray-400 group-hover:text-blue-600'}`} />
          <span className="hidden lg:inline-block text-xs truncate">
            Profile & Plan
          </span>
        </Link>

        {/* User Card */}
        <div className="flex items-center justify-between gap-2 p-2 rounded-xl bg-white border border-gray-100 shadow-sm">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-blue-100 text-blue-600 flex items-center justify-center font-black text-xs uppercase flex-shrink-0">
              {userName.charAt(0)}
            </div>
            <div className="hidden lg:block min-w-0">
              <p className="text-xs font-bold text-gray-900 truncate leading-tight">{userName}</p>
              <p className="text-[10px] text-gray-400 truncate leading-none mt-0.5">{userEmail || 'Partner'}</p>
            </div>
          </div>
          
          <form action="/auth/signout" method="post" className="flex-shrink-0">
            <button 
              type="submit"
              className="p-1.5 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 transition"
              title="Log Out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </form>
        </div>
      </div>
    </aside>
  )
}
