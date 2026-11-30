"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Activity, Check, Scale } from "lucide-react"
import { PageWrapper } from "@/components/page-wrapper"
import { TrendCard, type Reading } from "@/components/trend-card"

type Metric = "glucose" | "bmi"

const toReadings = (rows: [string, string][]): Reading[] => rows.map(([date, value], id) => ({ id, date, value }))

const trackingTips = [
  "Measure at consistent times",
  "Keep a regular schedule",
  "Note any symptoms",
  "Track medication timing",
  "Consult your doctor regularly",
]

export default function Visualization() {
  const [charts, setCharts] = useState<Record<Metric, any>>({ glucose: null, bmi: null })
  const [readings, setReadings] = useState<Record<Metric, Reading[]>>({
    glucose: toReadings([
      ["2025-06-20", "110"],
      ["2025-06-21", "120"],
      ["2025-06-22", "135"],
    ]),
    bmi: toReadings([
      ["2025-06-01", "22.5"],
      ["2025-06-08", "24.0"],
      ["2025-06-15", "25.2"],
    ]),
  })
  const [loading, setLoading] = useState<Record<Metric, boolean>>({ glucose: false, bmi: false })
  const [errors, setErrors] = useState<Record<Metric, string>>({ glucose: "", bmi: "" })

  const setError = (metric: Metric, message: string) => setErrors((prev) => ({ ...prev, [metric]: message }))

  const loadChart = async (metric: Metric, init: RequestInit | undefined, failure: string) => {
    setLoading((prev) => ({ ...prev, [metric]: true }))
    setError(metric, "")
    try {
      const res = await fetch(`http://localhost:8000/ml/visualize/${metric}`, init)
      if (!res.ok) throw new Error(`Server error: ${res.status}`)
      const data = await res.json()
      const chart = JSON.parse(data.chart)
      setCharts((prev) => ({ ...prev, [metric]: chart }))
    } catch (err) {
      console.error(`${metric} chart fetch failed:`, err)
      setError(metric, failure)
    } finally {
      setLoading((prev) => ({ ...prev, [metric]: false }))
    }
  }

  useEffect(() => {
    // Load initial glucose chart
    loadChart("glucose", undefined, "Could not load the glucose chart. Please check if the server is running.")
  }, [])

  const generate = (metric: Metric, failure: string) => {
    const rows = readings[metric]
    if (rows.some((r) => !r.date || r.value.trim() === "" || !Number.isFinite(Number(r.value)))) {
      setError(metric, "Each reading needs a date and a value. Complete or remove the unfinished rows.")
      return
    }

    const sorted = [...rows].sort((a, b) => a.date.localeCompare(b.date))
    loadChart(
      metric,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          [metric]: sorted.map((r) => Number(r.value)),
          timestamps: sorted.map((r) => r.date),
        }),
      },
      failure,
    )
  }

  const cardProps = (metric: Metric) => ({
    readings: readings[metric],
    onReadingsChange: (rows: Reading[]) => setReadings((prev) => ({ ...prev, [metric]: rows })),
    chart: charts[metric],
    loading: loading[metric],
    error: errors[metric],
    onDismissError: () => setError(metric, ""),
  })

  return (
    <PageWrapper title="Health visualizations" description="Track your health metrics and see how they trend over time.">
      <div className="space-y-6">
        <TrendCard
          {...cardProps("glucose")}
          title="Glucose trend"
          description="Monitor your glucose levels over time."
          icon={Activity}
          color="teal"
          seriesName="Glucose"
          axisTitle="mg/dL"
          valueLabel="mg/dL"
          ranges={[
            { label: "Normal", value: "70-100 mg/dL" },
            { label: "Pre-diabetes", value: "100-125 mg/dL" },
            { label: "Diabetes", value: "≥126 mg/dL" },
          ]}
          onGenerate={() => generate("glucose", "Failed to generate glucose chart")}
        />

        <TrendCard
          {...cardProps("bmi")}
          title="BMI trend"
          description="Track your Body Mass Index changes over time."
          icon={Scale}
          color="blue"
          seriesName="BMI"
          axisTitle="kg/m²"
          valueLabel="BMI"
          ranges={[
            { label: "Underweight", value: "<18.5" },
            { label: "Normal", value: "18.5-24.9" },
            { label: "Overweight", value: "25-29.9" },
            { label: "Obese", value: "≥30" },
          ]}
          onGenerate={() => generate("bmi", "Failed to generate BMI chart")}
        />

        <Card>
          <CardHeader className="pb-3 sm:pb-3">
            <CardTitle>Tracking tips</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-2 lg:grid-cols-3">
              {trackingTips.map((tip) => (
                <li key={tip} className="flex items-center gap-2">
                  <Check className="h-4 w-4 shrink-0 text-primary" />
                  {tip}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>
    </PageWrapper>
  )
}
