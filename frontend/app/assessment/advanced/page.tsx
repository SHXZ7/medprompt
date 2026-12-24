"use client"

import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ErrorAlert } from "@/components/ui/alert"
import { EmptyState } from "@/components/ui/empty-state"
import { SkeletonLines } from "@/components/ui/skeleton-lines"
import { Markdown } from "@/components/markdown"
import { RiskGauge } from "@/components/risk-gauge"
import { CalendarDays, Gauge, Lightbulb, Loader2, RotateCcw, Sparkles } from "lucide-react"
import { PageWrapper } from "@/components/page-wrapper"
import { cn } from "@/lib/utils"
import { apiFetch } from "@/lib/api"
import { useRecordTool } from "@/lib/weekly-plan"
import { ToolNote } from "@/components/tool-note"
import { useAuth } from "@/components/auth-provider"
import { useRouter } from "next/navigation"
import { shareScore } from "@/lib/chat"

const emptyForm = {
  Pregnancies: "",
  Glucose: "",
  BloodPressure: "",
  SkinThickness: "",
  Insulin: "",
  BMI: "",
  DiabetesPedigreeFunction: "",
  Age: "",
}

type FieldName = keyof typeof emptyForm

const example = {
  Age: "42", Pregnancies: "2", DiabetesPedigreeFunction: "0.351", BMI: "26.6",
  BloodPressure: "72", SkinThickness: "21", Glucose: "107", Insulin: "85",
}

// Non-missing limits observed in the training data, not clinical reference intervals.
const bounds: Record<FieldName, [number, number]> = {
  Age: [21, 81], Pregnancies: [0, 17], DiabetesPedigreeFunction: [0.078, 2.42],
  BMI: [18.2, 67.1], BloodPressure: [24, 122], SkinThickness: [7, 99],
  Glucose: [44, 199], Insulin: [14, 846],
}

interface Field {
  name: FieldName
  label: string
  unit?: string
  placeholder: string
  step?: string
}

const sections: { title: string; fields: Field[] }[] = [
  {
    title: "About you",
    fields: [
      { name: "Age", label: "Age", unit: "years", placeholder: "e.g. 45" },
      { name: "Pregnancies", label: "Pregnancies", placeholder: "e.g. 0" },
      {
        name: "DiabetesPedigreeFunction",
        label: "Diabetes pedigree function",
        placeholder: "e.g. 0.35",
        step: "0.001",
      },
    ],
  },
  {
    title: "Body measurements",
    fields: [
      { name: "BMI", label: "BMI", unit: "kg/m²", placeholder: "e.g. 24.5", step: "0.1" },
      { name: "BloodPressure", label: "Diastolic blood pressure", unit: "mmHg", placeholder: "e.g. 72" },
      { name: "SkinThickness", label: "Triceps skinfold", unit: "mm", placeholder: "e.g. 20" },
    ],
  },
  {
    title: "Blood work",
    fields: [
      { name: "Glucose", label: "2-hour plasma glucose", unit: "mg/dL", placeholder: "e.g. 110" },
      { name: "Insulin", label: "2-hour serum insulin", unit: "μU/mL", placeholder: "e.g. 85" },
    ],
  },
]

type Errors = Partial<Record<FieldName | "api" | "tips" | "plan", string>>

interface PlanDay {
  date: Date
  text: string
}

