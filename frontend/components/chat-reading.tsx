"use client"

import { useState } from "react"
import Link from "next/link"
import { parseReading } from "@/lib/spoken-reading"
import { metrics, validReading } from "@/lib/readings"
import { Button } from "@/components/ui/button"

export function ChatReading({ text, time }: { text: string; time: string }) {
  const [saved, setSaved] = useState(false)
  const [busy, setBusy] = useState(false)
  const [issue, setIssue] = useState("")
  const draft = parseReading(text.replace(/^(?:record|log|save|add)\s+/i, ""))
  if (!draft || text.includes("?")) return null
  const { value, context, metric, diastolic } = draft
  const info = metrics[metric]
  if (saved) return <Link className="text-sm underline" href="/visualization">Saved to Health Trends</Link>
  return <form className="my-3 space-y-2 rounded-2xl border bg-emerald-50 p-4 text-sm dark:bg-emerald-950/40" onSubmit={async e => {
    e.preventDefault()
    const reading = { metric, value, context, diastolic, measured_at: String(new FormData(e.currentTarget).get("time")) }
    if (!validReading(reading)) return setIssue("Check the date and time.")
    setBusy(true); setIssue("")
    try {
      const r = await fetch("/api/readings", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(reading) })
      if (r.ok) setSaved(true)
      else setIssue((await r.json()).detail || "Couldn’t save reading.")
    } catch { setIssue("Check your history before retrying.") }
    finally { setBusy(false) }
  }}>
    <strong>Check before saving · {context} {info.name} {value}{diastolic && `/${diastolic}`} {info.unit}</strong>
    <label className="block">Measured on <input required type="datetime-local" name="time" className="min-h-11 max-w-full rounded-xl border bg-background px-2" defaultValue={time} /></label>
    {issue && <p role="alert">{issue}</p>}
    <Button disabled={busy} type="submit">Save to Health Trends</Button>
  </form>
}
