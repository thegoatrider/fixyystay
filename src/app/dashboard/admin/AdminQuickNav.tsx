'use client'

import { useEffect, useState } from 'react'

export type AdminQuickNavItem = {
  id: string
  label: string
  count?: number
  urgent?: boolean
}

export default function AdminQuickNav({ items }: { items: AdminQuickNavItem[] }) {
  const [activeId, setActiveId] = useState<string>(items[0]?.id || '')

  useEffect(() => {
    const elements = items
      .map((item) => document.getElementById(item.id))
      .filter((el): el is HTMLElement => el !== null)

    if (elements.length === 0) return

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)
        if (visible.length > 0 && visible[0].target.id) {
          setActiveId(visible[0].target.id)
        }
      },
      {
        rootMargin: '-120px 0px -65% 0px',
        threshold: 0,
      }
    )

    elements.forEach((el) => observer.observe(el))
    return () => observer.disconnect()
  }, [items])

  const handleJump = (id: string) => {
    setActiveId(id)
    const el = document.getElementById(id)
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }

  return (
    <nav
      aria-label="Admin dashboard sections"
      className="sticky top-[6rem] sm:top-[6.5rem] md:top-[4rem] z-30 -mx-3 sm:-mx-6 md:mx-0 px-3 sm:px-6 md:px-0 py-2 bg-gray-50/95 backdrop-blur-md border-b border-gray-200/80 md:border-b-0 md:bg-transparent md:backdrop-blur-none"
    >
      <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar md:bg-white md:border md:border-gray-200/80 md:rounded-2xl md:p-1.5 md:shadow-sm">
        {items.map((item) => {
          const isActive = activeId === item.id
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleJump(item.id)}
              className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] sm:text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                isActive
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'bg-white md:bg-transparent text-gray-600 border border-gray-200 md:border-transparent hover:bg-gray-100 hover:text-gray-900'
              }`}
            >
              <span>{item.label}</span>
              {typeof item.count === 'number' && item.count > 0 && (
                <span
                  className={`inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-black leading-none ${
                    isActive
                      ? 'bg-white/20 text-white'
                      : item.urgent
                        ? 'bg-orange-500 text-white'
                        : 'bg-gray-100 text-gray-600'
                  }`}
                >
                  {item.count}
                </span>
              )}
            </button>
          )
        })}
      </div>
    </nav>
  )
}