export default function Assessment() {
  const { user } = useAuth()
  const router = useRouter()
  const recordAssessment = useRecordTool("assessment")
  const [formData, setFormData] = useState(emptyForm)
  const [riskScore, setRiskScore] = useState<number | null>(null)
  const [sample, setSample] = useState(false)
  const requests = useRef<AbortController | null>(null)
  const resultRef = useRef<HTMLDivElement>(null)
  useEffect(() => () => requests.current?.abort(), [])
  useEffect(() => {
    if (riskScore !== null) resultRef.current?.focus()
  }, [riskScore])
  const [loading, setLoading] = useState(false)
  const [errors, setErrors] = useState<Errors>({})
  const [healthTips, setHealthTips] = useState("")
  const [loadingTips, setLoadingTips] = useState(false)
  const [loadingPlan, setLoadingPlan] = useState(false)
  const [plan, setPlan] = useState<PlanDay[]>([])
  const [selectedDay, setSelectedDay] = useState(0)
  const errorSummaryRef = useRef<HTMLDivElement>(null)
  const [validationAttempt, setValidationAttempt] = useState(0)
  const invalidFields = Object.entries(errors).filter(([field, message]) => field in emptyForm && message)
  const completedFields = Object.values(formData).filter(value => value.trim() !== "").length

  useEffect(() => {
    if (validationAttempt > 0) errorSummaryRef.current?.focus()
  }, [validationAttempt])

  const validateForm = () => {
    const newErrors: Errors = {}
    for (const { name, label } of sections.flatMap(section => section.fields)) {
      const [min, max] = bounds[name]
      const value = Number(formData[name])
      if (!formData[name].trim()) newErrors[name] = `${label} is required`
      else if (!Number.isFinite(value) || value < min || value > max)
        newErrors[name] = `${label} must be between ${min} and ${max} for this model`
      else if ((name === "Age" || name === "Pregnancies") && !Number.isInteger(value))
        newErrors[name] = `${label} must be a whole number`
    }

    setErrors(newErrors)
    return Object.keys(newErrors).length === 0
  }

  const resetResult = () => {
    requests.current?.abort()
    requests.current = null
    setRiskScore(null)
    setHealthTips("")
    setPlan([])
    setSelectedDay(0)
    setLoading(false)
    setLoadingPlan(false)
    setLoadingTips(false)
  }

  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    const name = e.target.name as FieldName
    resetResult()
    setFormData({ ...formData, [name]: e.target.value })
    setErrors({ ...errors, [name]: "", api: "", tips: "", plan: "" })
  }

  const handlePredict = async (e: FormEvent) => {
    e.preventDefault()
    if (!validateForm()) {
      setValidationAttempt(attempt => attempt + 1)
      return
    }

    resetResult()
    requests.current = new AbortController()
    const { signal } = requests.current
    setLoading(true)

    try {
      const res = await apiFetch("/ml/predict", {
        signal,
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          Pregnancies: Number(formData.Pregnancies),
          Glucose: Number(formData.Glucose),
          BloodPressure: Number(formData.BloodPressure),
          SkinThickness: Number(formData.SkinThickness),
          Insulin: Number(formData.Insulin),
          BMI: Number(formData.BMI),
          DiabetesPedigreeFunction: Number(formData.DiabetesPedigreeFunction),
          Age: Number(formData.Age),
        }),
      })

      if (!res.ok) throw new Error("Score unavailable")

      const data = await res.json()
      if (signal.aborted) return
      if (!Number.isFinite(data.risk_score) || data.risk_score < 0 || data.risk_score > 1) throw new Error("Invalid score")
      setRiskScore(data.risk_score)
      if (!sample) recordAssessment()
    } catch {
      if (signal.aborted) return
      setErrors({
        api: "Failed to get prediction. Please check your input and try again.",
      })
    } finally {
      if (!signal.aborted) setLoading(false)
    }
  }

  const getHealthTips = async () => {
    const signal = requests.current?.signal
    if (!signal || riskScore === null) return
    setLoadingTips(true)
    setHealthTips("")
    setErrors((prev) => ({ ...prev, tips: "" }))
    try {
      const res = await apiFetch("/openrouter/generate-health-tips", {
        signal,
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          age: Number(formData.Age),
          bmi: Number(formData.BMI),
          glucose: Number(formData.Glucose),
          blood_pressure: Number(formData.BloodPressure),
          risk_score: riskScore,
        }),
      })
      if (!res.ok) throw new Error(`Server error: ${res.status}`)
      const data = await res.json()
      if (typeof data.tips !== "string" || !data.tips.trim() || data.tips.includes("Groq Error:")) throw new Error()
      if (!signal.aborted) setHealthTips(data.tips)
    } catch {
      if (signal.aborted) return
      setErrors((prev) => ({ ...prev, tips: "Error generating tips. Please try again." }))
    } finally {
      if (!signal.aborted) setLoadingTips(false)
    }
  }

  const generatePlan = async () => {
    const signal = requests.current?.signal
    if (!signal || riskScore === null) return
    setLoadingPlan(true)
    setPlan([])
    setErrors((prev) => ({ ...prev, plan: "" }))
    try {
      const res = await apiFetch("/openrouter/generate-plan", {
        signal,
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          age: Number(formData.Age),
          bmi: Number(formData.BMI),
          glucose: Number(formData.Glucose),
          blood_pressure: Number(formData.BloodPressure),
        }),
      })
      if (!res.ok) throw new Error(`Server error: ${res.status}`)

      const data = await res.json()
      const raw: string = data.plan
      // A day starts on its own line, possibly as a heading or bold text. Any intro text is skipped.
      const dayStart = /^[ \t#>*_]*Day\s+\d+/i
      const blocks = raw
        .split(/^(?=[ \t#>*_]*Day\s+\d+)/gim)
        .map((block) => block.replace(/\n\s*-{3,}\s*$/, "").trim())
        .filter(Boolean)
      const days = blocks.filter((block) => dayStart.test(block))
      if (signal.aborted) return
      if (days.length !== 7 || days.some((day, i) => Number(day.match(/Day\s+(\d+)/i)?.[1]) !== i + 1 || !day.replace(/^[ \t#>*_]*Day\s+\d+[:\s*_\-]*/i, "").trim())) throw new Error("Incomplete week")
      const today = new Date()

      setPlan(
        days.map((block, index) => {
          const date = new Date(today)
          date.setDate(date.getDate() + index)
          return { date, text: block }
        }),
      )
      setSelectedDay(0)
    } catch {
      if (signal.aborted) return
      setErrors((prev) => ({ ...prev, plan: "Failed to generate plan. Please try again." }))
    } finally {
      if (!signal.aborted) setLoadingPlan(false)
    }
  }

  const replaceForm = (useSample: boolean) => {
    resetResult()
    setSample(useSample)
    setFormData(useSample ? example : emptyForm)
    setErrors({})
  }

  const activeDay = plan[selectedDay]

  return (
    <PageWrapper
      title="Diabetes risk assessment"
      actions={<Button variant="outline" onClick={() => router.push('/assessment')}>Assess a report</Button>}
      description="Explore how eight measurements contribute to an experimental diabetes model score."
    >
      <div className="space-y-6">
        <ToolNote title="Educational use only">This model uses a limited dataset of adult women and may not apply to you. Its score cannot diagnose or rule out diabetes. Discuss real results with a clinician.</ToolNote>
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-5">
          <Card className="lg:col-span-3">
            <CardHeader className="border-b bg-muted/35">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <CardTitle>{sample ? "Fictional example" : "Your measurements"}</CardTitle>
                <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">{completedFields} of 8 entered</span>
              </div>
              <CardDescription>{sample ? "Edit values to explore the model. Clear the form to leave example mode." : "All eight fields are required. If you lack a measurement or pedigree score, try the example instead of guessing."}</CardDescription>
              {!completedFields && !sample && <Button variant="outline" className="!mt-3 self-start" onClick={() => replaceForm(true)}>Use fictional example</Button>}
              <div className="!mt-4 h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden="true"><div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${completedFields / 8 * 100}%` }} /></div>
            </CardHeader>
            <form onSubmit={handlePredict} noValidate aria-label="Health measurements" aria-busy={loading}>
              <CardContent className="space-y-7 pt-5 sm:pt-6">
                {invalidFields.length > 0 && <div ref={errorSummaryRef} tabIndex={-1} role="alert" className="rounded-2xl border border-destructive/30 bg-destructive/5 p-4 text-sm"><p className="font-semibold text-destructive">Check these measurements before continuing</p><ul className="mt-2 list-inside list-disc space-y-1">{invalidFields.map(([field, message]) => <li key={field}><a className="inline-flex min-h-8 items-center rounded text-destructive underline underline-offset-4" href={`#${field}`} onClick={event => { event.preventDefault(); document.getElementById(field)?.focus() }}>{message}</a></li>)}</ul></div>}
                {sections.map((section, index) => (
                  <fieldset key={section.title} className="min-w-0">
                    <legend className="mb-4 text-base font-semibold"><span className="mr-2 inline-grid h-7 w-7 place-items-center rounded-full bg-primary/10 text-xs text-primary" aria-hidden="true">{index + 1}</span>{section.title}</legend>
                    {index === 0 && <p className="mb-4 text-sm text-muted-foreground">The pedigree function is a research score based on family history. The model covers ages 21–81.</p>}
                    {index === 2 && <p className="mb-4 text-sm text-muted-foreground">Use measurements taken two hours into an oral glucose tolerance test. Fasting and random readings are different.</p>}
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      {section.fields.map(({ name, label, unit, placeholder, step }) => (
                        <div key={name} className="space-y-1.5">
                          <Label htmlFor={name} className="text-muted-foreground">
                            {label}
                          </Label>
                          <div className="relative">
                            <Input
                              id={name}
                              name={name}
                              type="number"
                              required
                              min={bounds[name][0]}
                              max={bounds[name][1]}
                              inputMode="decimal"
                              step={step || "1"}
                              placeholder={placeholder}
                              value={formData[name]}
                              onChange={handleChange}
                              aria-invalid={Boolean(errors[name])}
                              aria-describedby={[unit ? `${name}-unit` : "", errors[name] ? `${name}-error` : ""].filter(Boolean).join(" ") || undefined}
                              className={cn(unit && "pr-16")}
                            />
                            {unit && (
                              <span id={`${name}-unit`} className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-muted-foreground">
                                {unit}
                              </span>
                            )}
                          </div>
                          {errors[name] && (
                            <p id={`${name}-error`} className="text-xs text-destructive">
                              {errors[name]}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  </fieldset>
                ))}

                <ErrorAlert message={errors.api ?? ""} />

                <div className="flex flex-col-reverse gap-3 border-t pt-5 sm:flex-row sm:justify-end">
                  <Button variant="ghost" onClick={() => replaceForm(false)}>
                    <RotateCcw />
                    Clear form
                  </Button>
                  <Button type="submit" disabled={loading}>
                    {loading ? <Loader2 className="animate-spin" /> : <Sparkles />}
                    {loading ? "Analyzing..." : "Predict risk score"}
                  </Button>
                </div>
              </CardContent>
            </form>
          </Card>

          <Card className="border-primary/20 lg:sticky lg:top-24 lg:col-span-2" aria-live="polite" aria-busy={loading}>
            <CardHeader>
              <CardTitle>{sample ? "Example result" : "Your result"}</CardTitle>
              <CardDescription>Logistic regression · 0–1 scale. The score bands are illustrative and do not represent clinical cutoffs or a personal probability.</CardDescription>
            </CardHeader>
            <CardContent>
              {riskScore !== null ? (
                <div ref={resultRef} tabIndex={-1} role="group" aria-label={`${sample ? "Example" : "Assessment"} score: ${riskScore}`} className="animate-fade-up space-y-5 rounded-xl focus-visible:ring-2 focus-visible:ring-ring">
                  <RiskGauge score={riskScore} />
                  <Button variant="outline" className="w-full" onClick={() => {
                    if (user) { shareScore(user.id, riskScore, sample); router.push("/ai-chat") }
                  }}>Preview score in AI Chat</Button>
                  <div className="space-y-2 border-t pt-5">
                    <p className="text-xs leading-relaxed text-muted-foreground">Requesting a plan or tips shares age, BMI, glucose and diastolic pressure with Groq. Tips also include the score. Review AI suggestions with a clinician.</p>
                    <Button onClick={generatePlan} disabled={loadingPlan} className="w-full">
                      {loadingPlan ? <Loader2 className="animate-spin" /> : <CalendarDays />}
                      {loadingPlan ? "Generating plan..." : "Generate 7-day plan"}
                    </Button>
                    <Button variant="outline" onClick={getHealthTips} disabled={loadingTips} className="w-full">
                      {loadingTips ? <Loader2 className="animate-spin" /> : <Lightbulb />}
                      {loadingTips ? "Generating tips..." : "Get health tips"}
                    </Button>
                    <ErrorAlert message={errors.plan ?? ""} />
                    <ErrorAlert message={errors.tips ?? ""} />
                  </div>
                </div>
              ) : loading ? (
                <SkeletonLines label="Analyzing your data" />
              ) : (
                <EmptyState icon={Gauge} title="Your next insight starts here" className="rounded-2xl bg-primary/[0.025] py-10">
                  Fill in your metrics and run the prediction to see your score here.
                </EmptyState>
              )}
            </CardContent>
          </Card>
        </div>

        {(healthTips || loadingTips) && (
          <Card className="animate-fade-up">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Lightbulb className="h-[18px] w-[18px] text-primary" />
                AI health suggestions
              </CardTitle>
            </CardHeader>
            <CardContent>
              {loadingTips ? <SkeletonLines label="Generating tips" /> : <Markdown>{healthTips}</Markdown>}
            </CardContent>
          </Card>
        )}

        {(plan.length > 0 || loadingPlan) && (
          <Card className="animate-fade-up">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <CalendarDays className="h-[18px] w-[18px] text-primary" />
                7-day health plan
              </CardTitle>
              <CardDescription>Pick a day to see its recommendations.</CardDescription>
            </CardHeader>
            <CardContent>
              {loadingPlan ? (
                <SkeletonLines label="Generating plan" />
              ) : (
                <div className="space-y-4">
                  <div className="scrollbar-thin flex gap-2 overflow-x-auto pb-1">
                    {plan.map((day, index) => (
                      <button
                        key={day.date.toDateString()}
                        type="button"
                        onClick={() => setSelectedDay(index)}
                        aria-pressed={index === selectedDay}
                        className={cn(
                          "flex min-w-[4.5rem] flex-1 flex-col items-center rounded-xl border px-3 py-2.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                          index === selectedDay
                            ? "border-primary bg-primary text-primary-foreground"
                            : "hover:border-primary/40 hover:bg-primary/5",
                        )}
                      >
                        <span className="text-xs font-medium">
                          {day.date.toLocaleDateString("en-US", { weekday: "short" })}
                        </span>
                        <span className="text-lg font-bold">{day.date.getDate()}</span>
                      </button>
                    ))}
                  </div>
                  {activeDay && (
                    <div className="rounded-xl bg-muted/60 p-4 sm:p-5">
                      <h3 className="mb-3 text-sm font-semibold">
                        {activeDay.date.toLocaleDateString("en-US", {
                          weekday: "long",
                          month: "long",
                          day: "numeric",
                        })}
                      </h3>
                      <Markdown>{activeDay.text}</Markdown>
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        )}
      </div>
    </PageWrapper>
  )
}
