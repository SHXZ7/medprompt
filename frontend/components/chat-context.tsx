"use client"

import { useEffect, useRef, useState } from "react"
import * as Dialog from "@radix-ui/react-dialog"
import Link from "next/link"
import { X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { FileDropzone } from "@/components/file-dropzone"
import { TrendCard } from "@/components/trend-card"
import { reportLimit, reportTypes, type HistoryItem, type Report } from "@/lib/documents"
import { compareReports } from "@/lib/compare-reports"
import { metrics, localMinute, type Reading, type Metric } from "@/lib/readings"
import { readPlan } from "@/lib/weekly-plan"

const tabs = { reports: "Reports", trends: "Health Trends", upload: "Upload", plan: "Checklist" }
export type ContextTab = keyof typeof tabs
const field = "w-full min-w-0 rounded-xl border bg-background p-3 text-sm"

function describe(report: Report) {
  return [report.measured && `Measured: ${report.measured}`, report.summary, report.warning,
    ...report.findings.map(row => `Page ${row.page}: ${row.source}`)].filter(Boolean).join("\n")
}

function readingsText(rows: Reading[], metric: Metric) {
  if (!rows.length) return ""
  const { name, unit } = metrics[metric]
  const first = rows[0], last = rows[rows.length - 1]
  const change = Number((last.value - first.value).toFixed(2))
  const delta = metric === "pressure" ? `${change}/${Number(last.diastolic) - Number(first.diastolic)}` : change
  return [`Health Trends: ${name} (${unit})`, ...rows.map(r => `${r.measured_at} ${r.value}${r.diastolic ? `/${r.diastolic}` : ""} ${r.context}`),
    rows.length > 1 ? `First to latest change: ${delta} ${unit}` : ""].join("\n").trim()
}

export function ChatContext({ initial, user, close, attach }: { initial: ContextTab; user: string; close: () => void; attach: (text: string) => void }) {
  const [tab, setTab] = useState(initial)
  const [items, setItems] = useState<HistoryItem[]>([])
  const [selected, setSelected] = useState<string[]>([])
  const [rows, setRows] = useState<Reading[]>([])
  const [metric, setMetric] = useState<Metric>("glucose")
  const [days, setDays] = useState(30)
  const [text, setText] = useState("")
  const [file, setFile] = useState<File | null>(null)
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  const upload = useRef<AbortController | null>(null)
  useEffect(() => () => upload.current?.abort(), [])
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    async function load(url: string) {
      const response = await fetch(url, { cache: "no-store", signal })
      if (!response.ok) throw new Error()
      return response.json()
    }
    async function prepare() {
      setError(""); setText(""); setBusy(true)
      if (tab === "reports") {
        if (!selected.length) {
          const list = await load("/api/documents")
          if (!signal.aborted) setItems(list)
        } else {
          const reports: Report[] = await Promise.all(selected.map(id => load(`/api/documents?id=${encodeURIComponent(id)}&view=comparison`)))
          if (signal.aborted) return
          const parts = reports.map((report, i) => `Report ${i + 1}\n${describe(report)}`)
          if (reports.length === 2) {
            const changes = compareReports(reports[0].findings, reports[1].findings).rows.filter(row => row.delta)
            parts.push("Report 2 minus report 1 (selection order):\n" + (changes.map(r => `${r.row.name}: ${r.delta?.join("/")} ${r.row.unit}`).join("\n") || "No comparable results."))
          }
          setText(parts.join("\n\n"))
        }
      } else if (tab === "trends") {
        const readings: Reading[] = await load("/api/readings")
        if (!signal.aborted) setRows(readings.reverse())
      } else if (tab === "plan") {
        const tasks = readPlan(localStorage.getItem(`medprompt:weekly:v1:${user}`)).tasks.filter(t => !t.dismissed)
        if (tasks.length) setText("Weekly checklist:\n" + tasks.map(t => `${t.due} · ${t.title} (${t.completed ? "done" : "open"})`).join("\n"))
        else setError("Open your dashboard to set up your checklist first.")
      }
    }
    prepare().catch(() => { if (!signal.aborted) setError("Couldn’t load your saved data. Check the connection and try again.") }).finally(() => { if (!signal.aborted) setBusy(false) })
    return () => controller.abort()
  }, [tab, selected, user])

  async function extract() {
    if (!file) return
    const body = new FormData(); body.append("file", file, "report")
    const controller = new AbortController(); upload.current = controller
    setBusy(true); setError("")
    try {
      const response = await fetch("/api/documents", { method: "POST", body, signal: controller.signal })
      const data = await response.json()
      if (!response.ok) return setError(data.detail || "Couldn’t read the file.")
      setText(`Uploaded report\n${describe(data)}`)
    } catch { setError("Couldn’t read the file. Please retry.") }
    finally { setBusy(false) }
  }
  const start = new Date(); start.setDate(start.getDate() - days)
  const filtered = rows.filter(r => r.metric === metric && (!days || r.measured_at >= localMinute(start))).slice(-50)
  const preview = tab === "trends" ? readingsText(filtered, metric) : text
  return <Dialog.Root open onOpenChange={v => { if (!v) close() }}><Dialog.Portal>
    <Dialog.Overlay className="fixed inset-0 z-50 bg-black/40" />
    <Dialog.Content className="fixed left-1/2 top-1/2 z-50 max-h-[90dvh] w-[94vw] max-w-xl -translate-x-1/2 -translate-y-1/2 space-y-4 overflow-y-auto rounded-3xl border bg-card p-5 text-sm shadow-lift">
      <Dialog.Title className="pr-10 text-xl font-bold">Add context</Dialog.Title>
      <Dialog.Description>Review what the model will receive when you send. Use de-identified data only.</Dialog.Description>
      <p>To share a score, open <Link href="/assessment" className="underline">Assessment</Link> and select “Preview score in AI Chat”.</p>
      <Dialog.Close asChild><Button aria-label="Close" size="icon" className="absolute right-2 top-0" variant="ghost"><X /></Button></Dialog.Close>
      <div className="flex flex-wrap gap-1">{(Object.keys(tabs) as ContextTab[]).map(key => <Button key={key} size="sm" disabled={busy} aria-pressed={tab === key} variant={tab === key ? "default" : "outline"} onClick={() => { setTab(key); setSelected([]); setFile(null); setText("") }}>{tabs[key]}</Button>)}</div>
      {tab === "reports" && <div className="space-y-2">
        {!items.length && !busy && !error ? <p>No saved reports. Try Upload or visit <Link className="underline" href="/documents">Documents</Link>.</p> : <p>Choose one report, or two in order to compare.</p>}
        {items.map(item => <label key={item.id} className="flex min-h-11 items-center gap-3 rounded-xl border p-3"><input type="checkbox" checked={selected.includes(item.id)} disabled={busy || (selected.length === 2 && !selected.includes(item.id))} onChange={e => { setText(""); setSelected(e.target.checked ? [...selected, item.id] : selected.filter(id => id !== item.id)) }} /><span className="break-all">{item.name} · {item.measured || new Date(item.created).toLocaleDateString()}</span></label>)}
      </div>}
      {tab === "trends" && <div className="space-y-3">
        <div className="flex gap-2"><select aria-label="Measurement" className={field} value={metric} onChange={e => setMetric(e.target.value as Metric)}>{Object.entries(metrics).map(([id, m]) => <option key={id} value={id}>{m.name}</option>)}</select>
          <select aria-label="Range" className={field} value={days} onChange={e => setDays(+e.target.value)}>{[7,30,90,0].map(n => <option key={n} value={n}>{n ? `${n} days` : "All dates"}</option>)}</select></div>
        <p>Up to 50 latest saved readings. <Link href="/visualization" className="underline">Open Health Trends</Link></p>
        {filtered.length ? <TrendCard key={metric + days} metric={metric} rows={filtered} practice={false} /> : !busy && !error && <p>No saved readings in this range.</p>}
      </div>}
      {tab === "upload" && <>
        <FileDropzone disabled={busy} accept={reportTypes.join(",")} file={file} title="Choose a report" hint="PDF, JPG, PNG or WebP · 4 MB max" onReject={() => { setFile(null); setText(""); setError("Unsupported file.") }} onFile={f => { setFile(f); setText(""); setError(f && (!f.size || f.size > reportLimit) ? "Choose a non-empty file up to 4 MB." : "") }} />
        <p>Google processes the file for extraction. Only the extracted text is attached to chat.</p>
        {!text && <Button disabled={busy || !file?.size || file.size > reportLimit} onClick={extract}>Extract with Gemini</Button>}
      </>}
      {busy && <p role="status">Loading…</p>}{error && <p role="alert">{error}</p>}
      {preview && <><pre className="max-h-48 overflow-y-auto whitespace-pre-wrap rounded-xl bg-muted p-3 font-sans [overflow-wrap:anywhere]">{preview}</pre>
        {preview.length > 16000 ? <p>Too much context. Choose a smaller report.</p> : <Button disabled={busy} onClick={() => attach(preview)}>Attach to message</Button>}</>}
    </Dialog.Content>
  </Dialog.Portal></Dialog.Root>
}
