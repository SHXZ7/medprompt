"use client"

import { useCallback, useState, useEffect } from "react"
import { Lightbulb, RefreshCw, Sparkles } from "lucide-react"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { SkeletonLines } from "@/components/ui/skeleton-lines"
import { cn } from "@/lib/utils"
import { apiFetch } from "@/lib/api"

export default function DailyHealthTipCard() {
  const [tip, setTip] = useState("")
  const [source, setSource] = useState("")
  const [loading, setLoading] = useState(true)

  const fetchTip = useCallback(async () => {
    setLoading(true)
    try {
      const res = await apiFetch("/api/tips/daily")
      if (!res.ok) throw new Error(`Server error: ${res.status}`)
      const data = await res.json()
      setTip(data.tip)
      setSource(data.source)
    } catch {
      setTip("Stay hydrated and take regular breaks.")
      setSource("Fallback")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchTip()
  }, [fetchTip])

  return (
    <Card className="relative min-w-0 border-amber-200 bg-amber-50 p-5 shadow-[0_5px_0_-1px_hsl(var(--card)),0_6px_0_0_hsl(var(--border)),0_16px_30px_-20px_hsl(var(--foreground)/0.2)] dark:border-amber-900/70 dark:bg-amber-950/30 sm:p-6">
      <span aria-hidden="true" className="pointer-events-none absolute -top-2 left-1/2 h-4 w-20 -translate-x-1/2 -rotate-3 border-x border-amber-300/30 bg-amber-200/80 dark:border-amber-700/30 dark:bg-amber-800/70" />
      <div className="flex items-center justify-between gap-2">
        <span className="grid h-10 w-10 -rotate-6 place-items-center rounded-xl border border-amber-200 bg-amber-100 text-amber-800 shadow-soft dark:border-amber-800 dark:bg-amber-900/60 dark:text-amber-300"><Lightbulb className="h-5 w-5" aria-hidden="true" /></span>
        <Button
          variant="ghost"
          size="icon"
          className="shrink-0 rounded-full text-amber-800 hover:bg-amber-100 dark:text-amber-300 dark:hover:bg-amber-900/60"
          onClick={fetchTip}
          disabled={loading}
          aria-label="Show another tip"
          title="Show another tip"
        >
          <RefreshCw className={cn(loading && "animate-spin")} aria-hidden="true" />
        </Button>
      </div>
      <p className="mt-5 text-[10px] font-semibold uppercase tracking-[0.16em] text-amber-800 dark:text-amber-300">A note for today</p>
      <h2 className="mt-1 text-lg font-semibold tracking-tight">Daily health tip</h2>
      <div className="mt-4" aria-busy={loading}>
        {loading && !tip ? (
          <SkeletonLines label="Loading tip" />
        ) : (
          <figure aria-live="polite" aria-atomic="true">
            <blockquote className="text-lg font-medium leading-8 tracking-[-0.02em]">{tip}</blockquote>
            <figcaption className="mt-4 text-[11px] leading-5 text-muted-foreground">{source === "Fallback" ? "Offline suggestion" : `Source: ${source}`}</figcaption>
          </figure>
        )}
      </div>
      <div className="mt-5 flex items-start gap-2 border-t border-amber-200/80 pt-3 text-[11px] leading-5 text-amber-900 dark:border-amber-800/60 dark:text-amber-200"><Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" /><p>A little inspiration, not personal medical advice.</p></div>
    </Card>
  )
}
