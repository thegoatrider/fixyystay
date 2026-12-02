'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { headers } from 'next/headers'
import { createClient } from '@/utils/supabase/server'
import { createAdminClient, findAuthUserByEmail } from '@/utils/supabase/admin'
import { isSuperAdminUser, getEffectiveUserRole } from '@/utils/supabase/auth-roles'

async function getAbsoluteOrigin() {
  const reqHeaders = await headers()
  let origin = reqHeaders.get('origin')
  if (!origin) {
    const forwardedHost = reqHeaders.get('x-forwarded-host')
    const host = forwardedHost || reqHeaders.get('host') || 'www.fixystays.com'
    const forwardedProto = reqHeaders.get('x-forwarded-proto')
    const isLocal = 
      host.includes('localhost') || 
      host.includes('127.0.0.1') || 
      host.includes('10.0.2.2') || 
      host.includes(':') ||
      host.startsWith('192.168.') || 
      host.startsWith('10.') || 
      host.startsWith('172.')
    const protocol = forwardedProto || (isLocal ? 'http' : 'https')
    origin = `${protocol}://${host}`
  }
  return origin
}

export async function login(formData: FormData) {
  const supabase = await createClient()

  const email = formData.get('email') as string
  const password = formData.get('password') as string

  let { error } = await supabase.auth.signInWithPassword({
    email,
    password,
  })

  // If Supabase blocked login due to unconfirmed email, auto-confirm it via admin and retry
  if (error && error.message?.toLowerCase().includes('email not confirmed')) {
    const supabaseAdmin = createAdminClient()
    const targetUser = await findAuthUserByEmail(supabaseAdmin, email)
    if (targetUser) {
      await supabaseAdmin.auth.admin.updateUserById(targetUser.id, { email_confirm: true })
      const retry = await supabase.auth.signInWithPassword({ email, password })
      error = retry.error
    }
  }

  const next = formData.get('next') as string || '/'
  const roleParam = (formData.get('role') as string) || ''

  if (error) {
    const roleQuery = roleParam ? `&role=${encodeURIComponent(roleParam)}` : ''
    redirect(`/login?message=Could not authenticate user${roleQuery}&next=${encodeURIComponent(next)}`)
  }

  // Robustness: Verify and sync role metadata on login
  const { data: { user } } = await supabase.auth.getUser()
  if (user) {
    const normalizedEmail = user.email ? user.email.toLowerCase() : ''
    let { data: owner } = await supabase.from('owners').select('id, user_id').eq('email', normalizedEmail).maybeSingle()
    if (!owner) {
      const { data: ownerByUserId } = await supabase.from('owners').select('id, user_id').eq('user_id', user.id).maybeSingle()
      if (ownerByUserId) owner = ownerByUserId
    }
    const { data: influencer } = await supabase.from('influencers').select('id, user_id').eq('email', normalizedEmail).maybeSingle()

    if (owner && owner.user_id !== user.id) {
      const { error: updateErr } = await supabase.from('owners').update({ user_id: user.id }).eq('id', owner.id)
      if (updateErr) {
        console.warn('Could not sync owner user_id on login:', updateErr.message)
      }
    }
    if (influencer && influencer.user_id !== user.id) {
      await supabase.from('influencers').update({ user_id: user.id }).eq('id', influencer.id)
    }

    const isSuperAdmin = isSuperAdminUser(user)
    let role = isSuperAdmin ? 'admin' : getEffectiveUserRole(user)

    // Detect if this is a police account (explicit role or police official email)
    const isPolice = role === 'police' || 
                     normalizedEmail.includes('police') || 
                     user.user_metadata?.role === 'police' || 
                     user.app_metadata?.role === 'police'

    if (isPolice && !isSuperAdmin) {
      role = 'police'
      // Ensure backend role synchronization across both user_metadata AND app_metadata (so RLS policies match)
      if (user.user_metadata?.role !== 'police' || user.app_metadata?.role !== 'police') {
        const supabaseAdmin = createAdminClient()
        await supabaseAdmin.auth.admin.updateUserById(user.id, {
          user_metadata: { ...user.user_metadata, role: 'police' },
          app_metadata: { ...user.app_metadata, role: 'police' }
        })
      }
    } else if (!isSuperAdmin && role !== 'police' && role !== 'autowala' && role !== 'agent') {
      if (!role || role === 'guest' || (owner && role !== 'owner') || (influencer && role !== 'influencer')) {
        role = owner ? 'owner' : (influencer ? 'influencer' : 'guest')
        await supabase.auth.updateUser({
          data: { role }
        })
      }
    }
    
    // If they are logging in without a 'next' param, redirect them to their dashboard
    if (next === '/' || next === '/guest' || (role === 'police' && (next === '/' || next === '/dashboard/police'))) {
      if (isSuperAdmin || role === 'admin') return redirect('/dashboard/admin')
      if (role === 'police') return redirect('/dashboard/police')
      if (role === 'owner') {
        return redirect('/dashboard/owner')
      }
      if (role === 'influencer') return redirect('/dashboard/influencer')
      if (role === 'autowala' || role === 'agent') return redirect('/dashboard/agent')
      if (role === 'police') return redirect('/dashboard/police')
    }
  }

  revalidatePath('/', 'layout')
  redirect(next)
}

