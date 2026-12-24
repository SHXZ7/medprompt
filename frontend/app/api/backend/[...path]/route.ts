import { NextRequest, NextResponse } from "next/server"
import { sameOrigin, supabaseConfigured, supabaseServer } from "@/lib/supabase-server"

export const dynamic = "force-dynamic"

async function proxy(request: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  if (request.method !== "GET" && !sameOrigin(request))
    return NextResponse.json({ detail: "This request origin is not allowed." }, { status: 403 })
  const { path } = await context.params
  if (
    !path.length ||
    !["ml", "openrouter", "groq", "api"].includes(path[0]) ||
    path.some((segment) => !/^[a-zA-Z0-9_-]+$/.test(segment))
  )
    return NextResponse.json({ detail: "Not found." }, { status: 404 })
  if (!supabaseConfigured()) return NextResponse.json({ detail: "Supabase is not connected yet." }, { status: 503 })
  try {
    const supabase = await supabaseServer()
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser()
    if (error?.status && error.status >= 500)
      return NextResponse.json({ detail: "Authentication is temporarily unavailable." }, { status: 503 })
    if (!user || error) return NextResponse.json({ detail: "Please sign in to continue." }, { status: 401 })
    const {
      data: { session },
    } = await supabase.auth.getSession()
    if (!session) return NextResponse.json({ detail: "Please sign in again." }, { status: 401 })
    const base = (process.env.MEDPROMPT_API_URL || process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8001").replace(
      /\/$/,
      "",
    )
    const headers = new Headers({ Authorization: `Bearer ${session.access_token}` })
    const contentType = request.headers.get("content-type")
    if (contentType) headers.set("Content-Type", contentType)
    const body = request.method === "GET" ? undefined : await request.arrayBuffer()
    // Bound upload sizes before forwarding them to OCR/PDF processing.
    if (body && body.byteLength > 10 * 1024 * 1024)
      return NextResponse.json({ detail: "Files must be smaller than 10 MB." }, { status: 413 })
    const upstream = await fetch(`${base}/${path.join("/")}${request.nextUrl.search}`, {
      method: request.method,
      headers,
      body,
      cache: "no-store",
      signal: AbortSignal.timeout(180000),
    })
    return new NextResponse(upstream.body, {
      status: upstream.status,
      headers: {
        "Content-Type": upstream.headers.get("content-type") || "application/json",
        "Cache-Control": "no-store",
      },
    })
  } catch {
    return NextResponse.json(
      { detail: "The backend is unavailable. Make sure it is running and try again." },
      { status: 503 },
    )
  }
}

export { proxy as GET, proxy as POST }
