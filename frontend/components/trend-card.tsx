"use client"

import { useRef, type ComponentType, type FormEvent } from "react"
import dynamic from "next/dynamic"
import { useTheme } from "next-themes"
import { Loader2, LineChart, Plus, Trash2 } from "lucide-react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { ErrorAlert } from "@/components/ui/alert"
import { EmptyState } from "@/components/ui/empty-state"
import { SkeletonLines } from "@/components/ui/skeleton-lines"

const Plot = dynamic(() => import("react-plotly.js"), { ssr: false }) as ComponentType<any>

export interface Reading {
  id: number
  date: string
  value: string
}

// Series colors are stepped separately for each surface so both keep enough contrast.
const seriesColors = {
  teal: { light: "#0d9488", dark: "#14a596" },
  blue: { light: "#2a78d6", dark: "#3987e5" },
}

const chartInk = {
  light: { text: "#55606e", grid: "#e8ecef", axis: "#cbd2d8", surface: "#ffffff", tooltip: "#17202b" },
  dark: { text: "#9ba5b3", grid: "#222831", axis: "#39414d", surface: "#13161c", tooltip: "#f0f3f6" },
}

interface TrendCardProps {
  title: string
  description: string
  icon: ComponentType<{ className?: string }>
  color: keyof typeof seriesColors
  seriesName: string
  axisTitle: string
  valueLabel: string
  ranges: { label: string; value: string }[]
  readings: Reading[]
  onReadingsChange: (readings: Reading[]) => void
  onGenerate: () => void
  chart: { data: any[] } | null
  loading: boolean
  error: string
  onDismissError: () => void
}

export function TrendCard({
  title,
  description,
  icon: Icon,
  color,
  seriesName,
  axisTitle,
  valueLabel,
  ranges,
  readings,
  onReadingsChange,
  onGenerate,
  chart,
  loading,
  error,
  onDismissError,
}: TrendCardProps) {
  const { resolvedTheme } = useTheme()
  const mode = resolvedTheme === "dark" ? "dark" : "light"
  const ink = chartInk[mode]
  const line = seriesColors[color][mode]
  const nextId = useRef(readings.length)

  const update = (id: number, patch: Partial<Reading>) =>
    onReadingsChange(readings.map((r) => (r.id === id ? { ...r, ...patch } : r)))

  const addReading = () =>
    onReadingsChange([...readings, { id: nextId.current++, date: "", value: "" }])

  const submit = (e: FormEvent) => {
    e.preventDefault()
    onGenerate()
  }

  const axis = { gridcolor: ink.grid, linecolor: ink.axis, zeroline: false, automargin: true }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Icon className="h-[18px] w-[18px] text-primary" />
          {title}
        </CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="min-w-0 space-y-4 lg:col-span-2">
            <div className="min-h-[320px]">
              {chart ? (
                <Plot
                  // Keep the data from the API and restyle it to match the app theme.
                  data={chart.data.map((trace) => ({
                    ...trace,
                    name: seriesName,
                    mode: "lines+markers",
                    line: { color: line, width: 2 },
                    marker: { color: line, size: 9, line: { color: ink.surface, width: 2 } },
                    hovertemplate: "%{y}<extra></extra>",
                  }))}
                  layout={{
                    autosize: true,
                    height: 320,
                    margin: { l: 48, r: 16, t: 32, b: 32 },
                    paper_bgcolor: "rgba(0,0,0,0)",
                    plot_bgcolor: "rgba(0,0,0,0)",
                    font: { family: "var(--font-sans), system-ui, sans-serif", size: 12, color: ink.text },
                    showlegend: false,
                    hovermode: "x unified",
                    hoverlabel: { bgcolor: ink.surface, bordercolor: ink.axis, font: { color: ink.tooltip } },
                    xaxis: { ...axis, type: "date", showgrid: false, hoverformat: "%b %-d, %Y", tickformat: "%b %-d" },
                    yaxis: { ...axis, title: { text: axisTitle } },
                    modebar: { bgcolor: "rgba(0,0,0,0)", color: ink.text, activecolor: line },
                  }}
                  config={{
                    displaylogo: false,
                    responsive: true,
                    displayModeBar: true,
                    modeBarButtons: [["toImage"]],
                  }}
                  style={{ width: "100%", height: "320px" }}
                  useResizeHandler
                />
              ) : loading ? (
                <div className="flex h-[320px] items-center">
                  <SkeletonLines label="Generating chart" />
                </div>
              ) : (
                <EmptyState icon={LineChart} title="No chart yet" className="h-[320px] rounded-xl bg-muted/40">
                  Add your readings and generate the chart.
                </EmptyState>
              )}
            </div>
            <dl className="flex flex-wrap gap-2">
              {ranges.map((range) => (
                <div key={range.label} className="rounded-lg bg-muted/70 px-3 py-1.5 text-xs">
                  <dt className="inline text-muted-foreground">{range.label} </dt>
                  <dd className="inline font-semibold">{range.value}</dd>
                </div>
              ))}
            </dl>
          </div>

          <form onSubmit={submit} className="flex flex-col gap-3">
            <div className="grid grid-cols-[1fr_5.5rem_2rem] gap-2 text-xs font-semibold text-muted-foreground">
              <span>Date</span>
              <span>{valueLabel}</span>
            </div>
            <ul className="scrollbar-thin -m-1 max-h-64 space-y-2 overflow-y-auto p-1">
              {readings.map((reading, index) => (
                <li key={reading.id} className="grid grid-cols-[1fr_5.5rem_2rem] items-center gap-2">
                  <Input
                    type="date"
                    value={reading.date}
                    onChange={(e) => update(reading.id, { date: e.target.value })}
                    aria-label={`${seriesName} reading ${index + 1} date`}
                    className="min-w-0 px-2"
                  />
                  <Input
                    type="number"
                    inputMode="decimal"
                    step="any"
                    min="0"
                    value={reading.value}
                    onChange={(e) => update(reading.id, { value: e.target.value })}
                    aria-label={`${seriesName} reading ${index + 1} value`}
                    className="px-2"
                  />
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    onClick={() => onReadingsChange(readings.filter((r) => r.id !== reading.id))}
                    disabled={readings.length === 1}
                    aria-label={`Remove reading ${index + 1}`}
                  >
                    <Trash2 />
                  </Button>
                </li>
              ))}
            </ul>
            <Button variant="outline" size="sm" onClick={addReading} className="border-dashed">
              <Plus />
              Add reading
            </Button>
            <ErrorAlert message={error} onDismiss={onDismissError} />
            <Button type="submit" disabled={loading} className="mt-auto">
              {loading ? <Loader2 className="animate-spin" /> : <LineChart />}
              {loading ? "Generating..." : "Generate chart"}
            </Button>
          </form>
        </div>
      </CardContent>
    </Card>
  )
}
