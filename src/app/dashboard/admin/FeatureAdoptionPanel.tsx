'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import { BarChart3, CheckCircle, Users, RefreshCw, Search } from 'lucide-react'
import { createClient } from '@/utils/supabase/client'
import type { AdminFeatureAdoptionData } from '@/lib/admin-feature-adoption'

function formatLastUsed(isoDate: string | null): string {
  if (!isoDate) return '—'
  const date = new Date(isoDate)
  if (isNaN(date.getTime())) return '—'

  const now = new Date()
  const isSameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate()

  if (isSameDay) {
    return `Today, ${date.toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
    })}`
  }

  return date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: date.getFullYear() !== now.getFullYear() ? 'numeric' : undefined,
  })
}

export default function FeatureAdoptionPanel({
  initialData,
}: {
  initialData: AdminFeatureAdoptionData
}) {
  const [data, setData] = useState<AdminFeatureAdoptionData>(initialData)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [realtimeStatus, setRealtimeStatus] = useState<'connecting' | 'live' | 'polling'>('connecting')
  const [checkinSearch, setCheckinSearch] = useState('')
  const [leadSearch, setLeadSearch] = useState('')

  const inFlightRef = useRef(false)
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const fetchLatest = useCallback(async (showSpinner = false) => {
    if (inFlightRef.current) return
    inFlightRef.current = true
    if (showSpinner) setIsRefreshing(true)

    try {
      const res = await fetch('/api/admin/feature-adoption', {
        method: 'GET',
        cache: 'no-store',
        headers: { 'Cache-Control': 'no-cache' },
      })
      if (res.ok) {
        const fresh: AdminFeatureAdoptionData = await res.json()
        setData(fresh)
      }
    } catch (err) {
      console.warn('[FeatureAdoptionPanel] Refresh error:', err)
    } finally {
      inFlightRef.current = false
      if (showSpinner) setIsRefreshing(false)
    }
  }, [])

  const scheduleDebouncedRefresh = useCallback(() => {
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current)
    debounceTimerRef.current = setTimeout(() => {
      fetchLatest(false)
    }, 400)
  }, [fetchLatest])

  useEffect(() => {
    // 1. Always fetch immediately on mount to defeat Next.js client router cache
    fetchLatest(false)

    // 2. Subscribe to Supabase Realtime for instant updates on new check-ins & leads
    const supabase = createClient()
    const channel = supabase
      .channel('admin-feature-adoption-realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'guest_checkins' },
        () => {
          scheduleDebouncedRefresh()
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'leads' },
        () => {
          scheduleDebouncedRefresh()
        }
      )
      .subscribe((status: string) => {
        if (status === 'SUBSCRIBED') {
          setRealtimeStatus('live')
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          setRealtimeStatus('polling')
        }
      })

    // 3. Resilient background sync every 15s while tab/app is visible
    const pollInterval = setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        fetchLatest(false)
      }
    }, 15000)

    // 4. Refresh immediately when returning to the app or focusing the window
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        fetchLatest(false)
      }
    }
    const handleFocus = () => {
      fetchLatest(false)
    }

    document.addEventListener('visibilitychange', handleVisibility)
    window.addEventListener('focus', handleFocus)

    return () => {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current)
      clearInterval(pollInterval)
      document.removeEventListener('visibilitychange', handleVisibility)
      window.removeEventListener('focus', handleFocus)
      try {
        supabase.removeChannel(channel)
      } catch {}
    }
  }, [fetchLatest, scheduleDebouncedRefresh])

  const normalizedCheckinSearch = checkinSearch.trim().toLowerCase()
  const filteredCheckins = normalizedCheckinSearch
    ? data.checkinUsage.filter(
        (item) =>
          item.owner_name.toLowerCase().includes(normalizedCheckinSearch) ||
          item.owner_email.toLowerCase().includes(normalizedCheckinSearch)
      )
    : data.checkinUsage

  const normalizedLeadSearch = leadSearch.trim().toLowerCase()
  const filteredLeads = normalizedLeadSearch
    ? data.leadUsage.filter(
        (item) =>
          item.owner_name.toLowerCase().includes(normalizedLeadSearch) ||
          item.owner_email.toLowerCase().includes(normalizedLeadSearch)
      )
    : data.leadUsage

  const lastSyncedLabel = data.fetchedAt
    ? new Date(data.fetchedAt).toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    : ''

  return (
    <section>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 mb-4">
        <h2 className="text-lg sm:text-2xl font-bold flex items-center gap-2.5 sm:gap-3">
          <div className="p-2 bg-pink-50 rounded-xl shrink-0">
            <BarChart3 className="text-pink-600 w-5 h-5 sm:w-6 sm:h-6" />
          </div>
          <span>Platform Feature Adoption</span>
          <span className="text-sm font-normal text-gray-400 ml-1 hidden sm:inline">
            Real-time owner engagement
          </span>
        </h2>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className="inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1 rounded-full bg-green-50 text-green-700 border border-green-200"
            title={
              realtimeStatus === 'live'
                ? 'Connected to live database stream + auto-sync'
                : 'Auto-syncing live every 15 seconds'
            }
          >
            <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
            Live {lastSyncedLabel ? `• ${lastSyncedLabel}` : ''}
          </span>
          <button
            type="button"
            onClick={() => fetchLatest(true)}
            disabled={isRefreshing}
            className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-lg border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 active:scale-95 transition disabled:opacity-50"
            title="Refresh check-in and lead counts now"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-blue-600' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 lg:gap-8">
        {/* Lead ID Form Usage */}
        <div className="bg-white border rounded-2xl overflow-hidden shadow-sm flex flex-col min-w-0">
          <div className="p-4 sm:p-6 border-b bg-gray-50/50 flex justify-between items-center gap-3">
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <div className="p-2 bg-indigo-100 rounded-lg text-indigo-600 shrink-0">
                <Users className="w-4 h-4 sm:w-5 sm:h-5" />
              </div>
              <div className="min-w-0">
                <h3 className="font-bold text-sm sm:text-base text-gray-900 truncate">Lead ID Form Adoption</h3>
                <p className="text-[11px] sm:text-xs text-gray-500">
                  {data.activeLeadOwners} of {data.totalOwners} owners active
                </p>
              </div>
            </div>
            <div className="text-right shrink-0">
              <p className="text-xl sm:text-2xl font-black text-indigo-600 tabular-nums">
                {data.totalLeads.toLocaleString('en-IN')}
              </p>
              <p className="text-[9px] sm:text-[10px] uppercase font-black text-gray-400 tracking-tighter">
                Total Leads
              </p>
            </div>
          </div>

          <div className="px-3.5 sm:px-4 py-2.5 border-b border-gray-100 bg-white">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={leadSearch}
                onChange={(e) => setLeadSearch(e.target.value)}
                placeholder="Search owner name or email..."
                className="w-full pl-8 pr-3 py-2 sm:py-1.5 text-xs bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400"
              />
            </div>
          </div>

          {/* Desktop Table */}
          <div className="hidden sm:block max-h-[360px] overflow-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-gray-50/90 text-[10px] font-black uppercase text-gray-400 tracking-widest sticky top-0 backdrop-blur-sm z-10">
                <tr>
                  <th className="px-6 py-3">Owner</th>
                  <th className="px-6 py-3 text-center">Volume</th>
                  <th className="px-6 py-3 text-right">Last Used</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {filteredLeads.map((item) => (
                  <tr key={item.owner_id} className="hover:bg-gray-50/50 transition-colors">
                    <td className="px-6 py-4">
                      <div className="flex flex-col">
                        <span className="font-bold text-gray-900">{item.owner_name}</span>
                        {item.owner_email && (
                          <span className="text-[10px] text-blue-600 font-medium select-all">
                            {item.owner_email}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-4 text-center">
                      {item.total_leads > 0 ? (
                        <span className="px-2 py-1 bg-indigo-50 text-indigo-600 rounded-md font-black text-xs">
                          {item.total_leads}
                        </span>
                      ) : (
                        <span className="text-[10px] font-bold text-gray-300 uppercase tracking-tighter">
                          Never Used
                        </span>
                      )}
                    </td>
                    <td className="px-6 py-4 text-right text-xs text-gray-500 whitespace-nowrap">
                      {formatLastUsed(item.last_activity)}
                    </td>
                  </tr>
                ))}
                {filteredLeads.length === 0 && (
                  <tr>
                    <td colSpan={3} className="px-6 py-10 text-center text-xs text-gray-400">
                      No matching owners found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Mobile Compact List */}
          <div className="sm:hidden max-h-[340px] overflow-y-auto divide-y divide-gray-100">
            {filteredLeads.map((item) => (
              <div key={item.owner_id} className="px-3.5 py-3 flex items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-xs text-gray-900 truncate">{item.owner_name}</p>
                  {item.owner_email && (
                    <p className="text-[10px] text-blue-600 font-medium truncate">{item.owner_email}</p>
                  )}
                </div>
                <div className="shrink-0 text-right flex flex-col items-end gap-0.5">
                  {item.total_leads > 0 ? (
                    <span className="px-2 py-0.5 bg-indigo-50 text-indigo-600 rounded-md font-black text-xs tabular-nums">
                      {item.total_leads}
                    </span>
                  ) : (
                    <span className="text-[9px] font-bold text-gray-300 uppercase">
                      Never Used
                    </span>
                  )}
                  <span className="text-[10px] text-gray-400 whitespace-nowrap">
                    {formatLastUsed(item.last_activity)}
                  </span>
                </div>
              </div>
            ))}
            {filteredLeads.length === 0 && (
              <div className="px-4 py-8 text-center text-xs text-gray-400">
                No matching owners found.
              </div>
            )}
          </div>
        </div>

        {/* Guest ID Form Usage */}
        <div className="bg-white border rounded-2xl overflow-hidden shadow-sm flex flex-col min-w-0">
          <div className="p-4 sm:p-6 border-b bg-gray-50/50 flex justify-between items-center gap-3">
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <div className="p-2 bg-green-100 rounded-lg text-green-600 shrink-0">
                <CheckCircle className="w-4 h-4 sm:w-5 sm:h-5" />
              </div>
              <div className="min-w-0">
                <h3 className="font-bold text-sm sm:text-base text-gray-900 truncate">Guest ID Form Adoption</h3>
                <p className="text-[11px] sm:text-xs text-gray-500">
                  {data.activeCheckinOwners} of {data.totalOwners} owners active
                </p>
              </div>
            </div>
            <div className="text-right shrink-0">
              <p className="text-xl sm:text-2xl font-black text-green-600 tabular-nums">
                {data.totalCheckins.toLocaleString('en-IN')}
              </p>
              <p className="text-[9px] sm:text-[10px] uppercase font-black text-gray-400 tracking-tighter">
                Total Check-ins
              </p>
            </div>
          </div>

          <div className="px-3.5 sm:px-4 py-2.5 border-b border-gray-100 bg-white">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={checkinSearch}
                onChange={(e) => setCheckinSearch(e.target.value)}
                placeholder="Search owner name or email..."
                className="w-full pl-8 pr-3 py-2 sm:py-1.5 text-xs bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-500/20 focus:border-green-400"
              />
            </div>
          </div>

          {/* Desktop Table */}
          <div className="hidden sm:block max-h-[400px] overflow-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-gray-50/90 text-[10px] font-black uppercase text-gray-400 tracking-widest sticky top-0 backdrop-blur-sm z-10">
                <tr>
                  <th className="px-6 py-3">Owner</th>
                  <th className="px-6 py-3 text-center">Volume</th>
                  <th className="px-6 py-3 text-right">Last Used</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {filteredCheckins.map((item) => (
                  <tr key={item.owner_id} className="hover:bg-gray-50/50 transition-colors">
                    <td className="px-6 py-4">
                      <div className="flex flex-col">
                        <span className="font-bold text-gray-900">{item.owner_name}</span>
                        {item.owner_email && (
                          <span className="text-[10px] text-green-600 font-medium select-all">
                            {item.owner_email}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-4 text-center">
                      {item.total_checkins > 0 ? (
                        <span className="px-2 py-1 bg-green-50 text-green-600 rounded-md font-black text-xs">
                          {item.total_checkins}
                        </span>
                      ) : (
                        <span className="text-[10px] font-bold text-gray-300 uppercase tracking-tighter">
                          Never Used
                        </span>
                      )}
                    </td>
                    <td className="px-6 py-4 text-right text-xs text-gray-500 whitespace-nowrap">
                      {formatLastUsed(item.last_activity)}
                    </td>
                  </tr>
                ))}
                {filteredCheckins.length === 0 && (
                  <tr>
                    <td colSpan={3} className="px-6 py-10 text-center text-xs text-gray-400">
                      No matching owners found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Mobile Compact List */}
          <div className="sm:hidden max-h-[340px] overflow-y-auto divide-y divide-gray-100">
            {filteredCheckins.map((item) => (
              <div key={item.owner_id} className="px-3.5 py-3 flex items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-xs text-gray-900 truncate">{item.owner_name}</p>
                  {item.owner_email && (
                    <p className="text-[10px] text-green-600 font-medium truncate">{item.owner_email}</p>
                  )}
                </div>
                <div className="shrink-0 text-right flex flex-col items-end gap-0.5">
                  {item.total_checkins > 0 ? (
                    <span className="px-2 py-0.5 bg-green-50 text-green-600 rounded-md font-black text-xs tabular-nums">
                      {item.total_checkins}
                    </span>
                  ) : (
                    <span className="text-[9px] font-bold text-gray-300 uppercase">
                      Never Used
                    </span>
                  )}
                  <span className="text-[10px] text-gray-400 whitespace-nowrap">
                    {formatLastUsed(item.last_activity)}
                  </span>
                </div>
              </div>
            ))}
            {filteredCheckins.length === 0 && (
              <div className="px-4 py-8 text-center text-xs text-gray-400">
                No matching owners found.
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
