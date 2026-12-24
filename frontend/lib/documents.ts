import type { Metric } from "./readings"

export const reportTypes = ["application/pdf", "image/jpeg", "image/png", "image/webp"]
export const reportLimit = 4 * 1024 * 1024
export type Finding = { name: string; value: string; unit: string; range: string; flag: string; source: string; page: number }
export type Report = { summary: string; findings: Finding[]; warning: string; measured?: string }
export type HistoryItem = { id: string; name: string; created: string; count: number; type: string; measured?: string }
export type Answer = { answer: string; source: string; page: number }

// Only offer imports for unambiguous metric/unit pairs. Never convert a lab value.
export function trendMetric(row: Finding): Metric | undefined {
  const name = row.name.trim().toLowerCase()
  const unit = row.unit.toLowerCase().replace(/\s/g, "")
  const source = row.source.toLowerCase().replace(/\s/g, "")
  if (!source.includes(unit) || !source.includes(row.name.toLowerCase().replace(/\s/g, ""))) return
  const numbers = source.match(/(?:[<>≤≥]=?)?\d+(?:\.\d+)?(?:\/\d+)?/g)
  if (!numbers?.includes(row.value.replace(/\s/g, ""))) return
  if (/^(blood pressure|bp)$/.test(name) && unit === "mmhg" && /^\d+\s*\/\s*\d+$/.test(row.value)) return "pressure"
  if (!/^\d+(?:\.\d{1,2})?$/.test(row.value)) return
  if (/^(fasting |random |postprandial )?(blood |plasma |serum )?(glucose|sugar)( \(fasting\))?$/.test(name) && unit === "mg/dl") return "glucose"
  if (/^(body )?weight$/.test(name) && unit === "kg") return "weight"
  if (/^(bmi|body mass index)$/.test(name) && /^(kg\/m[²2])?$/.test(unit)) return "bmi"
}
