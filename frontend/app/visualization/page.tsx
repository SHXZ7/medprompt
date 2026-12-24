"use client"

import { useEffect, useRef, useState, type FormEvent } from "react"
import * as Dialog from "@radix-ui/react-dialog"
import { Activity, Check, Droplet, HeartPulse, Mic, Pencil, Plus, Scale, Trash2, X } from "lucide-react"
import { useVoiceReading, VoiceReading } from "@/components/voice-reading"
import type { SpokenReading } from "@/lib/spoken-reading"
import { PageWrapper } from "@/components/page-wrapper"
import { useAuth } from "@/components/auth-provider"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card } from "@/components/ui/card"
import { TrendCard } from "@/components/trend-card"
import { SkeletonLines } from "@/components/ui/skeleton-lines"
import { apiError } from "@/lib/api"
import { contexts, localMinute, metrics, validReading, type Metric, type Reading } from "@/lib/readings"
import { useRecordTool } from "@/lib/weekly-plan"
import { cn } from "@/lib/utils"

const icons = { glucose: Droplet, weight: Scale, bmi: Activity, pressure: HeartPulse }
const ranges = [7, 30, 90, 365, 0]
const selectStyle = "min-h-11 max-w-full rounded-xl border bg-background px-3 text-sm"
const focusReview = (node: HTMLHeadingElement | null) => { node?.focus() }
type Action = { kind: "voice" } | { kind: "review"; spoken: SpokenReading } | { kind: "add"; spoken?: SpokenReading } | { kind: "edit" | "delete"; row: Reading }

function daysAgo(days: number) {
  const date = new Date()
  date.setDate(date.getDate() - days)
  return localMinute(date)
}

function examples(): Reading[] {
  const values = { glucose: [110, 120, 105, 116, 112], weight: [72, 72.5, 72.1, 71.9, 72], bmi: [24, 24.2, 24, 23.9, 24], pressure: [118, 122, 119, 121, 117] }
  return (Object.keys(metrics) as Metric[]).flatMap(metric => values[metric].map((value, i) => ({
    id: `${metric}-${i}`, metric, value, measured_at: daysAgo([24, 14, 6, 3, 1][i]),
    diastolic: metric === "pressure" ? [78, 80, 77, 79, 76][i] : null,
    context: metric === "glucose" ? "Fasting" : "",
  })))
}

async function request(method: string, body?: unknown, signal?: AbortSignal) {
  const response = await fetch("/api/readings", {
    method, cache: "no-store", signal,
    ...(body ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}),
  })
  if (response.status === 401) window.dispatchEvent(new Event("medprompt:unauthorized"))
  if (!response.ok) throw new Error(await apiError(response, "Could not access saved readings."))
  return response.json()
}

export default function Visualization() {
  const { user } = useAuth()
  return user && <Tracker key={`${user.id}-${!!user.exampleReadings}`} showExamples={!!user.exampleReadings} />
}