export async function signup(formData: FormData) {
  const supabase = await createClient()

  const email = formData.get('email') as string
  const password = formData.get('password') as string
  const name = formData.get('name') as string
  const role = formData.get('role') as string // 'guest' | 'owner' | 'influencer'
  const next = formData.get('next') as string || '/'

  if (!email || !password || !name || !role) {
    redirect(`/signup?message=All fields are required&next=${encodeURIComponent(next)}`)
  }

  const normalizedEmail = email.toLowerCase()

  // Prevent users from signing up as admin
  const allowedRoles = ['guest', 'owner', 'influencer']
  if (!allowedRoles.includes(role)) {
    redirect(`/signup?message=Invalid role specified&next=${encodeURIComponent(next)}`)
  }

  // 1. Sign up user and store role in user_metadata
  const origin = await getAbsoluteOrigin()
  const { data: authData, error: authError } = await supabase.auth.signUp({
    email: normalizedEmail,
    password,
    options: {
      data: {
        name,
        role,
      },
      emailRedirectTo: `${origin}/auth/callback`,
    },
  })

  if (authError || !authData.user) {
    redirect(`/signup?message=${authError?.message || 'Failed to sign up'}&next=${encodeURIComponent(next)}`)
  }

  const userId = authData.user.id

  const supabaseAdmin = createAdminClient()

  // 2. Insert into respective tables based on role
  if (role === 'owner') {
    const { error: dbError } = await supabaseAdmin.from('owners').insert([
      {
        user_id: userId,
        name,
        email: normalizedEmail,
      },
    ])
    if (dbError) {
      console.error('Failed to create owner record:', dbError)
    }
  } else if (role === 'influencer') {
    const { error: dbError } = await supabaseAdmin.from('influencers').insert([
      {
        id: userId,
        user_id: userId,
        name,
        email: normalizedEmail,
      },
    ])
    if (dbError) {
      console.error('Failed to create influencer record:', dbError)
    }
  }

  revalidatePath('/', 'layout')

  // Immediately sign the user in — don't rely on authData.session (unreliable even with email confirm off)
  const { error: signInError } = await supabase.auth.signInWithPassword({ email, password })

  if (signInError) {
    // Account created but auto-login failed — send to login with a helpful message
    redirect(`/login?message=Account created! Please log in.&role=${role}&next=${encodeURIComponent(next)}`)
  }

  revalidatePath('/', 'layout')

  // Redirect to role-specific dashboard
  if (next && next !== '/') {
    redirect(next)
  } else if (role === 'owner') {
    redirect('/onboarding?step=payment')
  } else if (role === 'influencer') {
    redirect('/dashboard/influencer')
  } else {
    redirect('/')
  }
}

