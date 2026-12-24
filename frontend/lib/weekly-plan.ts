import { useCallback } from "react"
import { useAuth } from "@/components/auth-provider"

const suggestions = {
  reflect: "Write down one thing that helped you feel good",
  pause: "Make time for a quiet five-minute break",
  routine: "Pick one small habit to try this week",
  prepare: "List one question for your next appointment",
  chat: "Choose one chat answer to double-check with a clinician",
  documents: "Compare your report summary with the original",
  assessment: "Note a question about your assessment for your clinician",
  trends: "Check the dates and values behind your chart",
}
type Topic = keyof typeof suggestions
type Tool = "chat" | "documents" | "assessment" | "trends"
type Task = { id: string; title: string; due: string; completed: string | null; topic?: Topic; dismissed?: boolean }
type Feedback = Partial<Record<Topic, { done: number; skipped: number; restWeek?: string }>>
export type Plan = { week: string; tasks: Task[]; feedback: Feedback }
export const emptyPlan: Plan = { week: "", tasks: [], feedback: {} }
export const activityKey = (id: string) => `medprompt:tool-use:v1:${id}`

type Usage = Partial<Record<Tool, { count: number; last: number }>>
function usage(id: string): Usage {
  return JSON.parse(localStorage.getItem(activityKey(id)) || "{}") ?? {}
}

export function useRecordTool(tool: Tool) {
  const id = useAuth().user?.id
  return useCallback(() => {
    if (!id) return
    try {
      const events = usage(id)
      const last = events[tool]
      const now = Date.now()
      const count = last && now - last.last < 28 * 86400000 ? last.count : 0
      events[tool] = { count: Math.min(count + 1, 10), last: now }
      localStorage.setItem(activityKey(id), JSON.stringify(events))
    } catch { /* An unavailable recommendation history must not interrupt a tool. */ }
  }, [id, tool])
}

export function readPlan(raw: string | null): Plan {
  if (!raw) return emptyPlan
  const saved = JSON.parse(raw)
  // Keep existing hand-written reminders during migration.
  const plan = Array.isArray(saved) ? { ...emptyPlan, tasks: saved } : saved
  if (!Array.isArray(plan?.tasks) || !plan.feedback || !plan.tasks.every((item: Task) =>
    item && typeof item.id === "string" && typeof item.title === "string" && typeof item.due === "string" &&
    (item.completed === null || typeof item.completed === "string"))) throw new Error("Invalid checklist")
  return plan
}

export function recommend(plan: Plan, userId: string, days: string[]): Plan {
  const week = days[0]
  const feedback = { ...plan.feedback }
  const tasks = plan.tasks.filter(task => {
    if (plan.week === week || (!task.dismissed && (!task.completed || task.completed >= week))) return true
    if (task.topic) {
      const prior = feedback[task.topic] ?? { done: 0, skipped: 0 }
      feedback[task.topic] = { done: prior.done + Number(!!task.completed), skipped: prior.skipped + Number(!task.completed), restWeek: week }
    }
    return false
  })

  // Beta-Bernoulli posterior mean: learn completion likelihood for each prompt.
  function score(topic: Topic) {
    const { done, skipped, restWeek } = feedback[topic] ?? { done: 0, skipped: 0 }
    if (restWeek === week) return 0
    return (1 + done) / (2 + done + skipped)
  }
  const events = usage(userId)
  const tools: Tool[] = ["chat", "documents", "assessment", "trends"]
  const starters: Topic[] = ["reflect", "pause", "routine", "prepare"]
  function relevance(tool: Tool) {
    const event = events[tool]
    if (!event) return 0
    const age = (Date.now() - event.last) / 86400000
    return age > 28 ? 0 : score(tool) * Math.log2(1 + event.count) * 2 ** (-age / 7)
  }
  const ranked = tools.filter(tool => relevance(tool) > 0)
    .sort((a, b) => relevance(b) - relevance(a))
  function add(topic: Topic) {
    if (tasks.some(task => task.topic === topic || task.title === suggestions[topic])) return
    tasks.push({ id: `${week}-${topic}`, topic, title: suggestions[topic], completed: null, due: days[6] })
  }
  // Reserve space for new activity without replacing or resurrecting this week's tasks.
  for (const tool of ranked) {
    if (tasks.length >= 4) break
    add(tool)
  }
  if (plan.week !== week) {
    for (const topic of starters.sort((a, b) => score(b) - score(a))) {
      if (tasks.length >= 2) break
      add(topic)
    }
  }
  return { week, tasks, feedback }
}
