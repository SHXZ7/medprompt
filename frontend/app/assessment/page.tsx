"use client"

import Link from "next/link"
import { useEffect, useRef, useState } from "react"
import { ArrowRight, Check, FileUp, FlaskConical, Heart, Sparkles } from "lucide-react"
import { PageWrapper } from "@/components/page-wrapper"
import { useAuth } from "@/components/auth-provider"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { assess, sampleReport } from "@/lib/assessment"
import { panelName } from "@/lib/panels"
import { goals, modelRows, reportGuide, type Line } from "@/lib/report-guide"
import { reportLimit, reportTypes, type HistoryItem, type Report } from "@/lib/documents"

type Review = { report: Report; sample?: boolean; manual?: boolean }
const fields = { name: "Test", value: "Result", unit: "Unit", range: "Printed range", flag: "Printed flag" } as const
const plans = [
  ["Today", "Take a breath and check that the report details belong to you."],
  ["Day 2", "Write down what you remember about the test, such as fasting or recent illness."],
  ["Day 3", "Pick one gentle wellbeing habit that feels realistic, like a short walk or regular bedtime."],
  ["Day 4", "Note any questions about results marked outside the printed range."],
  ["Day 5", "Gather earlier reports or medication and supplement lists for your appointment."],
  ["Day 6", "Ask your care team how these results fit with your history and symptoms."],
  ["Day 7", "Review the plan with your clinician and agree together on any next steps."],
]
const testNotes: Record<string, string> = {
  "Vitamin D": "Measures a form of vitamin D, which helps the body absorb calcium.",
  "Vitamin B12": "Measures a vitamin involved in nerve function and red blood cell production.",
  Iron: "Measures iron circulating in the blood.", Urea: "Measures a waste product from protein breakdown.",
  CRP: "Measures a protein that can rise with inflammation. It cannot identify the cause on its own.",
  eGFR: "Estimates how well the kidneys filter blood.",
  "Fasting glucose": "Measures glucose in a fasting blood sample.", "Glucose": "Measures glucose in the blood sample.", "HbA1c": "Reflects average blood glucose over roughly the past few months.",
  "Sodium": "Measures sodium, an electrolyte involved in fluid balance.", "Potassium": "Measures potassium, an electrolyte important for normal muscle and nerve function.",
  "Hemoglobin": "Measures the oxygen-carrying protein in red blood cells.", "Ferritin": "Measures a protein that stores iron.", "Creatinine": "Measures a waste product often used to assess kidney function.",
  "Albumin": "Measures a protein made by the liver.", "Bilirubin": "Measures a pigment formed as red blood cells are broken down.", "Calcium": "Measures calcium in the blood sample.", "Chloride": "Measures chloride, an electrolyte involved in fluid and acid-base balance.", "Magnesium": "Measures magnesium, an electrolyte used by muscles and nerves.",
  "Platelets": "Counts blood cells that help with clotting.", "Hematocrit": "Measures the proportion of blood made up of red blood cells.", "WBC": "Counts white blood cells, which are part of the immune system.", "RBC": "Counts red blood cells, which carry oxygen.", "TSH": "Measures thyroid-stimulating hormone, which helps assess thyroid function.",
  "ALT": "Measures an enzyme found mostly in the liver.", "AST": "Measures an enzyme found in the liver and other tissues.", "BUN": "Measures urea nitrogen, a waste product often considered with kidney tests.", "Total cholesterol": "Measures the total cholesterol carried in the blood.", "LDL cholesterol": "Measures cholesterol carried by LDL particles.", "HDL cholesterol": "Measures cholesterol carried by HDL particles.", "Triglycerides": "Measures a type of fat carried in the blood.",
}
export default function Assessment() {
  const { user } = useAuth()
  return <PageWrapper title="Your report, made clearer" description="A friendly guide to what was extracted, what the printed ranges say, and what you might ask next."
    actions={<Button asChild variant="outline"><Link href="/assessment/advanced">More tools <ArrowRight aria-hidden /></Link></Button>}>
    <Workspace key={user?.id} />
  </PageWrapper>
}

function blankFinding() {
  return { name: "", value: "", unit: "", range: "", flag: "", source: "", page: 1 }
}

