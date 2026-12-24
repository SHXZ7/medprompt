"use client"

import dynamic from "next/dynamic"
import { useRef, useState } from "react"
import { useTheme } from "next-themes"
import type { Config, Layout, PlotData } from "plotly.js"
import { Activity, ArrowRightLeft, Calculator, Download, LineChart } from "lucide-react"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { SkeletonLines } from "@/components/ui/skeleton-lines"
import { metrics, type Metric, type Reading } from "@/lib/readings"

interface PlotProps {
  data: Partial<PlotData>[]
  layout: Partial<Layout>
  config: Partial<Config>
  style: React.CSSProperties
  useResizeHandler: boolean
  onInitialized: (figure: unknown, graph: HTMLElement) => void
}

const loadPlotly = () => import("plotly.js/dist/plotly-basic.min").then(module => module.default)
const Plot = dynamic<PlotProps>(async () => {
  const [{ default: createPlot }, plotly] = await Promise.all([import("react-plotly.js/factory"), loadPlotly()])
  return createPlot<PlotProps>(plotly)
}, {
  ssr: false,
  loading: () => <div className="flex h-80 items-center"><SkeletonLines label="Loading chart" /></div>,
})

type Field = "value" | "diastolic"
const format = (n: number) => Number(n.toFixed(2)).toString()

export function TrendCard({ metric, rows, practice }: { metric: Metric; rows: Reading[]; practice: boolean }) {
  const dark = useTheme().resolvedTheme === "dark"
  const graph = useRef<HTMLElement | null>(null)
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  const { name, unit } = metrics[metric]
  const pressure = metric === "pressure"
  const fields: Field[] = pressure ? ["value", "diastolic"] : ["value"]
  const series = fields.map(field => rows.map(row => Number(row[field])))
  const summary = (fn: (values: number[]) => string) => rows.length ? series.map(fn).join("/") : "—"
  const stats = [
    { label: "Latest", icon: Activity, value: summary(v => format(v[v.length - 1])), color: "border-blue-200 bg-blue-50 text-blue-950 dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-100" },
    { label: "Average", icon: Calculator, value: summary(v => format(v.reduce((a, b) => a + b, 0) / v.length)), color: "border-violet-200 bg-violet-50 text-violet-950 dark:border-violet-900 dark:bg-violet-950/40 dark:text-violet-100" },
    { label: "First to latest", icon: ArrowRightLeft, value: rows.length < 2 ? "—" : summary(v => {
      const change = v[v.length - 1] - v[0]
      return (change > 0 ? "+" : "") + format(change)
    }), color: "border-teal-200 bg-teal-50 text-teal-950 dark:border-teal-900 dark:bg-teal-950/40 dark:text-teal-100" },
  ]
  const colors = dark ? ["#86b5ff", "#c1a5ff"] : ["#155bd9", "#7640c6"]
  const text = dark ? "#cbd5e1" : "#475569"
  const surface = dark ? "#13161c" : "#ffffff"
  async function download() {
    if (!graph.current) return
    setFailed(false)
    try {
      const plotly = await loadPlotly()
      await plotly.downloadImage(graph.current, { format: "png", width: 1200, height: 640, filename: `medprompt-${practice ? "practice-" : ""}${metric}` })
    } catch { setFailed(true) }
  }

  return <>
    <div className="grid gap-3 sm:grid-cols-3">
      {stats.map(stat => <Card key={stat.label} className={`flex flex-wrap items-center justify-between gap-2 rounded-3xl p-4 shadow-soft sm:block sm:p-5 ${stat.color}`}>
        <div className="flex items-center gap-2 text-sm font-medium"><span className="grid h-8 w-8 -rotate-6 place-items-center rounded-xl border border-current/20 bg-background/60"><stat.icon aria-hidden className="h-4 w-4" /></span>{stat.label}</div>
        <p className="flex flex-wrap items-baseline gap-2 sm:mt-3"><strong className="break-all text-2xl font-semibold tracking-tight lg:text-3xl">{stat.value}</strong><span className="text-xs">{unit}</span></p>
      </Card>)}
    </div>
    <Card className="min-w-0 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div><h2 className="text-xl font-semibold tracking-tight">{name} trend</h2>
          <p role="status" className="text-sm text-muted-foreground">{rows.length} {rows.length === 1 ? "reading" : "readings"} · {unit}{pressure && " · Systolic / diastolic"}</p></div>
        {!!rows.length && <Button variant="outline" size="sm" disabled={!ready} onClick={download} aria-label={`Download ${name} chart`}><Download aria-hidden />Download PNG</Button>}
      </div>
      {failed && <p role="alert">Couldn’t export the chart. Try again.</p>}
      {!rows.length ? <div className="grid min-h-56 place-content-center justify-items-center gap-3 text-center text-sm text-muted-foreground"><LineChart aria-hidden className="h-9 w-9" />No readings here yet. Add one or change the filters.</div> :
        <figure className="mt-3 min-w-0 overflow-hidden rounded-2xl" aria-label={`${name} trend. Values are listed in reading history below.`}>
          <div aria-hidden="true"><Plot
            data={series.map((y, i) => ({
              type: "scatter", mode: "lines+markers", x: rows.map(row => row.measured_at), y,
              name: pressure ? (i ? "Diastolic" : "Systolic") : name,
              line: { color: colors[i], width: 2.5 }, marker: { size: 9, line: { color: surface, width: 2 } },
              text: rows.map(row => row.context), hovertemplate: `%{y} ${unit} %{text}<extra></extra>`,
            }))}
            layout={{
              height: 320, autosize: true, dragmode: false, hovermode: "x unified",
              paper_bgcolor: surface, plot_bgcolor: surface, font: { color: text, size: 12 },
              margin: { l: 48, r: 20, t: 32, b: 44 }, showlegend: pressure, legend: { orientation: "h" },
              xaxis: { type: "date", showgrid: false, automargin: true, hoverformat: "%b %-d, %Y %H:%M" },
              yaxis: { automargin: true, gridcolor: dark ? "#343c49" : "#e8ecef", zeroline: false, title: { text: unit } },
            }}
            config={{ responsive: true, displayModeBar: false, scrollZoom: false }}
            style={{ width: "100%", height: 320 }} useResizeHandler
            onInitialized={(_, element) => { graph.current = element; setReady(true) }}
          /></div>
        </figure>}
    </Card>
  </>
}
