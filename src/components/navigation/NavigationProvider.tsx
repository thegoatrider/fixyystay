'use client'

import React, {
  createContext,
  Suspense,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { resolveSkeletonForPath } from '@/components/skeletons/resolveSkeleton'
import { cn } from '@/lib/utils'

interface NavigationFeedbackContextValue {
  isNavigating: boolean
  targetPath: string | null
  startNavigation: (href: string) => void
  stopNavigation: () => void
}

const NavigationFeedbackContext = createContext<NavigationFeedbackContextValue>({
  isNavigating: false,
  targetPath: null,
  startNavigation: () => {},
  stopNavigation: () => {},
})

const SKELETON_DELAY_MS = 80
const SAFETY_TIMEOUT_MS = 12000

function RouteCommitWatcher({ onCommit }: { onCommit: () => void }) {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const searchKey = searchParams?.toString() ?? ''
  const routeKey = `${pathname}?${searchKey}`
  const prevKeyRef = useRef<string>(routeKey)

  useEffect(() => {
    if (prevKeyRef.current !== routeKey) {
      prevKeyRef.current = routeKey
      onCommit()
    }
  }, [routeKey, onCommit])

  return null
}

function normalizeInternalTarget(href: string): string | null {
  if (!href) return null
  const trimmed = href.trim()
  if (
    !trimmed ||
    trimmed.startsWith('#') ||
    trimmed.startsWith('mailto:') ||
    trimmed.startsWith('tel:') ||
    trimmed.startsWith('javascript:')
  ) {
    return null
  }
  if (typeof window === 'undefined') return trimmed

  try {
    const targetUrl = new URL(trimmed, window.location.href)
    const currentUrl = new URL(window.location.href)
    if (targetUrl.origin !== currentUrl.origin) return null
    if (
      targetUrl.pathname === currentUrl.pathname &&
      targetUrl.search === currentUrl.search
    ) {
      return null
    }
    return `${targetUrl.pathname}${targetUrl.search}`
  } catch {
    return null
  }
}

export function NavigationProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const [isNavigating, setIsNavigating] = useState(false)
  const [showSkeleton, setShowSkeleton] = useState(false)
  const [targetPath, setTargetPath] = useState<string | null>(null)

  const delayTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const safetyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const clearTimers = useCallback(() => {
    if (delayTimerRef.current) {
      clearTimeout(delayTimerRef.current)
      delayTimerRef.current = null
    }
    if (safetyTimerRef.current) {
      clearTimeout(safetyTimerRef.current)
      safetyTimerRef.current = null
    }
  }, [])

  const stopNavigation = useCallback(() => {
    clearTimers()
    setIsNavigating(false)
    setShowSkeleton(false)
    setTargetPath(null)
  }, [clearTimers])

  const startNavigation = useCallback(
    (href: string) => {
      const normalized = normalizeInternalTarget(href)
      if (!normalized) return

      clearTimers()
      setTargetPath(normalized)
      setIsNavigating(true)

      delayTimerRef.current = setTimeout(() => {
        setShowSkeleton(true)
      }, SKELETON_DELAY_MS)

      safetyTimerRef.current = setTimeout(() => {
        setIsNavigating(false)
        setShowSkeleton(false)
        setTargetPath(null)
      }, SAFETY_TIMEOUT_MS)
    },
    [clearTimers]
  )

  // Global document click listener (bubble phase, so component handlers that call preventDefault win)
  useEffect(() => {
    const handleDocumentClick = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return
      }

      const target = event.target as HTMLElement | null
      const anchor = target?.closest?.('a[href]') as HTMLAnchorElement | null
      if (!anchor) return

      if (
        anchor.hasAttribute('download') ||
        (anchor.target && anchor.target !== '_self') ||
        anchor.dataset.noNavLoader === 'true'
      ) {
        return
      }

      const rawHref = anchor.getAttribute('href')
      if (!rawHref) return

      const normalized = normalizeInternalTarget(anchor.href)
      if (!normalized) return

      startNavigation(normalized)
    }

    const handlePopState = () => {
      stopNavigation()
    }

    const handlePageShow = () => {
      stopNavigation()
    }

    document.addEventListener('click', handleDocumentClick)
    window.addEventListener('popstate', handlePopState)
    window.addEventListener('pageshow', handlePageShow)

    return () => {
      document.removeEventListener('click', handleDocumentClick)
      window.removeEventListener('popstate', handlePopState)
      window.removeEventListener('pageshow', handlePageShow)
      clearTimers()
    }
  }, [startNavigation, stopNavigation, clearTimers])

  const contextValue = useMemo(
    () => ({
      isNavigating,
      targetPath,
      startNavigation,
      stopNavigation,
    }),
    [isNavigating, targetPath, startNavigation, stopNavigation]
  )

  const resolved = useMemo(() => {
    if (!showSkeleton || !targetPath) return null
    return resolveSkeletonForPath(targetPath, pathname)
  }, [showSkeleton, targetPath, pathname])

  return (
    <NavigationFeedbackContext.Provider value={contextValue}>
      <Suspense fallback={null}>
        <RouteCommitWatcher onCommit={stopNavigation} />
      </Suspense>

      {children}

      {/* Stage 1 (0ms): Slim branded top loading bar */}
      {isNavigating && (
        <div
          aria-hidden="true"
          className="fixed top-0 left-0 right-0 z-[80] pointer-events-none pt-[env(safe-area-inset-top)]"
        >
          <div className="h-[3px] w-full bg-blue-100/80 overflow-hidden">
            <div className="h-full w-full bg-gradient-to-r from-blue-500 via-blue-600 to-indigo-500 nav-progress-bar" />
          </div>
        </div>
      )}

      {/* Stage 2 (~80ms): Route-matched full-page skeleton overlay */}
      {resolved && (
        <div
          className={cn(
            'fixed inset-0 z-[45] overflow-y-auto skeleton-overlay-enter',
            resolved.isDark ? 'bg-gray-950' : 'bg-gray-50',
            resolved.keepOwnerSidebar && 'md:left-20 lg:left-64',
            resolved.fullHeightMobile
              ? 'pb-8'
              : 'pb-[calc(env(safe-area-inset-bottom)+5.5rem)] md:pb-8'
          )}
        >
          <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 md:px-8 pt-[calc(env(safe-area-inset-top)+4.5rem)] md:pt-8">
            {resolved.element}
          </div>
        </div>
      )}
    </NavigationFeedbackContext.Provider>
  )
}

export function useNavigationFeedback() {
  return useContext(NavigationFeedbackContext)
}

export function useAppRouter() {
  const router = useRouter()
  const { startNavigation } = useNavigationFeedback()

  const push = useCallback(
    (href: string, options?: Parameters<typeof router.push>[1]) => {
      startNavigation(href)
      router.push(href, options)
    },
    [router, startNavigation]
  )

  const replace = useCallback(
    (href: string, options?: Parameters<typeof router.replace>[1]) => {
      startNavigation(href)
      router.replace(href, options)
    },
    [router, startNavigation]
  )

  return useMemo(
    () => ({
      ...router,
      push,
      replace,
    }),
    [router, push, replace]
  )
}
