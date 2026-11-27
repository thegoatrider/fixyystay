import 'server-only'
import { createAdminClient } from '@/utils/supabase/admin'

export interface OwnerLeadUsageRow {
  owner_id: string
  owner_name: string
  owner_email: string
  total_leads: number
  last_activity: string | null
}

export interface OwnerCheckinUsageRow {
  owner_id: string
  owner_name: string
  owner_email: string
  total_checkins: number
  last_activity: string | null
}

export interface AdminFeatureAdoptionData {
  leadUsage: OwnerLeadUsageRow[]
  checkinUsage: OwnerCheckinUsageRow[]
  totalOwners: number
  activeLeadOwners: number
  activeCheckinOwners: number
  totalLeads: number
  totalCheckins: number
  unattributedCheckins: number
  fetchedAt: string
}

async function fetchAllRows<T>(
  queryBuilder: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: any }>,
  pageSize = 1000,
  maxPages = 200
): Promise<T[]> {
  const results: T[] = []
  let page = 0
  while (page < maxPages) {
    const from = page * pageSize
    const to = from + pageSize - 1
    const { data, error } = await queryBuilder(from, to)
    if (error) {
      throw error
    }
    if (!data || data.length === 0) break
    results.push(...data)
    if (data.length < pageSize) break
    page++
  }
  return results
}

function sortUsageDesc<T extends { last_activity: string | null; owner_name: string }>(
  rows: T[],
  getCount: (r: T) => number
): T[] {
  return rows.sort((a, b) => {
    const diff = getCount(b) - getCount(a)
    if (diff !== 0) return diff
    const aTime = a.last_activity ? new Date(a.last_activity).getTime() : 0
    const bTime = b.last_activity ? new Date(b.last_activity).getTime() : 0
    if (bTime !== aTime) return bTime - aTime
    return (a.owner_name || '').localeCompare(b.owner_name || '')
  })
}

/**
 * Fetches live, uncached, complete feature adoption metrics (Check-ins & Leads)
 * across ALL owners using the Supabase service-role admin client.
 *
 * 1. Fast path: calls `get_admin_feature_adoption()` Postgres RPC if installed.
 * 2. Fallback: queries `owners`, `properties`, `guest_checkins`, and `leads`
 *    directly with full pagination (>1000 rows), resolving owner attribution via
 *    `properties.owner_id` with fallback to `row.owner_id` so check-ins are never
 *    dropped due to null/stale owner_id, RLS policies, or 50/1000-row caps.
 */
