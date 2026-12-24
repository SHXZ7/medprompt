import { NextRequest, NextResponse } from "next/server"
import { publicUser, sameOrigin, supabaseConfigured, siteOrigin, supabaseServer } from "@/lib/supabase-server"

export const dynamic = "force-dynamic"
const json = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } })
const safeNext = (value: unknown) =>
  typeof value === "string" && /^\/(dashboard|assessment|ai-chat|documents|visualization)$/.test(value)
    ? value
    : "/dashboard"

export async function GET(_request: NextRequest, context: { params: Promise<{ action: string }> }) {
  if ((await context.params).action !== "me") return json({ detail: "Not found." }, 404)
  if (!supabaseConfigured()) return json({ detail: "Supabase is not connected yet." }, 503)
  try {
    const supabase = await supabaseServer()
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser()
    if (error && error.status && error.status >= 500)
      return json({ detail: "Authentication is temporarily unavailable." }, 503)
    if (!user || error) return json({ detail: "Please sign in to continue." }, 401)
    return json({ user: publicUser(user) })
  } catch {
    return json({ detail: "Unable to connect to authentication. Please try again." }, 503)
  }
}

export async function POST(request: NextRequest, context: { params: Promise<{ action: string }> }) {
  if (!sameOrigin(request)) return json({ detail: "This request origin is not allowed." }, 403)
  const { action } = await context.params
  if (!["signup", "signin", "signout", "recover", "password"].includes(action))
    return json({ detail: "Not found." }, 404)
  if (!supabaseConfigured()) return json({ detail: "Supabase is not connected yet." }, 503)
  try {
    const supabase = await supabaseServer()
    if (action === "signout") {
      const { error } = await supabase.auth.signOut({ scope: "local" })
      if (error) return json({ detail: "Unable to sign out. Please try again." }, 503)
      return new NextResponse(null, { status: 204, headers: { "Cache-Control": "no-store" } })
    }
    let data
    try {
      data = await request.json()
    } catch {
      return json({ detail: "Enter valid account details." }, 400)
    }
    if (!data || typeof data !== "object" || Array.isArray(data))
      return json({ detail: "Enter valid account details." }, 400)
    const email = typeof data.email === "string" ? data.email.trim().toLowerCase() : ""
    const password = typeof data.password === "string" ? data.password : ""

    if (action === "password") {
      if (password.length < 12 || password.length > 128)
        return json({ detail: "Choose a password with 12–128 characters." }, 422)
      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (!user) return json({ detail: "Your recovery link expired. Request a new one." }, 401)
      const { error } = await supabase.auth.updateUser({ password })
      if (error) return json({ detail: error.message }, error.status === 429 ? 429 : 400)
      await supabase.auth.signOut({ scope: "local" })
      return json({ updated: true })
    }
    if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      return json({ detail: "Enter a valid email address." }, 422)
    if (action === "recover") {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${siteOrigin(request)}/auth/callback?next=/reset-password`,
      })
      if (error)
        return json(
          {
            detail:
              error.status === 429
                ? "Please wait before requesting another recovery email."
                : error.code === "email_address_not_authorized"
                  ? "Email delivery is not configured for this address. Contact the app owner to enable account emails."
                  : "Unable to send a recovery email. Please try again.",
          },
          error.status === 429 ? 429 : 503,
        )
      return json({ sent: true })
    }
    if (!password || password.length > 128) return json({ detail: "Enter your password (up to 128 characters)." }, 422)
    if (action === "signup") {
      const name = typeof data.name === "string" ? data.name.trim().replace(/\s+/g, " ") : ""
      if (name.length < 2 || name.length > 80) return json({ detail: "Your name must contain 2–80 characters." }, 422)
      if (password.length < 12) return json({ detail: "Choose a password with at least 12 characters." }, 422)
      const { data: result, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: { name },
          emailRedirectTo: `${siteOrigin(request)}/auth/callback?next=${encodeURIComponent(safeNext(data.next))}`,
        },
      })
      if (error)
        return json(
          {
            detail:
              error.code === "email_address_not_authorized"
                ? "Email delivery is not configured for this address. Contact the app owner to enable account emails."
                : error.message,
          },
          error.status === 429 ? 429 : 400,
        )
      if (!result.session) return json({ requiresConfirmation: true, email }, 201)
      return json({ user: publicUser(result.user!) }, 201)
    }
    const { data: result, error } = await supabase.auth.signInWithPassword({ email, password })
    if (error || !result.user)
      return json(
        {
          detail:
            error?.code === "email_not_confirmed"
              ? "Please confirm your email before signing in. Check your inbox for the confirmation link."
              : error?.status === 429
                ? "Too many attempts. Please wait and try again."
                : "Incorrect email or password.",
        },
        error?.status === 429 ? 429 : 401,
      )
    return json({ user: publicUser(result.user) })
  } catch {
    return json({ detail: "Unable to connect to authentication. Please try again." }, 503)
  }
}
