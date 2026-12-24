"use client"

import { useEffect, useRef, useState } from "react"
import { Bell, Check, ClipboardCheck, Sparkles, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { cn } from "@/lib/utils"

import { activityKey, emptyPlan, readPlan, recommend, type Plan } from "@/lib/weekly-plan"

function localDay(date: Date) {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-")
}

function weekDays(today: string) {
  const start = new Date(`${today}T12:00:00`)
  start.setDate(start.getDate() - (start.getDay() + 6) % 7)
  return Array.from({ length: 7 }, (_, i) => {
    const date = new Date(start)
    date.setDate(date.getDate() + i)
    return {
      day: localDay(date),
      label: date.toLocaleDateString("en-US", { weekday: "short", day: "numeric", month: "short" }),
      short: date.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
    }
  })
}

export default function WeeklyChecklist({ userId }: { userId: string }) {
  const storageKey = `medprompt:weekly:v1:${userId}`
  const [plan, setPlan] = useState(emptyPlan)
  const [today, setToday] = useState(() => localDay(new Date()))
  const [unsaved, setUnsaved] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)
  const days = weekDays(today)

  useEffect(() => {
    function load() {
      try {
        const raw = localStorage.getItem(storageKey)
        const next = recommend(readPlan(raw), userId, weekDays(today).map(day => day.day))
        setPlan(next)
        const encoded = JSON.stringify(next)
        if (encoded !== raw) localStorage.setItem(storageKey, encoded)
        setUnsaved(false)
      } catch { setUnsaved(true) }
    }
    function sync(event: StorageEvent) {
      if (event.key === storageKey || event.key === activityKey(userId) || event.key === null) load()
    }
    function updateDay() { setToday(localDay(new Date())) }
    load()
    const timer = window.setInterval(updateDay, 30000)
    window.addEventListener("focus", updateDay)
    window.addEventListener("storage", sync)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener("focus", updateDay)
      window.removeEventListener("storage", sync)
    }
  }, [storageKey, userId, today])

  const visible = plan.tasks.filter(task => !task.dismissed)
  const open = visible.filter(task => !task.completed)
  const done = visible.length - open.length
  const overdue = open.filter(task => task.due < today).length
  const dueToday = open.filter(task => task.due === today).length

  function save(tasks: Plan["tasks"]) {
    const next = { ...plan, tasks }
    setPlan(next)
    try {
      localStorage.setItem(storageKey, JSON.stringify(next))
      setUnsaved(false)
    } catch { setUnsaved(true) }
  }

  return (
    <Card className="min-w-0 p-5 sm:p-6">
      <section aria-labelledby="weekly-heading">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="grid h-10 w-10 -rotate-6 place-items-center rounded-xl border border-violet-200 bg-violet-100 text-violet-800 shadow-soft dark:border-violet-800 dark:bg-violet-950 dark:text-violet-300"><ClipboardCheck className="h-5 w-5" aria-hidden="true" /></span>
          <span className="rounded-full border bg-muted/50 px-3 py-1 text-xs font-medium">{days[0].short} – {days[6].short}</span>
        </div>
        <div className="mt-5 flex flex-wrap items-baseline justify-between gap-1">
          <h2 ref={heading} tabIndex={-1} id="weekly-heading" className="text-xl font-semibold tracking-tight">My weekly checklist</h2>
          <span className="text-xs font-medium text-muted-foreground">{done}/{visible.length} done</span>
        </div>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted" aria-hidden="true">
          <div className="h-full rounded-full bg-emerald-500 motion-safe:transition-[width]" style={{ width: `${visible.length ? done / visible.length * 100 : 0}%` }} />
        </div>
        <div role="status" className={cn("mt-4 flex items-center gap-2 rounded-2xl border p-3 text-xs font-medium leading-5", open.length
          ? "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-200"
          : "border-emerald-100 bg-emerald-50 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200")}>
          {open.length ? <Bell className="h-4 w-4 shrink-0 rotate-12" aria-hidden="true" /> : <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />}
          {!plan.week ? "Preparing your week…" : !visible.length ? "No reminders for now." : !open.length ? "All crossed off. Nice work!" :
            [`${open.length} left`, overdue && `${overdue} overdue`, dueToday && `${dueToday} due today`].filter(Boolean).join(" · ")}
        </div>
        <ul className="mt-2 divide-y">
          {visible.map(task => (
            <li key={task.id} className="flex items-center gap-1 py-1">
              <label className="flex min-h-12 min-w-0 flex-1 cursor-pointer items-center gap-3 py-2">
                <span className="relative shrink-0">
                  <input type="checkbox" aria-label={task.title} aria-describedby={`due-${task.id}`} checked={!!task.completed} onChange={() => save(plan.tasks.map(item => item.id === task.id ? { ...item, completed: item.completed ? null : today } : item))} className="peer block h-6 w-6 cursor-pointer appearance-none rounded-lg border-2 border-violet-500 bg-violet-50 checked:border-emerald-700 checked:bg-emerald-700 dark:bg-violet-950 dark:checked:bg-emerald-700 forced-colors:appearance-auto" />
                  <Check aria-hidden="true" className="pointer-events-none absolute inset-1 hidden h-4 w-4 text-white peer-checked:block" />
                </span>
                <span className="min-w-0">
                  <span className={cn("block text-sm font-medium [overflow-wrap:anywhere]", task.completed && "text-muted-foreground line-through")}>{task.title}</span>
                  <span id={`due-${task.id}`} className={cn("block text-xs text-muted-foreground", !task.completed && task.due <= today && "text-amber-800 dark:text-amber-300")}>
                    {task.completed ? "Done" : task.due < today ? "Overdue" : task.due === today ? "Due today" : `Due ${days.find(day => day.day === task.due)?.label ?? task.due}`}
                  </span>
                </span>
              </label>
              <Button size="icon" variant="ghost" className="shrink-0" aria-label={`Remove ${task.title}`} onClick={() => {
                save(plan.tasks.map(item => item.id === task.id ? { ...item, dismissed: true } : item))
                heading.current?.focus()
              }}><X aria-hidden="true" /></Button>
            </li>
          ))}
        </ul>
        {unsaved ? <p role="alert" className="mt-3 text-xs">Can’t save in this browser. Changes may be lost on refresh.</p> :
          <p className="mt-3 text-xs leading-5 text-muted-foreground">Saved in this browser. Unfinished tasks stay here as reminders next week.</p>}
      </section>
    </Card>
  )
}