export async function signInWithGoogle() {
  const supabase = await createClient()
  const origin = await getAbsoluteOrigin()
  const reqHeaders = await headers()
  const userAgent = reqHeaders.get('user-agent') || ''
  const cookieHeader = reqHeaders.get('cookie') || ''

  const isApp = 
    cookieHeader.includes('is_native_app=true') || 
    userAgent.includes('FixyStaysApp') || 
    userAgent.includes('Capacitor') || 
    userAgent.includes('; wv)') ||
    userAgent.includes('WebView')

  const redirectUrl = isApp 
    ? `${origin}/auth/callback?next=/&source=app`
    : `${origin}/auth/callback?next=/`

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: redirectUrl,
    },
  })

  if (error) {
    console.error('Google sign in error:', error)
    return redirect(`/login?message=${encodeURIComponent(error.message)}`)
  }

  if (data.url) {
    redirect(data.url)
  }
}

export async function resetPassword(formData: FormData) {
  const supabase = await createClient()
  const rawEmail = (formData.get('email') as string) || ''
  const email = rawEmail.trim().toLowerCase()
  const role = ((formData.get('role') as string) || '').trim()
  const roleQuery = role ? `&role=${encodeURIComponent(role)}` : ''
  const origin = await getAbsoluteOrigin()

  if (!email) {
    redirect(`/forgot-password?message=${encodeURIComponent('Please enter your email to reset password')}${roleQuery}`)
  }

  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${origin}/auth/callback?next=/reset-password`,
  })

  if (error) {
    redirect(`/forgot-password?message=${encodeURIComponent(error.message)}${roleQuery}`)
  }

  redirect(`/forgot-password?message=${encodeURIComponent('Check your email for a password reset link')}${roleQuery}`)
}

export async function requestPasswordReset(formData: FormData): Promise<{
  success?: boolean
  error?: string
  email?: string
}> {
  const rawEmail = (formData.get('email') as string) || ''
  const email = rawEmail.trim().toLowerCase()

  if (!email || !email.includes('@')) {
    return { error: 'Please enter a valid email address.' }
  }

  const supabase = await createClient()
  const origin = await getAbsoluteOrigin()

  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${origin}/auth/callback?next=/reset-password`,
  })

  if (error) {
    return { error: error.message }
  }

  return { success: true, email }
}

export async function completePasswordReset(formData: FormData): Promise<{
  success?: boolean
  error?: string
  redirectTo?: string
}> {
  const password = (formData.get('password') as string) || ''
  const confirmPassword = (formData.get('confirmPassword') as string) || ''

  if (!password || password.length < 6) {
    return { error: 'Password must be at least 6 characters long.' }
  }

  if (password !== confirmPassword) {
    return { error: 'Passwords do not match.' }
  }

  const supabase = await createClient()
  const { data: { user }, error: userError } = await supabase.auth.getUser()

  if (userError || !user) {
    return { error: 'Your reset session has expired. Please request a new password reset link.' }
  }

  const { error } = await supabase.auth.updateUser({ password })

  if (error) {
    return { error: error.message }
  }

  // Ensure owner/influencer linkage and role are synced before redirecting
  const normalizedEmail = user.email ? user.email.toLowerCase().trim() : ''
  const isSuperAdmin = isSuperAdminUser(user)
  let role = isSuperAdmin ? 'admin' : getEffectiveUserRole(user)

  if (!isSuperAdmin && normalizedEmail) {
    const supabaseAdmin = createAdminClient()
    const { data: owner } = await supabaseAdmin
      .from('owners')
      .select('id, user_id')
      .ilike('email', normalizedEmail)
      .maybeSingle()

    if (owner) {
      role = 'owner'
      if (owner.user_id !== user.id) {
        await supabaseAdmin.from('owners').update({ user_id: user.id }).eq('id', owner.id)
      }
      if (user.user_metadata?.role !== 'owner') {
        await supabase.auth.updateUser({
          data: { role: 'owner' },
        })
      }
    }
  }

  let redirectTo = '/'
  if (isSuperAdmin || role === 'admin') redirectTo = '/dashboard/admin'
  else if (role === 'police') redirectTo = '/dashboard/police'
  else if (role === 'owner') redirectTo = '/dashboard/owner'
  else if (role === 'influencer') redirectTo = '/dashboard/influencer'
  else if (role === 'autowala' || role === 'agent') redirectTo = '/dashboard/agent'

  revalidatePath('/', 'layout')
  return { success: true, redirectTo }
}
