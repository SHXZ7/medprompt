import { localMinute, validReading, type Metric, type Reading } from "@/lib/readings"

export type SpokenReading = Omit<Reading, "id"> & { transcript: string }

// Limit extraction to one explicit measurement. Never guess at extra numbers or units.
export function parseReading(transcript: string): SpokenReading | null {
  const text = transcript.toLowerCase().trim().replace(/[.!?]$/, "").replace(/,/g, " ").replace(/\s+/g, " ")
    .replace(/\b(?:my|is|was|today|now|right now|i am|i)\b/g, " ")
    .replace(/(\d) point (\d)/g, "$1.$2").replace(/\s+/g, " ").trim()
  let metric: Metric
  let context = ""
  let diastolic: number | null = null
  let value: number
  const pressure = text.match(/^(?:blood pressure|b\.? ?p\.?) (\d+)\s*(?:over|\/)\s*(\d+)\s*(?:mm ?hg)?$/)
  const weight = text.match(/^(?:weight|weigh) (\d+(?:\.\d+)?)\s*(?:kg|kgs|kilos?|kilograms?)?$/)
  const bmi = text.match(/^(?:b\.? ?m\.? ?i\.?|body mass index) (\d+(?:\.\d+)?)$/)
  const glucose = text.match(/^(?:(fasting|before meal|after meal) )?(?:blood sugar|blood glucose|glucose|sugar)(?: level)? (\d+(?:\.\d+)?)\s*(?:mg\s*\/\s*dl|milligrams per deciliter)?\s*(fasting|(?:before|after) (?:a |my )?(?:meal|breakfast|lunch|dinner|eating))?$/)
  if (pressure) {
    metric = "pressure"
    value = Number(pressure[1])
    diastolic = Number(pressure[2])
  } else if (weight || bmi) {
    metric = weight ? "weight" : "bmi"
    value = Number(weight?.[1] ?? bmi?.[1])
  } else if (glucose && !(glucose[1] && glucose[3])) {
    metric = "glucose"
    value = Number(glucose[2])
    const timing = glucose[1] || glucose[3]
    context = !timing ? "" : timing === "fasting" ? "Fasting" : timing.startsWith("before") ? "Before meal" : "After meal"
  } else return null
  const draft = { transcript, metric, value, context, diastolic, measured_at: localMinute() }
  return validReading(draft) ? draft : null
}