export async function getAdminFeatureAdoption(): Promise<AdminFeatureAdoptionData> {
  const supabaseAdmin = createAdminClient()
  const fetchedAt = new Date().toISOString()

  // 1. Fast SQL RPC path (single query, zero row-limit issues, sub-10ms)
  try {
    const { data: rpcData, error: rpcError } = await supabaseAdmin.rpc('get_admin_feature_adoption')
    if (!rpcError && rpcData && Array.isArray(rpcData.checkinUsage) && Array.isArray(rpcData.leadUsage)) {
      const leadUsage: OwnerLeadUsageRow[] = sortUsageDesc(
        rpcData.leadUsage.map((r: any) => ({
          owner_id: String(r.owner_id),
          owner_name: r.owner_name || 'Unnamed Owner',
          owner_email: r.owner_email || '',
          total_leads: Number(r.total_leads || 0),
          last_activity: r.last_activity || null,
        })),
        (r) => r.total_leads
      )

      const checkinUsage: OwnerCheckinUsageRow[] = sortUsageDesc(
        rpcData.checkinUsage.map((r: any) => ({
          owner_id: String(r.owner_id),
          owner_name: r.owner_name || 'Unnamed Owner',
          owner_email: r.owner_email || '',
          total_checkins: Number(r.total_checkins || 0),
          last_activity: r.last_activity || null,
        })),
        (r) => r.total_checkins
      )

      const attributedCheckins = checkinUsage.reduce((sum, r) => sum + r.total_checkins, 0)
      const totalCheckins = Math.max(Number(rpcData.totalCheckins ?? attributedCheckins), attributedCheckins)
      const attributedLeads = leadUsage.reduce((sum, r) => sum + r.total_leads, 0)
      const totalLeads = Math.max(Number(rpcData.totalLeads ?? attributedLeads), attributedLeads)

      return {
        leadUsage,
        checkinUsage,
        totalOwners: checkinUsage.length,
        activeLeadOwners: leadUsage.filter((r) => r.total_leads > 0).length,
        activeCheckinOwners: checkinUsage.filter((r) => r.total_checkins > 0).length,
        totalLeads,
        totalCheckins,
        unattributedCheckins: Math.max(0, totalCheckins - attributedCheckins),
        fetchedAt,
      }
    }
  } catch {
    // RPC not deployed yet — seamlessly fall back to direct paginated aggregation
  }

  // 2. Direct paginated ground-truth aggregation from source tables (always live, bypasses RLS & views)
  const [owners, properties, checkins, leads] = await Promise.all([
    fetchAllRows<{ id: string; name: string | null; email: string | null }>((from, to) =>
      supabaseAdmin
        .from('owners')
        .select('id, name, email')
        .order('id', { ascending: true })
        .range(from, to)
    ),
    fetchAllRows<{ id: string; owner_id: string | null }>((from, to) =>
      supabaseAdmin
        .from('properties')
        .select('id, owner_id')
        .order('id', { ascending: true })
        .range(from, to)
    ),
    fetchAllRows<{ id: string; owner_id: string | null; property_id: string | null; created_at: string | null }>((from, to) =>
      supabaseAdmin
        .from('guest_checkins')
        .select('id, owner_id, property_id, created_at')
        .order('id', { ascending: true })
        .range(from, to)
    ),
    fetchAllRows<{ id: string; owner_id: string | null; property_id: string | null; created_at: string | null }>((from, to) =>
      supabaseAdmin
        .from('leads')
        .select('id, owner_id, property_id, created_at')
        .order('id', { ascending: true })
        .range(from, to)
    ),
  ])

  const ownerIdsSet = new Set<string>(owners.map((o) => o.id))
  const propOwnerMap = new Map<string, string>()
  for (const p of properties) {
    if (p.id && p.owner_id) {
      propOwnerMap.set(p.id, p.owner_id)
    }
  }

  const checkinStats = new Map<string, { count: number; lastActivity: string | null }>()
  const leadStats = new Map<string, { count: number; lastActivity: string | null }>()
  for (const o of owners) {
    checkinStats.set(o.id, { count: 0, lastActivity: null })
    leadStats.set(o.id, { count: 0, lastActivity: null })
  }

  let unattributedCheckins = 0
  for (const gc of checkins) {
    const propOwner = gc.property_id ? propOwnerMap.get(gc.property_id) : null
    const resolvedOwnerId =
      (propOwner && ownerIdsSet.has(propOwner) ? propOwner : null) ||
      (gc.owner_id && ownerIdsSet.has(gc.owner_id) ? gc.owner_id : null)

    if (!resolvedOwnerId) {
      unattributedCheckins++
      continue
    }

    const entry = checkinStats.get(resolvedOwnerId)!
    entry.count += 1
    if (gc.created_at && (!entry.lastActivity || gc.created_at > entry.lastActivity)) {
      entry.lastActivity = gc.created_at
    }
  }

  for (const lead of leads) {
    const propOwner = lead.property_id ? propOwnerMap.get(lead.property_id) : null
    const resolvedOwnerId =
      (propOwner && ownerIdsSet.has(propOwner) ? propOwner : null) ||
      (lead.owner_id && ownerIdsSet.has(lead.owner_id) ? lead.owner_id : null)

    if (!resolvedOwnerId) continue

    const entry = leadStats.get(resolvedOwnerId)!
    entry.count += 1
    if (lead.created_at && (!entry.lastActivity || lead.created_at > entry.lastActivity)) {
      entry.lastActivity = lead.created_at
    }
  }

  const checkinUsage: OwnerCheckinUsageRow[] = sortUsageDesc(
    owners.map((o) => {
      const stat = checkinStats.get(o.id) || { count: 0, lastActivity: null }
      return {
        owner_id: o.id,
        owner_name: o.name || 'Unnamed Owner',
        owner_email: o.email || '',
        total_checkins: stat.count,
        last_activity: stat.lastActivity,
      }
    }),
    (r) => r.total_checkins
  )

  const leadUsage: OwnerLeadUsageRow[] = sortUsageDesc(
    owners.map((o) => {
      const stat = leadStats.get(o.id) || { count: 0, lastActivity: null }
      return {
        owner_id: o.id,
        owner_name: o.name || 'Unnamed Owner',
        owner_email: o.email || '',
        total_leads: stat.count,
        last_activity: stat.lastActivity,
      }
    }),
    (r) => r.total_leads
  )

  return {
    leadUsage,
    checkinUsage,
    totalOwners: owners.length,
    activeLeadOwners: leadUsage.filter((r) => r.total_leads > 0).length,
    activeCheckinOwners: checkinUsage.filter((r) => r.total_checkins > 0).length,
    totalLeads: leads.length,
    totalCheckins: checkins.length,
    unattributedCheckins,
    fetchedAt,
  }
}
