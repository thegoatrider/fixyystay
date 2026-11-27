import { NextResponse } from 'next/server'
import { createClient } from '@/utils/supabase/server'
import { isSuperAdminUser } from '@/utils/supabase/auth-roles'
import { getAdminFeatureAdoption } from '@/lib/admin-feature-adoption'

export const dynamic = 'force-dynamic'
export const revalidate = 0

export async function GET() {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user || !isSuperAdminUser(user)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 403 })
    }

    const data = await getAdminFeatureAdoption()

    return NextResponse.json(data, {
      headers: {
        'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
        Pragma: 'no-cache',
      },
    })
  } catch (err: any) {
    console.error('[ADMIN-FEATURE-ADOPTION] Failed to fetch live metrics:', err)
    return NextResponse.json(
      { error: err?.message || 'Failed to fetch live feature adoption metrics' },
      { status: 500 }
    )
  }
}
