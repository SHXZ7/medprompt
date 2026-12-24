"use client"

import { useEffect, useState } from "react"
import { ArrowDownRight, ArrowUpRight, Minus, Repeat } from "lucide-react"
import type { Finding, HistoryItem, Report } from "@/lib/documents"
import { compareReports, defaultBaseline } from "@/lib/compare-reports"
import { Button } from "@/components/ui/button"

function display(item: HistoryItem) {
  const date = item.measured || `Saved ${new Date(item.created).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}`
  return `${date} · ${item.name}`
}

function Change({ value, label }: { value: number; label: string }) {
  const Icon = value > 0 ? ArrowUpRight : value < 0 ? ArrowDownRight : Minus
  return <span className="inline-flex items-center gap-1 rounded-full border bg-card px-2 py-1 text-xs font-semibold tabular-nums">
    <Icon size={15} aria-hidden />{label}{value === 0 ? "Unchanged" : `${value > 0 ? "+" : ""}${value}`}
  </span>
}

export function ReportComparison({ report, item }: { report: Report; item?: HistoryItem }) {
  const [items, setItems] = useState<HistoryItem[]>([])
  const [selected, setSelected] = useState("")
  const [base, setBase] = useState<Finding[]>()
  const [loading, setLoading] = useState(true)
  const [issue, setIssue] = useState(false)
  const [attempt, retry] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    async function load() {
      const response = await fetch("/api/documents", { signal, cache: "no-store" })
      if (!response.ok) throw new Error()
      const history: HistoryItem[] = await response.json()
      if (signal.aborted) return
      const others = history.filter(entry => entry.id !== item?.id && entry.count > 0)
      setItems(others)
      setSelected(defaultBaseline(others, report.measured, item?.created))
    }
    load().catch(() => { if (!signal.aborted) setIssue(true) }).finally(() => { if (!signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [item, report.measured, attempt])

  useEffect(() => {
    if (!selected) return
    const controller = new AbortController()
    const { signal } = controller
    async function load() {
      const response = await fetch(`/api/documents?id=${encodeURIComponent(selected)}&view=comparison`, { signal, cache: "no-store" })
      if (!response.ok) throw new Error()
      const { findings } = await response.json()
      if (!Array.isArray(findings)) throw new Error()
      if (!signal.aborted) setBase(findings)
    }
    load().catch(() => { if (!signal.aborted) setIssue(true) })
    return () => controller.abort()
  }, [selected])

  const baseline = items.find(entry => entry.id === selected)
  const comparison = base && compareReports(base, report.findings)
  const matched = comparison?.rows.filter(row => row.delta).length || 0
  const dated = baseline?.measured && report.measured && baseline.measured < report.measured
  return <section className="min-w-0 space-y-3 rounded-3xl border bg-emerald-50/70 p-5 text-sm shadow-soft dark:bg-emerald-950/25 sm:p-6">
    <h2 className="flex items-center gap-3 text-xl font-semibold"><span className="grid size-10 -rotate-6 place-items-center rounded-2xl bg-emerald-100 text-emerald-950"><Repeat aria-hidden size={20} /></span>Compare reports</h2>
    {loading ? <p role="status">Checking report history…</p> : issue ? <p role="alert">Couldn’t load the comparison. <Button variant="link" onClick={() => {
      setLoading(true); setIssue(false); setSelected(""); setBase(undefined); retry(n => n + 1)
    }}>Retry</Button></p> : !items.length ? <p>Save another report with results to compare matching tests here.</p> : <>
      <label className="block font-medium">Compare this report with
        <select className="mt-2 block min-h-11 w-full min-w-0 rounded-xl border bg-card px-3 text-sm font-normal" value={selected} onChange={e => { setBase(undefined); setSelected(e.target.value) }}>
          <option value="">Choose a saved report</option>
          {items.map(entry => <option key={entry.id} value={entry.id}>{display(entry)}</option>)}
        </select>
      </label>
      {baseline && <>
        <p className="leading-6">{dated ? `${baseline.measured} → ${report.measured}` : "Selected report → this report. Check the test dates; upload order may differ."} Check that both reports are for the same person. Changes alone don’t indicate better or worse health.</p>
        {!comparison ? <p role="status">Comparing results…</p> : <>
          <p role="status" className="font-semibold">{matched ? `${matched} of ${report.findings.length} results compared` : "No directly comparable results"}</p>
          <div className="divide-y rounded-2xl border bg-card/80 px-4">
            {comparison.rows.map(({ row, previous, reason, delta, rangeChange }, index) => <details key={index} className="py-3">
              <summary className="cursor-pointer">
                <strong>{row.name}</strong>
                <span className="mt-1 flex flex-wrap items-center justify-between gap-2">
                  <span className="tabular-nums">{previous && `${previous.value} ${previous.unit} → `}{row.value} {row.unit}</span>
                  {delta ? <span className="flex flex-wrap gap-1">{delta.map((value, i) => <Change key={i} value={value} label={delta.length === 1 ? "" : i ? "Diastolic " : "Systolic "} />)}</span> : <span className="text-xs text-muted-foreground">{reason}</span>}
                </span>
                {rangeChange && <span className="mt-2 inline-block rounded-lg bg-amber-100 px-2 py-1 text-xs font-semibold text-amber-950">{rangeChange} · {row.range} {row.unit}</span>}
              </summary>
              <div className="mt-2 space-y-2 text-xs leading-5 text-muted-foreground">
                {previous && <p>Selected · Page {previous.page}: {previous.source}</p>}
                <p>This report · Page {row.page}: {row.source}</p>
              </div>
            </details>)}
          </div>
          {!!comparison.missing.length && <p>Only in the selected report: {comparison.missing.map(row => row.name).join(", ")}.</p>}
        </>}
      </>}
    </>}
  </section>
}