function Workspace() {
  const [review, setReview] = useState<Review>()
  const [history, setHistory] = useState<HistoryItem[]>()
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  const [reading, setReading] = useState(false)
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    if (!busy || !reading) return
    const timer = setTimeout(() => setSlow(true), 55000)
    return () => clearTimeout(timer)
  }, [busy, reading])
  const upload = useRef<HTMLInputElement>(null)
  const pending = useRef<AbortController>()
  useEffect(() => () => pending.current?.abort(), [])

  async function load(file?: File, item?: HistoryItem) {
    setError("")
    setReading(Boolean(file))
    setSlow(false)
    if (file && (!reportTypes.includes(file.type) || !file.size || file.size > reportLimit)) {
      setError("Choose a PDF, JPG, PNG or WebP up to 4 MB."); return
    }
    const controller = new AbortController(); pending.current = controller; setBusy(true)
    try {
      const body = file ? new FormData() : undefined
      if (file) body?.append("file", file, "report")
      const res = await fetch(`/api/documents${item ? `?view=comparison&id=${encodeURIComponent(item.id)}` : ""}`, { method: file ? "POST" : "GET", body, signal: controller.signal, cache: "no-store" })
      const data = await res.json().catch(() => null)
      if (!data && !controller.signal.aborted) {
        setError("The server did not return a report. Please try again.")
        return
      }
      if (controller.signal.aborted) return
      if (!res.ok) { setError(data.detail || "Couldn’t read that report. Please try again."); return }
      if (!file && !item) { setHistory(data); return }
      if (!data.findings?.length) { setError("No results found. Try a clearer copy or a single page."); return }
      setReview({ report: data })
    } catch { if (!controller.signal.aborted) setError("Couldn’t read the report. Please retry.") }
    finally { if (!controller.signal.aborted) setBusy(false) }
  }

  if (review) return <Results review={review} reset={() => setReview(undefined)} />
  return <div className="space-y-6">
    <section className="relative overflow-hidden rounded-[2rem] border bg-gradient-to-br from-violet-100 via-fuchsia-50 to-amber-50 p-6 dark:from-violet-950/50 dark:via-fuchsia-950/30 dark:to-amber-950/30 sm:p-9">
      <div className="pointer-events-none absolute -right-5 -top-8 rotate-12 text-violet-300/70"><Heart size={150} strokeWidth={1} aria-hidden /></div>
      <div className="relative max-w-2xl space-y-4">
        <span className="inline-flex items-center gap-2 rounded-full border bg-card/80 px-3 py-1.5 text-xs font-semibold"><Sparkles size={14} /> A calmer way to read your labs</span>
        <h2 className="max-w-xl text-3xl font-bold tracking-tight sm:text-4xl">Let’s make those numbers feel a little less mysterious.</h2>
        <p className="max-w-xl text-sm leading-6 text-muted-foreground">Add a lab report and MedPrompt will pull out the results, explain the basics, and help you prepare a few questions. You stay in control of what you share.</p>
        <input hidden ref={upload} type="file" aria-label="Lab report" accept={reportTypes.join(",")} onChange={e => { const file = e.target.files?.[0]; e.target.value = ""; if (file) void load(file) }} />
        <div className="flex flex-wrap gap-3 pt-1"><Button disabled={busy} onClick={() => upload.current?.click()}><FileUp size={17} aria-hidden /> {busy ? "Reading your report…" : "Upload a report"}</Button>
          <Button variant="outline" disabled={busy} onClick={() => setReview({ report: sampleReport, sample: true })}><FlaskConical size={17} aria-hidden /> Try an example</Button></div>
        <p className="text-xs text-muted-foreground">Uploads go to Gemini for extraction. PDF or photo / up to 4 MB · remove identifying details first</p>
      </div>
    </section>
    {busy && <p role="status" className="rounded-2xl border bg-card p-4">{!reading ? "Loading saved reports..." : slow ? "Still reading. We retry once for temporary problems. You can cancel and enter the results yourself." : "Reading your report. This may take up to two and a half minutes."} <Button variant="link" onClick={() => { pending.current?.abort(); setBusy(false) }}>Cancel</Button></p>}
    {error && <p role="alert" className="rounded-2xl border border-destructive/40 bg-destructive/5 p-4 text-sm">{error}</p>}
    {!busy && <div className="flex flex-wrap items-center gap-2 text-sm">
      <span>{error && reading ? "You can still use the report guide." : "Prefer to skip the upload?"}</span>
      <Button variant="outline" onClick={() => { setError(""); setReview({ manual: true, report: { summary: "Manual entry", warning: "", findings: [blankFinding()] } }) }}>Enter results manually</Button>
    </div>}
    <section className="rounded-3xl border bg-card p-5 sm:p-6">
      <h2 className="text-lg font-semibold">Already added a report?</h2>
      <p className="mt-1 text-sm text-muted-foreground">Pick it up here and continue where you left off.</p>
      <Button className="mt-4" variant="outline" disabled={busy} onClick={() => load()}>Show my saved reports</Button>
      {history && (history.length ? <div className="mt-4 grid gap-2 sm:grid-cols-2">{history.map(item => <button key={item.id} className="rounded-2xl border p-4 text-left text-sm transition hover:border-primary hover:bg-primary/5" disabled={busy} onClick={() => load(undefined, item)}><strong className="block">{item.name}</strong><span className="mt-1 block text-muted-foreground">{item.measured || item.created.slice(0, 10)} · {item.count} results</span></button>)}</div> : <p className="mt-3 text-sm text-muted-foreground">No saved reports with results yet.</p>)}
    </section>
    <p className="text-xs leading-5 text-muted-foreground">For education and conversation preparation. Range checks use the intervals printed on your report and cannot diagnose or rule out a condition. Follow urgent instructions on the original report.</p>
  </div>
}

