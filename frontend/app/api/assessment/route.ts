import { NextRequest, NextResponse } from "next/server"
import { sameOrigin, supabaseServer } from "@/lib/supabase-server"
import { groqKey } from "@/lib/groq-key"
import { canonicalTest, questions } from "@/lib/assessment"

async function glossary(name: string, signal: AbortSignal) {
  const key = await groqKey()
  if (!key) return
  const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST", cache: "no-store", signal,
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: "openai/gpt-oss-120b", temperature: 0.1, reasoning_effort: "low", max_completion_tokens: 800,
      messages: [{ role: "user", content: `Write two short plain English sentences explaining what the ${name} lab test measures and why it matters in the body. General physiology only. Avoid the words normal, high, low, elevated, reduced and range. No numbers, patient references, results, advice, disease, diagnosis or markdown.` }] }),
  })
  if (!res.ok) return
  const choice = (await res.json()).choices?.[0]
  const text = choice?.message?.content?.trim()
  if (choice?.finish_reason === "stop" && typeof text === "string" && text.length <= 550 &&
    !/[\d<>*#]|https?:|\b(you|your|normal|abnormal|low|high|elevated|reduced|above|below|range|result[s]?|should|must|take|start|stop|treat\w*|diagnos\w*|disease)\b/i.test(text)) return text
}

async function select(finding: string, signal: AbortSignal) {
  const res = await fetch("http://127.0.0.1:8012/select", {
    method: "POST", cache: "no-store", signal, headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ finding, choices: questions }),
  })
  if (!res.ok) return
  const { index, adapter } = await res.json()
  if (Number.isInteger(index) && questions[index] && ["demo", "extended"].includes(adapter)) {
    return { question: questions[index], model: `Qwen 1.5B · ${adapter} adapter` }
  }
}

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return new Response(null, { status: 403 })
  if (Number(request.headers.get("content-length")) > 1024) return new Response(null, { status: 413 })
  const db = await supabaseServer()
  const { data, error } = await db.auth.getUser()
  if (!data.user || error) return new Response(null, { status: 401 })
  const body = await request.json().catch(() => null)
  const name = typeof body?.name === "string" && canonicalTest(body.name)
  if (!name || !["In range", "Above range", "Below range"].includes(body.status)) return new Response(null, { status: 400 })
  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(18000)])
  const [explanation, suggestion] = await Promise.all([
    glossary(name, signal).catch(() => undefined), select(`${name}: ${body.status}`, signal).catch(() => undefined),
  ])
  return NextResponse.json({ explanation, ...suggestion }, { headers: { "Cache-Control": "private, no-store" } })
}
