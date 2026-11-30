"use client"

import { useState, type ChangeEvent, type FormEvent } from "react"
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
        step: "0.01",
      },
    ],
  },
  {
    title: "Body measurements",
    fields: [
      { name: "BMI", label: "BMI", unit: "kg/m²", placeholder: "e.g. 24.5", step: "0.1" },
      { name: "BloodPressure", label: "Blood pressure", unit: "mmHg", placeholder: "e.g. 72" },
      { name: "SkinThickness", label: "Skin thickness", unit: "mm", placeholder: "e.g. 20" },
    ],
  },
  {
    title: "Blood work",
    fields: [
      { name: "Glucose", label: "Glucose", unit: "mg/dL", placeholder: "e.g. 110" },
      { name: "Insulin", label: "Insulin", unit: "μU/mL", placeholder: "e.g. 85" },
    ],
  },
]

type Errors = Partial<Record<FieldName | "api" | "tips" | "plan", string>>

interface PlanDay {
  date: Date
  text: string
}

export default function Assessment() {
  const [formData, setFormData] = useState(emptyForm)
  const [riskScore, setRiskScore] = useState<number | null>(null)
  const [loading, setLoading] = useState(false)
  const [errors, setErrors] = useState<Errors>({})
  const [healthTips, setHealthTips] = useState("")
  const [loadingTips, setLoadingTips] = useState(false)
  const [loadingPlan, setLoadingPlan] = useState(false)
  const [plan, setPlan] = useState<PlanDay[]>([])
  const [selectedDay, setSelectedDay] = useState(0)

  const validateForm = () => {
    const newErrors: Errors = {}
    const value = (name: FieldName) => Number(formData[name])

    if (value("Age") < 1 || value("Age") > 120) newErrors.Age = "Age must be between 1 and 120"
    if (value("BMI") < 10 || value("BMI") > 60) newErrors.BMI = "BMI must be between 10 and 60"
    if (value("Glucose") < 50 || value("Glucose") > 500) newErrors.Glucose = "Glucose must be between 50 and 500"
    if (value("BloodPressure") < 40 || value("BloodPressure") > 250)
      newErrors.BloodPressure = "Blood pressure must be between 40 and 250"
    if (value("SkinThickness") < 0) newErrors.SkinThickness = "Skin thickness must be a positive number"
    if (value("Insulin") < 0) newErrors.Insulin = "Insulin must be a positive number"
    if (value("Pregnancies") < 0) newErrors.Pregnancies = "Pregnancies cannot be negative"
    if (value("DiabetesPedigreeFunction") < 0) newErrors.DiabetesPedigreeFunction = "DPF must be positive"

    setErrors(newErrors)
    return Object.keys(newErrors).length === 0
  }

  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    const name = e.target.name as FieldName
    setFormData({ ...formData, [name]: e.target.value })

    if (errors[name]) {
      setErrors({ ...errors, [name]: "" })
    }
  }

  const handlePredict = async (e: FormEvent) => {
    e.preventDefault()
    if (!validateForm()) return

    setLoading(true)
    setRiskScore(null)

    try {
      const res = await fetch("http://localhost:8000/ml/predict", {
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

      if (!res.ok) {
        const err = await res.text()
        throw new Error(err)
      }

      const data = await res.json()
      setRiskScore(data.risk_score)
    } catch (error) {
      console.error("Prediction failed:", error)
      setErrors({
        api: "Failed to get prediction. Please check your input and try again.",
      })
    } finally {
      setLoading(false)
    }
  }

  const getHealthTips = async () => {
    setLoadingTips(true)
    setErrors((prev) => ({ ...prev, tips: "" }))
    try {
      const res = await fetch("http://localhost:8000/openrouter/generate-health-tips", {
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
      setHealthTips(data.tips)
    } catch (err) {
      console.error("Health tips failed:", err)
      setErrors((prev) => ({ ...prev, tips: "Error generating tips. Please try again." }))
    } finally {
      setLoadingTips(false)
    }
  }

  const generatePlan = async () => {
    setLoadingPlan(true)
    setErrors((prev) => ({ ...prev, plan: "" }))
    try {
      const res = await fetch("http://localhost:8000/openrouter/generate-plan", {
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
      const dayBlocks = days.length > 0 ? days : blocks
      const today = new Date()

      setPlan(
        dayBlocks.map((block, index) => {
          const date = new Date(today)
          date.setDate(date.getDate() + index)
          return { date, text: block }
        }),
      )
      setSelectedDay(0)
    } catch (err) {
      console.error("Plan generation failed:", err)
      setErrors((prev) => ({ ...prev, plan: "Failed to generate plan. Please try again." }))
    } finally {
      setLoadingPlan(false)
    }
  }

  const clearForm = () => {
    setFormData(emptyForm)
    setRiskScore(null)
    setErrors({})
    setHealthTips("")
    setPlan([])
  }

  const activeDay = plan[selectedDay]

  return (
    <PageWrapper
      title="Health risk assessment"
      description="Enter your health metrics to get a risk estimate and personalized recommendations."
    >
      <div className="space-y-6">
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-5">
          <Card className="lg:col-span-3">
            <form onSubmit={handlePredict} noValidate>
              <CardContent className="space-y-7 pt-5 sm:pt-6">
                {sections.map((section) => (
                  <fieldset key={section.title}>
                    <legend className="mb-3 text-sm font-semibold">{section.title}</legend>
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
                              inputMode="decimal"
                              step={step || "1"}
                              placeholder={placeholder}
                              value={formData[name]}
                              onChange={handleChange}
                              aria-invalid={Boolean(errors[name])}
                              aria-describedby={errors[name] ? `${name}-error` : undefined}
                              className={cn(unit && "pr-16")}
                            />
                            {unit && (
                              <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-muted-foreground">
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
                  <Button variant="ghost" onClick={clearForm}>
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

          <Card className="lg:sticky lg:top-6 lg:col-span-2" aria-live="polite">
            <CardHeader>
              <CardTitle>Your result</CardTitle>
              <CardDescription>Score from 0 to 1. Lower is better.</CardDescription>
            </CardHeader>
            <CardContent>
              {riskScore !== null ? (
                <div className="animate-fade-up space-y-5">
                  <RiskGauge score={riskScore} />
                  <div className="space-y-2 border-t pt-5">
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
                <EmptyState icon={Gauge} title="No result yet" className="py-8">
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
