import { NextRequest, NextResponse } from "next/server"
import { sameOrigin, supabaseServer } from "@/lib/supabase-server"
import { validReading } from "@/lib/readings"

export const dynamic = "force-dynamic"
const fields = "id,metric,measured_at,value,diastolic,context"
const reply = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } })
const unavailable = () => reply({ detail: "Saved history is unavailable. Please try again." }, 503)

async function readings(request: NextRequest) {
  const method = request.method
  if (method !== "GET" && !sameOrigin(request)) return reply({ detail: "Invalid origin." }, 403)
  try {
    const db = await supabaseServer()
    const { data: { user }, error } = await db.auth.getUser()
    if (error?.status && error.status >= 500) return unavailable()
    if (!user) return reply({ detail: "Sign in again." }, 401)
    const table = () => db.from("health_readings")
    if (method === "GET") {
      const rows = []
      for (;;) {
        const { data, error, count } = await table().select(fields, { count: "exact" }).eq("user_id", user.id)
          .order("measured_at", { ascending: false }).order("metric").range(rows.length, rows.length + 999)
        if (error || !data || count === null) return unavailable()
        rows.push(...data)
        if (rows.length >= count || !data.length) return reply(rows)
      }
    }
    const body = await request.json().catch(() => null)
    if (!body || (method !== "POST" && !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(body.id))) return reply({ detail: "Invalid reading." }, 400)
    if (method === "DELETE") {
      const { data, error } = await table().delete().eq("user_id", user.id).eq("id", body.id).select("id").maybeSingle()
      if (error) return unavailable()
      return data ? reply(data) : reply({ detail: "Reading no longer exists." }, 404)
    }
    const { metric, measured_at, value, diastolic, context } = body
    const values = { measured_at, value, diastolic, context }
    if (!validReading({ metric, ...values })) return reply({ detail: "Check the date and values." }, 400)
    const query = method === "POST" ? table().insert({ metric, ...values }) :
      table().update(values).eq("id", body.id).eq("user_id", user.id).eq("metric", metric)
    const result = await query.select(fields).maybeSingle()
    if (result.error?.code === "23505") return reply({ detail: "A reading already exists at this time. Edit it or choose another time." }, 409)
    if (result.error) return unavailable()
    return result.data ? reply(result.data) : reply({ detail: "Reading no longer exists." }, 404)
  } catch { return unavailable() }
}

export { readings as GET, readings as POST, readings as PATCH, readings as DELETE }
