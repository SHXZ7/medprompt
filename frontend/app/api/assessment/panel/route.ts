import { NextRequest, NextResponse } from "next/server"
import { sameOrigin, supabaseServer } from "@/lib/supabase-server"
import { panelLabels, panelTests } from "@/lib/panels"
import { goals, modelRows, reportGuide, type Line } from "@/lib/report-guide"

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return new Response(null, { status: 403 })
  if (Number(request.headers.get("content-length")) > 1024) return new Response(null, { status: 413 })
  const db = await supabaseServer()
  const { data, error } = await db.auth.getUser()
  if (!data.user || error) return new Response(null, { status: 401 })
  const rows = (await request.json().catch(() => null))?.rows
  if (!Array.isArray(rows) || !rows.length || rows.length > 5 ||
    rows.some(r => !Array.isArray(r) || r.length !== 2 || !panelTests.includes(r[0]) || !panelLabels.includes(r[1])) ||
    new Set(rows.map(r => r[0])).size !== rows.length) return new Response(null, { status: 400 })
  try {
    const res = await fetch("http://127.0.0.1:8013/panel", {
      method: "POST", cache: "no-store", headers: { "Content-Type": "application/json" },
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(90000)]), body: JSON.stringify({ rows }),
    })
    if (res.ok) return NextResponse.json(await res.json(), { headers: { "Cache-Control": "private, no-store" } })
  } catch { /* Leave all independent range comparisons available. */ }
  return new Response(null, { status: 503 })
}

export async function PUT(request: NextRequest) {
  if (!sameOrigin(request)) return new Response(null, { status: 403 })
  if (Number(request.headers.get("content-length")) > 65536) return new Response(null, { status: 413 })
  const db = await supabaseServer()
  const { data, error } = await db.auth.getUser()
  if (!data.user || error) return new Response(null, { status: 401 })
  const body = await request.json().catch(() => null)
  const rows = body?.rows
  if (!Array.isArray(rows) || !rows.length || rows.length > 100 || rows.some(row =>
    !row || ["name", "value", "unit", "range", "flag"].some(k => typeof row[k] !== "string" || row[k].length > 160)
  )) return new Response(null, { status: 400 })
  const guide = reportGuide(rows as Line[], body.goal)
  const reply = (selected?: number) => NextResponse.json({
    summary: guide.summary, observations: guide.observations, limits: guide.limits,
    questions: selected === undefined ? guide.questions : [...guide.required, guide.candidates[selected], ...guide.candidates.filter((_, i) => i !== selected)].slice(0, 3),
    source: guide.source, selected,
  }, { headers: { "Cache-Control": "private, no-store" } })
  if (body.confirmed !== true || !goals.includes(body.goal) || guide.candidates.length < 2) return reply()
  const safe = modelRows(rows)
  if (!safe) return reply()
  try {
    const res = await fetch("http://127.0.0.1:8013/question", {
      method: "POST", cache: "no-store", headers: { "Content-Type": "application/json" },
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(30000)]),
      body: JSON.stringify({ rows: safe, goal: body.goal, candidates: guide.candidates }),
    })
    if (res.ok) {
      const { selected } = await res.json()
      if (Number.isInteger(selected) && selected >= 0 && selected < guide.candidates.length) return reply(selected)
    }
  } catch { /* Keep the report questions when inference is offline. */ }
  return reply()
}