function Tracker({ showExamples }: { showExamples: boolean }) {
  const recordChart = useRecordTool("trends")
  const voice = useVoiceReading(!!useAuth().user?.geminiVoice)
  const opener = useRef<HTMLElement | null>(null)
  const addButton = useRef<HTMLButtonElement>(null)
  const [metric, setMetric] = useState<Metric>("glucose")
  const [period, setPeriod] = useState(30)
  const [context, setContext] = useState("")
  const [limit, setLimit] = useState(10)
  const [history, setHistory] = useState<Reading[]>([])
  const [samples, setSamples] = useState(() => showExamples ? examples() : [])
  const [practice, setPractice] = useState(false)
  const [status, setStatus] = useState<"loading" | "available" | "unavailable">("loading")
  const [attempt, retry] = useState(0)
  const [action, setAction] = useState<Action | null>(null)
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState("")
  const [today, setToday] = useState(() => daysAgo(0).slice(0, 10))
  const { unit } = metrics[metric]
  const row = action && "row" in action ? action.row : null
  const spoken = action && "spoken" in action ? action.spoken : undefined
  const compact = action?.kind === "voice"
  const initial = row ?? spoken
  const draftMetric = spoken?.metric ?? metric
  const draftInfo = metrics[draftMetric]

  useEffect(() => {
    const controller = new AbortController()
    request("GET", undefined, controller.signal).then(data => {
      if (controller.signal.aborted) return
      setHistory(data)
      setStatus("available")
      setPractice(showExamples && data.length === 0)
    }).catch(() => {
      if (controller.signal.aborted) return
      setStatus("unavailable")
      setPractice(true)
    })
    return () => controller.abort()
  }, [attempt, showExamples])

  useEffect(() => {
    const timer = window.setInterval(() => setToday(daysAgo(0).slice(0, 10)), 60000)
    return () => window.clearInterval(timer)
  }, [])

  const start = period ? daysAgo(period - 1).slice(0, 10) : ""
  const rows = (practice ? samples : history).filter(item => item.metric === metric &&
    item.measured_at >= start && item.measured_at.slice(0, 10) <= today && (!context || item.context === context))
    .sort((a, b) => a.measured_at.localeCompare(b.measured_at))

  function open(next: Action) {
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setError("")
    setNotice("")
    setAction(next)
  }

  function listen() {
    if (!action) open({ kind: "voice" })
    else { setError(""); setAction({ kind: "voice" }) }
    voice.start(spoken => setAction({ kind: "review", spoken }))
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!action || busy) return
    const data = new FormData(event.currentTarget)
    const removing = action.kind === "delete"
    const draft: Reading = action.kind === "review" && spoken ? {
      id: crypto.randomUUID(), metric: spoken.metric, measured_at: spoken.measured_at,
      value: spoken.value, diastolic: spoken.diastolic, context: spoken.context,
    } : {
      id: row?.id ?? crypto.randomUUID(), metric: draftMetric, measured_at: String(data.get("measured_at")),
      value: Number(data.get("value")), diastolic: draftMetric === "pressure" ? Number(data.get("diastolic")) : null,
      context: String(data.get("context") || ""),
    }
    if (!removing) {
      if (!validReading(draft) || draft.measured_at > localMinute()) return setError("Check the time and values. Diastolic pressure cannot exceed systolic pressure.")
      if ((practice ? samples : history).some(item => item.id !== draft.id && item.metric === draftMetric && item.measured_at.slice(0, 16) === draft.measured_at)) {
        return setError("This time already has a reading. Choose another time or edit the existing reading.")
      }
    }
    setBusy(true)
    setError("")
    try {
      const method = removing ? "DELETE" : row ? "PATCH" : "POST"
      const saved = practice ? draft : await request(method, removing ? { id: row?.id } : draft)
      const update = practice ? setSamples : setHistory
      update(previous => {
        const rest = previous.filter(item => item.id !== draft.id)
        return removing ? rest : [...rest, saved]
      })
      if (!removing) {
        setMetric(draftMetric)
        if (draft.measured_at < start) setPeriod(0)
        if (context && draft.context !== context) setContext("")
        if (!practice) recordChart()
      }
      setNotice(removing ? "Reading deleted." : practice ? "Practice chart updated." : "Reading saved.")
      setAction(null)
    } catch (err) { setError(err instanceof Error ? err.message : "Could not save changes.") }
    finally { setBusy(false) }
  }

  return <PageWrapper title="Health trends" description="Track your readings and see what’s changed over time."
    actions={<>
      <Button size="icon" variant="outline" className="border-violet-200 bg-violet-100 text-violet-800 hover:bg-violet-200 dark:border-violet-800 dark:bg-violet-950 dark:text-violet-200" title={voice.gemini ? "Add by voice · Sends up to 15 seconds of audio to an external speech service" : "Add by voice · Your browser may send audio to its speech service"} aria-label="Add by voice" disabled={status === "loading"} onClick={listen}><Mic aria-hidden /></Button>
      <Button ref={addButton} disabled={status === "loading"} onClick={() => open({ kind: "add" })}><Plus aria-hidden />Add reading</Button>
    </>}>
    <div className="space-y-5">
      <div role="group" aria-label="Metric" className="grid grid-cols-2 gap-1 rounded-3xl border bg-muted/50 p-1.5 sm:flex sm:flex-wrap sm:w-fit">
        {(Object.keys(metrics) as Metric[]).map(key => {
          const Icon = icons[key]
          return <Button key={key} variant="ghost" aria-pressed={metric === key} onClick={() => {
            setMetric(key); setContext(""); setLimit(10); setNotice("")
          }} className={cn("min-w-0 whitespace-normal px-2 sm:px-4", metric === key && "bg-foreground text-background shadow-soft hover:bg-foreground hover:text-background")}><Icon aria-hidden />{metrics[key].name}</Button>
        })}
      </div>
      {status === "loading" ? <SkeletonLines label="Loading saved readings" /> : <>
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border bg-muted/30 px-4 py-2 text-sm">
          <p className="min-w-0 flex-1 basis-52">{status === "unavailable" && "Saved history unavailable. "}{practice ? (showExamples ? "Practice mode · Example readings reset when you leave." : "Temporary chart · Changes are lost on retry or when you leave.") : "My history · Saved to your account. Use de-identified readings while testing."}</p>
          {status === "unavailable" ? <Button variant="outline" size="sm" onClick={() => { setStatus("loading"); retry(n => n + 1); setNotice("") }}>Retry connection</Button> :
            showExamples && <Button variant="outline" size="sm" onClick={() => { setPractice(!practice); setNotice(""); setLimit(10); setContext("") }}>{practice ? "Back to my history" : "Try sample data"}</Button>}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div role="group" aria-label="Time range" className="flex flex-wrap gap-1">
            {ranges.map(days => <Button key={days} size="sm" variant={period === days ? "secondary" : "ghost"} aria-pressed={period === days} className="px-2.5" onClick={() => { setPeriod(days); setLimit(10) }}>{days ? `${days}D` : "All"}</Button>)}
          </div>
          {metric === "glucose" && <select aria-label="Filter glucose by timing" className={selectStyle} value={context} onChange={e => { setContext(e.target.value); setLimit(10) }}>
            <option value="">All meal timings</option>{contexts.map(c => <option key={c}>{c}</option>)}
          </select>}
        </div>
        {notice && <p role="status" className="text-sm">{notice}</p>}
        <TrendCard key={`${metric}-${practice}-${!!rows.length}`} metric={metric} rows={rows} practice={practice} />
        <Card className="p-4 sm:p-6">
          <h2 className="text-xl font-semibold tracking-tight">Reading history</h2>
          <p className="mt-1 text-sm text-muted-foreground">Newest first · Local time as entered · {unit}</p>
          <ul className="mt-3 divide-y">{rows.slice(-limit).reverse().map(item => {
            const stamp = item.measured_at.slice(0, 16).replace("T", " ")
            return <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <div className="flex flex-wrap items-center gap-x-5 gap-y-1"><strong className="tabular-nums">{item.value}{item.diastolic && `/${item.diastolic}`} {unit}</strong><span className="text-sm text-muted-foreground">{stamp}{item.context && ` · ${item.context}`}</span></div>
              <div className="flex"><Button variant="ghost" size="icon" aria-label={`Edit ${stamp}`} onClick={() => open({ kind: "edit", row: item })}><Pencil /></Button>
                <Button variant="ghost" size="icon" aria-label={`Delete ${stamp}`} onClick={() => open({ kind: "delete", row: item })}><Trash2 /></Button></div>
            </li>
          })}</ul>
          {limit < rows.length && <Button variant="outline" onClick={() => setLimit(limit + 10)}>Show more</Button>}
        </Card>
      </>}
    </div>
    <Dialog.Root open={!!action} onOpenChange={value => { if (!value && !busy) { voice.cancel(); setAction(null) } }}>
      <Dialog.Portal>
        <Dialog.Overlay className={cn("fixed inset-0 z-50", !compact && "bg-black/40")} />
        <Dialog.Content onCloseAutoFocus={event => {
          event.preventDefault()
          const target = opener.current?.isConnected ? opener.current : addButton.current
          target?.focus()
        }} className={cn("fixed left-1/2 z-50 max-h-[90dvh] -translate-x-1/2 overflow-y-auto border shadow-lift", compact
          ? "bottom-[max(1.5rem,env(safe-area-inset-bottom))] flex w-max max-w-[94vw] items-center rounded-[2rem] border-white/15 bg-zinc-900 p-1 text-white shadow-2xl"
          : "top-1/2 w-[92vw] max-w-md -translate-y-1/2 rounded-3xl bg-card p-5")}>
          {compact ? <>
            <Dialog.Title className="sr-only">Add by voice</Dialog.Title>
            <Dialog.Description className="sr-only">Say one measurement in English. Use kilograms or mg/dL.</Dialog.Description>
            <VoiceReading voice={voice} retry={listen} />
            <Dialog.Close asChild><Button variant="ghost" size="icon" className="shrink-0" disabled={busy} aria-label="Cancel"><X /></Button></Dialog.Close>
          </> : action?.kind === "review" && spoken ? <>
            <Dialog.Title tabIndex={-1} ref={focusReview} className="mt-2 text-center text-xl font-semibold tracking-tight outline-none">Does this look right?</Dialog.Title>
            <Dialog.Description className="mt-1 text-center text-sm text-muted-foreground">{practice ? "This will only update your practice chart." : "Check the reading before saving it to your history."}</Dialog.Description>
            <form onSubmit={submit} className="mt-5 space-y-4">
              <div className="rounded-3xl border border-violet-200 bg-violet-50 px-3 py-6 text-center text-violet-950 dark:border-violet-900 dark:bg-violet-950/40 dark:text-violet-100">
                <p className="text-sm font-semibold">{spoken.context} {draftInfo.name}</p>
                <p className="my-2"><strong className="break-all text-4xl font-semibold tracking-tight tabular-nums">{spoken.value}{spoken.diastolic && `/${spoken.diastolic}`}</strong> <span className="text-base font-medium">{draftInfo.unit}</span></p>
                <time className="text-sm" dateTime={spoken.measured_at}>{new Date(spoken.measured_at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}</time>
              </div>
              {error && <p role="alert" className="text-sm">{error}</p>}
              <Button disabled={busy} type="submit" className="w-full"><Check aria-hidden />{busy ? "Updating…" : practice ? "Update practice chart" : "Save reading"}</Button>
              <div className="flex flex-wrap justify-center gap-1">
                <Button disabled={busy} size="sm" variant="outline" aria-label="Edit voice reading" onClick={() => { setError(""); setAction({ kind: "add", spoken }) }}><Pencil aria-hidden />Edit</Button>
                <Button disabled={busy} size="sm" variant="ghost" onClick={listen}><Mic aria-hidden />Try again</Button>
                <Dialog.Close asChild><Button size="sm" variant="ghost" disabled={busy}>Cancel</Button></Dialog.Close>
              </div>
            </form>
          </> : <>
          <Dialog.Title className="pr-10 text-xl font-semibold">{spoken ? "Review reading" : action?.kind === "delete" ? "Delete reading?" : row ? "Edit reading" : "Add reading"}</Dialog.Title>
          <Dialog.Description className="mt-2 text-sm text-muted-foreground">{draftInfo.name} · {practice ? "Practice only" : "My history"}{action?.kind === "delete" && ` · ${row?.measured_at.slice(0, 16).replace("T", " ")} · This cannot be undone.`}</Dialog.Description>
          <form onSubmit={submit} className="mt-5 space-y-4 text-sm">
            {spoken && <div className="rounded-2xl bg-muted p-3 leading-6">
              <p role="status" className="break-words">“{spoken.transcript}”</p>
              <p>Check the time, units and values before confirming.</p>
              <Button variant="link" className="px-0" disabled={busy} onClick={listen}>Try again</Button>
            </div>}
            {action?.kind !== "delete" && <>
              <label className="block">Date and time<Input required name="measured_at" type="datetime-local" defaultValue={initial?.measured_at.slice(0, 16) ?? localMinute()} className="mt-1 min-w-0" /></label>
              <label className="block">{draftMetric === "pressure" ? "Systolic" : draftInfo.name} ({draftInfo.unit})<Input required name="value" type="number" min={draftMetric === "pressure" ? 1 : 0.01} max={9999.99} step={draftMetric === "pressure" ? 1 : 0.01} defaultValue={initial?.value} className="mt-1" /></label>
              {draftMetric === "pressure" && <label className="block">Diastolic (mmHg)<Input required name="diastolic" type="number" min={1} step={1} defaultValue={initial?.diastolic ?? undefined} className="mt-1" /></label>}
              {draftMetric === "glucose" && <label className="block">Meal timing<select className={`${selectStyle} mt-1 block w-full`} name="context" defaultValue={initial?.context ?? context}><option value="">Unspecified</option>{contexts.map(c => <option key={c}>{c}</option>)}</select></label>}
            </>}
            {error && <p role="alert">{error}</p>}
            <div className="flex flex-wrap justify-end gap-2"><Dialog.Close asChild><Button disabled={busy} variant="outline">Cancel</Button></Dialog.Close>
              <Button disabled={busy} variant={action?.kind === "delete" ? "destructive" : "default"} type="submit">{busy ? "Updating…" : action?.kind === "delete" ? "Delete reading" : practice ? "Update practice chart" : "Save reading"}</Button></div>
          </form>
          <Dialog.Close asChild><Button variant="ghost" size="icon" className="absolute right-2 top-2" disabled={busy} aria-label="Close"><X /></Button></Dialog.Close>
          </>}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  </PageWrapper>
}