function Results({ review: { report, sample, manual }, reset }: { review: Review; reset: () => void }) {
  const [rows, setRows] = useState(report.findings)
  const [entering, setEntering] = useState(Boolean(manual))
  const [done, setDone] = useState<number[]>([])
  const [goal, setGoal] = useState<string>(goals[0])
  const [pick, setPick] = useState<number | null>()
  const [opened, setOpened] = useState<string>()
  const [showPick, setShowPick] = useState(false)
  const [busy, setBusy] = useState(false)
  const pending = useRef<AbortController>()
  useEffect(() => () => { pending.current?.abort(); pending.current = undefined }, [])
  const statuses = rows.map(assess)
  const guide = reportGuide(rows, goal)
  const { outside, check, candidates, required } = guide
  const selected = typeof pick === "number" ? candidates[pick] : undefined
  const questions = selected ? [...required, selected, ...candidates.filter(q => q !== selected)].slice(0, 3) : guide.questions
  const canRank = candidates.length > 1 && !!modelRows(rows)
  function answerFor(question: string) {
    const answer = guide.answers.get(question)
    if (!answer) return <p>Check this question with your clinician.</p>
    return <div className="space-y-3 text-sm leading-6">
      <p><strong>Answer: </strong>{answer.text}</p>
      {!!answer.indices.length && <ul className="space-y-1 rounded-lg bg-muted/60 p-3">
        {answer.indices.map(i => {
          const row = rows[i]
          return <li key={i}>
            <strong>{row.name || `Line ${i + 1}`}: </strong>{row.value || "Value missing"} {row.unit} ({statuses[i]})
            <span className="block text-xs leading-5 text-muted-foreground">Line {i + 1} / Printed range: {row.range || "missing"}{row.flag && ` / Flag: ${row.flag}`}</span>
          </li>
        })}
      </ul>}
      <p className="text-xs text-muted-foreground">Built-in explanation for discussion with your clinician.</p>
    </div>
  }
  const tasks = plans.map(([day, task], i) => {
    if (i === 0 && check) task = `Check the original report for: ${rows.filter((_, index) => statuses[index] === "Check report").map(row => row.name || "unnamed test").join(", ")}.`
    if (i === 1 && rows.some(row => /glucose/i.test(row.name))) task = "Write down when you last ate before the blood draw, if you remember."
    if (i === 3) task = `Bring this question to your appointment: ${selected || candidates[0] || questions[0]}`
    return [day, task]
  })
  function invalidate() {
    setOpened(undefined)
    setShowPick(false)
    pending.current?.abort()
    pending.current = undefined
    setBusy(false)
    setPick(undefined)
  }
  function edit(index: number, field: keyof typeof fields, value: string) {
    invalidate()
    setDone([])
    setRows(current => current.map((row, i) => index === i ? { ...row, [field]: value } : row))
  }
  async function chooseQuestion() {
    setOpened(undefined)
    setShowPick(false)
    const controller = new AbortController()
    pending.current = controller
    setBusy(true)
    const timeout = setTimeout(() => controller.abort(), 35000)
    const input: Line[] = rows.map(({ name, value, unit, range, flag }) => ({ name, value, unit, range, flag }))
    let next: number | null = null
    try {
      const response = await fetch("/api/assessment/panel", {
        method: "PUT", signal: controller.signal, headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rows: input, goal, confirmed: true }),
      })
      const result = response.ok ? await response.json() : null
      if (!controller.signal.aborted && Number.isInteger(result?.selected) && candidates[result.selected] && result.questions?.[required.length] === candidates[result.selected]) next = result.selected
    } catch { /* The reference questions stay visible. */ }
    finally {
      clearTimeout(timeout)
      if (pending.current === controller) {
        pending.current = undefined
        setBusy(false)
        setPick(next)
        setShowPick(true)
        if ((next === null ? candidates[0] : candidates[next]) !== (selected || candidates[0])) setDone(current => current.filter(i => i !== 3))
      }
    }
  }

  if (entering) return <form className="space-y-5" onSubmit={event => { event.preventDefault(); setEntering(false) }}>
    <h2 className="text-2xl font-bold">Enter your results</h2>
    <p className="text-sm leading-6">Copy each test, value and unit exactly. Leave missing ranges and flags blank. Your entries stay in this view unless you request local question selection.</p>
    {rows.map((row, i) => <fieldset key={i} className="grid gap-3 rounded-2xl border bg-card p-4 sm:grid-cols-2">
      <legend className="px-1 font-semibold">Result {i + 1}</legend>
      {(Object.keys(fields) as (keyof typeof fields)[]).map(field => <label key={field} className="text-sm font-medium">
        {fields[field]}{(field === "name" || field === "value") && " (required)"}
        <Input className="mt-1" maxLength={100} value={row[field]} required={field === "name" || field === "value"}
          onChange={event => edit(i, field, event.target.value)} />
      </label>)}
      {rows.length > 1 && <Button type="button" className="self-end" variant="outline" onClick={() => setRows(current => current.filter((_, j) => j !== i))}>Remove result {i + 1}</Button>}
    </fieldset>)}
    <div className="flex flex-wrap gap-3">
      <Button type="button" disabled={rows.length >= 50} variant="outline" onClick={() => setRows(current => [...current, blankFinding()])}>Add another result</Button>
      <Button type="submit" disabled={rows.some(row => !row.name.trim() || !row.value.trim())}>Show my report guide</Button>
      <Button type="button" variant="link" onClick={reset}>Cancel</Button>
    </div>
    <p className="text-xs text-muted-foreground">For education only. Follow urgent instructions on your original report right away.</p>
  </form>

  return <div className="space-y-6 [overflow-wrap:anywhere]">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-sm font-medium text-muted-foreground">{sample ? "A fictional example" : manual ? "Manual entry" : "Your report"} · {report.measured || "Date not listed"}</p><h2 className="mt-1 text-2xl font-bold">Here’s what we found</h2></div><Button variant="outline" onClick={reset}>Start over</Button></div>
    {report.warning && <p role="alert" className="rounded-2xl border border-amber-400/50 bg-amber-50 p-4 text-sm text-amber-950 dark:bg-amber-950/30 dark:text-amber-100">{report.warning}</p>}
    <section className="rounded-3xl border bg-sky-50/70 p-4 dark:bg-sky-950/20"><p className="text-sm leading-6"><strong>{rows.length} {rows.length === 1 ? "result" : "results"} {manual ? "entered" : "extracted"}.</strong> Compare the details with your original report. Open any result below to correct a misread line. Range labels are calculated from the printed interval.</p></section>
      <section className="rounded-3xl border bg-card p-5 sm:p-6"><div className="flex items-center gap-2"><Sparkles size={18} className="text-violet-600" aria-hidden /><h3 className="text-lg font-semibold">The quick read</h3></div>
        <p className="mt-3 text-sm leading-6">{guide.summary}</p>
        <div className="mt-4 grid grid-cols-3 gap-2">{[["Results", rows.length, "bg-violet-50 dark:bg-violet-950/30"], ["Outside range", outside, "bg-amber-50 dark:bg-amber-950/30"], ["Double-check", check, "bg-sky-50 dark:bg-sky-950/30"]].map(([label, count, color]) => <div key={String(label)} className={`rounded-2xl p-3 sm:p-4 ${color}`}><strong className="block text-2xl tabular-nums">{count}</strong><span className="text-xs sm:text-sm">{label}</span></div>)}</div>
       </section>
      <section className="space-y-4 rounded-3xl border bg-card p-5 sm:p-6">
        <h3 className="text-lg font-semibold">What this report can tell you</h3>
        <p className="text-xs text-muted-foreground">{guide.source} / Based on the lines shown here. Verify them with the original report.</p>
        {guide.observations.map(({ tests, text }, i) => <div key={i} className="rounded-2xl bg-muted/60 p-4 text-sm leading-6">
          <strong>{tests.join(" / ")}</strong><p>{text}</p>
        </div>)}
        <div className="rounded-2xl bg-sky-50 p-4 text-sm leading-6 dark:bg-sky-950/30">
          <h4 className="font-semibold">What to check</h4>
          <ul className="mt-2 list-disc space-y-1 pl-5">{guide.limits.map((limit, i) => <li key={i}>{limit}</li>)}</ul>
        </div>
      </section>
      <section className="rounded-3xl border bg-card p-5 sm:p-6"><h3 className="text-lg font-semibold">{manual ? "Your entered results" : "Your extracted results"}</h3><p className="mt-1 text-sm text-muted-foreground">Open a result to check or correct its details.</p>{manual && <Button variant="outline" className="mt-3" onClick={() => { invalidate(); setDone([]); setEntering(true) }}>Add or remove results</Button>}<div className="mt-4 grid gap-2">{rows.map((row, i) => <details key={i} className="group rounded-2xl border bg-background"><summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3 p-4"><span><strong>{row.name || "Unnamed test"}</strong><span className="mt-1 block text-sm text-muted-foreground">{row.value} {row.unit} · range {row.range || "not found"}{row.flag && ` / flag: ${row.flag}`}</span></span><span className={`rounded-full px-3 py-1 text-xs font-semibold ${statuses[i] === "In range" ? "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200" : statuses[i] === "Check report" ? "bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-200" : "bg-amber-100 text-amber-950 dark:bg-amber-950 dark:text-amber-200"}`}>{statuses[i]}</span></summary><p className="px-4 pb-4 text-sm">{testNotes[panelName(row.name) || ""] || "Ask your clinician what this test measures."}</p><div className="grid gap-3 border-t p-4 sm:grid-cols-2">{(Object.keys(fields) as (keyof typeof fields)[]).map(field => <label key={field} className="text-xs font-medium text-muted-foreground">{fields[field]}<Input className="mt-1 bg-card text-foreground" maxLength={100} value={row[field]} onChange={e => edit(i, field, e.target.value)} /></label>)}<p className="sm:col-span-2 text-xs leading-5 text-muted-foreground">{manual ? "Entered manually." : <>Original: {row.source} / page {row.page}.</>} Any edits apply only to this view.</p></div></details>)}</div></section>
      <section className="space-y-4 rounded-3xl border bg-violet-50 p-5 dark:bg-violet-950/30 sm:p-6">
        <h3 className="text-lg font-semibold">Questions to take to your clinician</h3>
        <p className="text-sm text-muted-foreground">Open a question for an instant explanation based on these results.</p>
        <ol className="space-y-2 text-sm leading-6">
          {questions.map((q, i) => <li key={q} className="rounded-xl border bg-background/80">
            <button type="button" className="flex w-full items-start gap-3 rounded-xl p-3 text-left hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
              aria-expanded={opened === q} aria-controls={`report-answer-${i}`}
              onClick={() => {
                if (busy) {
                  pending.current?.abort()
                  pending.current = undefined
                  setBusy(false)
                }
                setShowPick(false)
                setOpened(opened === q ? undefined : q)
              }}>
              <span aria-hidden="true">{i + 1}.</span>
              <span className="flex-1 font-medium">{q}{q === selected && <strong className="ml-2 text-xs text-muted-foreground">Local model pick</strong>}</span>
              <span aria-hidden="true" className="text-lg">{opened === q ? "-" : "+"}</span>
            </button>
            <div id={`report-answer-${i}`} hidden={opened !== q} className="border-t p-4">
              {opened === q && answerFor(q)}
            </div>
          </li>)}
        </ol>
        {candidates.length > 0 && <div className="space-y-3 border-t pt-4">
          <label className="block text-sm font-medium">What would you like to focus on?
            <select className="mt-2 block w-full max-w-md rounded-xl border bg-background p-2" value={goal}
              onChange={e => { invalidate(); setGoal(e.target.value); setDone(current => current.filter(i => i !== 3)) }}>
              {goals.map(g => <option key={g}>{g}</option>)}
            </select>
          </label>
          {canRank && <>
          <p className="text-xs leading-5 text-muted-foreground">Confirm the results above to let the local model choose a question for your focus. Answers use built-in reference notes and the displayed results.</p>
          <Button type="button" className="h-auto whitespace-normal" disabled={busy} onClick={chooseQuestion}>{busy ? "Choosing a question..." : "Confirm results and show an answer"}</Button>
          <div role="status" aria-live="polite" aria-atomic="true">
            {busy && <p className="text-sm">You can also open any question above for an instant answer.</p>}
            {showPick && <div className="space-y-3 rounded-xl border bg-background p-4 text-sm leading-6">
              <p className="text-xs text-muted-foreground">{selected ? "Question selected by the local model" : "Built-in question for your focus"}</p>
              <h4 className="font-semibold">{selected || candidates[0]}</h4>
              {answerFor(selected || candidates[0])}
            </div>}
          </div>
          </>}
        </div>}
      </section>
      <section className="rounded-3xl border bg-gradient-to-br from-emerald-50 to-cyan-50 p-5 dark:from-emerald-950/30 dark:to-cyan-950/20 sm:p-6"><div className="flex items-center gap-2"><Heart size={18} className="text-emerald-700" aria-hidden /><h3 className="text-lg font-semibold">A gentle 7-day plan</h3></div><p className="mt-1 text-sm leading-6 text-muted-foreground">Small steps to help you feel prepared. Follow urgent instructions on the report right away. Edits to results reset this checklist.</p><ol className="mt-4 grid gap-2 sm:grid-cols-2">{tasks.map(([day, title], i) => <li key={day} className="flex gap-3 rounded-2xl border border-white/70 bg-card/80 p-3"><button type="button" aria-label={`${done.includes(i) ? "Mark incomplete" : "Mark complete"}: ${day}`} aria-pressed={done.includes(i)} onClick={() => setDone(current => current.includes(i) ? current.filter(n => n !== i) : [...current, i])} className={`mt-0.5 grid size-7 shrink-0 place-items-center rounded-full border text-xs font-bold ${done.includes(i) ? "border-emerald-700 bg-emerald-700 text-white" : "bg-background"}`}>{done.includes(i) ? <Check size={15} aria-hidden /> : i + 1}</button><div><strong className="text-xs uppercase tracking-wide text-emerald-800 dark:text-emerald-300">{day}</strong><p className="mt-1 text-sm leading-5">{title}</p></div></li>)}</ol><p className="mt-3 text-xs text-muted-foreground">{done.length} of 7 steps done · Progress stays in this page.</p></section>
    <p className="text-xs leading-5 text-muted-foreground">For education only. Extraction and question selection can be inaccurate; lab results need interpretation by a qualified clinician. Follow urgent instructions on the original report.</p>
  </div>
}
