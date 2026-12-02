import { NextResponse } from 'next/server'
import type { EmailOtpType } from '@supabase/supabase-js'
import { createClient } from '@/utils/supabase/server'
import { createAdminClient } from '@/utils/supabase/admin'

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url)
  const code = searchParams.get('code')
  const tokenHash = searchParams.get('token_hash')
  const type = searchParams.get('type') as EmailOtpType | null
  // Standardize default redirect to the home page (/) and guard against open redirects
  const rawNext = searchParams.get('next') ?? '/'
  const next = rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : '/'
  const source = searchParams.get('source')

  // 1. If request is from the app, return deep link HTML immediately WITHOUT consuming the auth code
  if (source === 'app' && code) {
    const webUrl = `${origin}${next}`
    const userAgent = request.headers.get('user-agent') || ''
    const isAndroid = userAgent.toLowerCase().includes('android')

    const appUrl = isAndroid
      ? `intent://auth/callback?code=${code}&next=${encodeURIComponent(next)}#Intent;scheme=com.fixystays.myapp;package=com.fixystays.myapp;S.browser_fallback_url=${encodeURIComponent(webUrl)};end`
      : `com.fixystays.myapp://auth/callback?code=${code}&next=${encodeURIComponent(next)}`

    return new NextResponse(
      `<!DOCTYPE html>
      <html>
        <head>
          <title>Redirecting to FixyStays...</title>
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <style>
            body {
              font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
              display: flex;
              flex-direction: column;
              align-items: center;
              justify-content: center;
              height: 100vh;
              margin: 0;
              background-color: #f9fafb;
              color: #111827;
              padding: 24px;
              box-sizing: border-box;
              text-align: center;
            }
            .card {
              background: white;
              padding: 36px 24px;
              border-radius: 20px;
              box-shadow: 0 10px 15px -3px rgba(0, 0, 0, 0.05), 0 4px 6px -2px rgba(0, 0, 0, 0.02), 0 0 0 1px rgba(0, 0, 0, 0.04);
              max-width: 420px;
              width: 100%;
            }
            .logo {
              font-size: 28px;
              font-weight: 900;
              color: #2563eb;
              letter-spacing: -0.025em;
              margin-bottom: 24px;
            }
            .loader {
              border: 3px solid #f3f3f3;
              border-top: 3px solid #2563eb;
              border-radius: 50%;
              width: 32px;
              height: 32px;
              animation: spin 0.8s linear infinite;
              margin: 24px auto;
            }
            @keyframes spin {
              0% { transform: rotate(0deg); }
              100% { transform: rotate(360deg); }
            }
            .title {
              font-size: 20px;
              font-weight: 700;
              margin: 0 0 8px 0;
            }
            .desc {
              color: #4b5563;
              font-size: 14px;
              line-height: 1.5;
              margin: 0 0 24px 0;
            }
            .btn {
              display: block;
              background-color: #2563eb;
              color: white;
              padding: 14px 24px;
              border-radius: 12px;
              text-decoration: none;
              font-weight: 700;
              font-size: 14px;
              box-shadow: 0 4px 6px -1px rgba(37, 99, 235, 0.12), 0 2px 4px -1px rgba(37, 99, 235, 0.08);
              transition: all 0.2s;
            }
            .btn:hover {
              background-color: #1d4ed8;
              transform: translateY(-1px);
            }
            .btn:active {
              transform: translateY(0);
            }
            .fallback {
              margin-top: 24px;
              padding-top: 20px;
              border-top: 1px solid #f3f3f4;
              font-size: 13px;
              color: #6b7280;
              font-weight: 500;
            }
            .fallback a {
              color: #2563eb;
              text-decoration: none;
              font-weight: 700;
            }
            .fallback a:hover {
              text-decoration: underline;
            }
          </style>
          <script>
            window.onload = function() {
              window.location.href = "${appUrl}";
            }
          </script>
        </head>
        <body>
          <div class="card">
            <div class="logo">FixyStays</div>
            <h3 class="title">Opening FixyStays...</h3>
            <div class="loader"></div>
            <p class="desc">We're redirecting you back to the mobile app to securely finalize your login.</p>
            <a href="${appUrl}" class="btn">Open Mobile App</a>
            <div class="fallback">
              Can't open the app? <a href="${webUrl}">Continue in browser</a>
            </div>
          </div>
        </body>
      </html>`,
      {
        headers: {
          'Content-Type': 'text/html',
        },
      }
    )
  }

  // 2. Otherwise, perform standard PKCE code exchange or OTP/recovery token_hash verification.
  if (code || (tokenHash && type)) {
    const supabase = await createClient()
    let user = null
    let sessionError = null

    if (code) {
      const { data, error } = await supabase.auth.exchangeCodeForSession(code)
      user = data?.user ?? null
      sessionError = error
    } else if (tokenHash && type) {
      const { data, error } = await supabase.auth.verifyOtp({
        type,
        token_hash: tokenHash,
      })
      user = data?.user ?? null
      sessionError = error
    }

    if (!sessionError && user) {
      // 1. Dynamic Role Detection (Highest Priority)
      const normalizedEmail = user.email ? user.email.toLowerCase().trim() : ''
      const supabaseAdmin = createAdminClient()
      const { data: owner } = await supabaseAdmin.from('owners').select('id, user_id').ilike('email', normalizedEmail).maybeSingle()
      const { data: influencer } = await supabaseAdmin.from('influencers').select('id, user_id').ilike('email', normalizedEmail).maybeSingle()

      if (owner && owner.user_id !== user.id) {
        const { error: linkErr } = await supabaseAdmin.from('owners').update({ user_id: user.id }).eq('id', owner.id)
        if (linkErr) {
          console.warn('Error linking owner user_id in auth callback:', linkErr.message)
        }
      }
      if (influencer && influencer.user_id !== user.id) {
        await supabaseAdmin.from('influencers').update({ user_id: user.id }).eq('id', influencer.id)
      }

      let role = user.user_metadata?.role
      
      if (!role || (owner && role !== 'owner') || (influencer && role !== 'influencer' && role !== 'owner')) {
        role = owner ? 'owner' : (influencer ? 'influencer' : 'guest')
        
        await supabaseAdmin.auth.admin.updateUserById(user.id, {
          user_metadata: { ...user.user_metadata, role }
        })
      }

      // 2. Redirect to /reset-password for recovery links, or role dashboard if next is still home
      let finalNext = next
      if (type === 'recovery' && finalNext === '/') {
        finalNext = '/reset-password'
      } else if (finalNext === '/') {
        if (role === 'owner') finalNext = '/dashboard/owner'
        else if (role === 'influencer') finalNext = '/dashboard/influencer'
      }

      return NextResponse.redirect(`${origin}${finalNext}`)
    }
  }

  if (type === 'recovery' || next.startsWith('/reset-password')) {
    return NextResponse.redirect(`${origin}/auth/auth-code-error?type=recovery`)
  }

  return NextResponse.redirect(`${origin}/auth/auth-code-error`)
}
