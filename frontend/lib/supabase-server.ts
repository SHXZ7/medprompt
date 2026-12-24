import "server-only"
import { createServerClient } from "@supabase/ssr"
import { cookies } from "next/headers"
import { NextRequest } from "next/server"

export function supabaseConfigured() {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)
}

export async function supabaseServer() {
  if (!supabaseConfigured()) throw new Error("Supabase is not connected yet.")
  const store = await cookies()
  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (updates) => {
        updates.forEach(({ name, value, options }) => {
          store.set(name, value, {
            ...options,
            httpOnly: true,
            sameSite: "lax",
            secure: process.env.NODE_ENV === "production",
            path: "/",
          })
        })
      },
    },
  })
}

// An HTTPS reverse proxy can forward to a loopback HTTP listener. Only trust
// the origin explicitly configured by the operator for this deployment.
export function siteOrigin(request: NextRequest) {
  const configured = process.env.MEDPROMPT_PUBLIC_ORIGIN
  if (!configured) return request.nextUrl.origin
  const url = new URL(configured)
  if (url.protocol !== "https:" || url.origin !== configured) throw new Error("Invalid public origin")
  return url.origin
}

export function sameOrigin(request: NextRequest) {
  return request.headers.get("origin") === siteOrigin(request)
}

export function publicUser(user: { id: string; email?: string; user_metadata: Record<string, unknown> }) {
  const name =
    typeof user.user_metadata.name === "string" ? user.user_metadata.name : user.email?.split("@")[0] || "there"
  const exampleEmail = process.env.MEDPROMPT_EXAMPLE_EMAIL?.trim().toLowerCase()
  return { id: user.id, email: user.email || "", name,
    ...(process.env.GEMINI_API_KEY?.trim() ? { geminiVoice: true } : {}),
    ...(exampleEmail && user.email?.toLowerCase() === exampleEmail ? { exampleReadings: true } : {}),
  }
}
