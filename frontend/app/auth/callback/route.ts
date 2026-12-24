import { NextRequest, NextResponse } from "next/server"
import { siteOrigin, supabaseServer } from "@/lib/supabase-server"

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code")
  const requestedNext = request.nextUrl.searchParams.get("next") || "/dashboard"
  const next = /^\/(dashboard|assessment|ai-chat|documents|visualization|reset-password)$/.test(requestedNext)
    ? requestedNext
    : "/dashboard"
  if (code) {
    try {
      const supabase = await supabaseServer()
      const { error } = await supabase.auth.exchangeCodeForSession(code)
      if (!error) return NextResponse.redirect(new URL(next, siteOrigin(request)))
    } catch {
      /* Show an actionable error without exposing provider internals. */
    }
  }
  return NextResponse.redirect(new URL("/signin?error=confirmation", siteOrigin(request)))
}
