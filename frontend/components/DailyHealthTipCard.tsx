"use client"

import { useCallback, useState, useEffect } from "react"
import { Lightbulb, RefreshCw } from "lucide-react"
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { SkeletonLines } from "@/components/ui/skeleton-lines"
import { cn } from "@/lib/utils"

export default function DailyHealthTipCard() {
  const [tip, setTip] = useState("")
  const [source, setSource] = useState("")
  const [loading, setLoading] = useState(true)

  const fetchTip = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch("http://localhost:8000/api/tips/daily")
      if (!res.ok) throw new Error(`Server error: ${res.status}`)
      const data = await res.json()
      setTip(data.tip)
      setSource(data.source)
    } catch (err) {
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
    <Card className="border-primary/20 bg-primary/5">
      <CardHeader className="flex-row items-center justify-between space-y-0 pb-3 sm:pb-3">
        <CardTitle className="flex items-center gap-2">
          <Lightbulb className="h-[18px] w-[18px] text-primary" />
          Daily health tip
        </CardTitle>
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          onClick={fetchTip}
          disabled={loading}
          aria-label="Show another tip"
          title="Show another tip"
        >
          <RefreshCw className={cn(loading && "animate-spin")} />
        </Button>
      </CardHeader>
      <CardContent>
        {loading && !tip ? (
          <SkeletonLines label="Loading tip" />
        ) : (
          <figure aria-live="polite">
            <blockquote className="text-sm leading-relaxed">{tip}</blockquote>
            <figcaption className="mt-2 text-xs text-muted-foreground">Source: {source}</figcaption>
          </figure>
        )}
      </CardContent>
    </Card>
  )
}
