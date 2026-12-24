import type { Finding, HistoryItem } from "./documents"
import { assess } from "./assessment"

const aliases = new Map([
  ["hemoglobin a1c", "hba1c"], ["haemoglobin a1c", "hba1c"], ["hb a1c", "hba1c"],
  ["bp", "blood pressure"], ["body mass index", "bmi"], ["body weight", "weight"],
  ["glucose (fasting)", "fasting glucose"], ["fasting blood glucose", "fasting glucose"],
  ["cholesterol, total", "total cholesterol"], ["haemoglobin", "hemoglobin"],
])

function name(row: Finding) {
  const key = row.name.trim().toLowerCase().replace(/\s+/g, " ")
  return aliases.get(key) || key
}

function unit(row: Finding) {
  // Preserve case for prefixes such as m and M. Only normalize known spellings.
  const key = row.unit.trim().replace(/\s*\/\s*/g, "/").replace(/²/g, "2")
  return key.replace(/\/([dm]?)l$/, "/$1L")
}

function numbers(row: Finding) {
  const text = row.value.trim()
  if (name(row) === "blood pressure") return /^\d{1,3}\s*\/\s*\d{1,3}$/.test(text) ? text.split("/").map(Number) : []
  return /^-?\d{1,9}(?:\.\d{1,6})?$/.test(text) ? [Number(text)] : []
}

export function compareReports(base: Finding[], current: Finding[]) {
  const rows = current.map(row => {
    const key = name(row)
    const matches = base.filter(item => name(item) === key)
    if (!matches.length) return { row, reason: "Only in this report" }
    if (matches.length !== 1 || current.filter(item => name(item) === key).length !== 1) return { row, reason: "Repeated test name" }
    const previous = matches[0]
    if (!unit(row) || unit(row) !== unit(previous)) return { row, previous, reason: "Different or missing units" }
    const from = numbers(previous), to = numbers(row)
    if (!from.length || !to.length) return { row, previous, reason: "No exact numeric pair" }
    const delta = to.map((v, i) => Number((v - from[i]).toFixed(6)))
    let rangeChange = ""
    if (to.length === 1 && row.range.trim() === previous.range.trim()) {
      const before = assess(previous), after = assess(row)
      if (before !== "Check report" && after !== "Check report" && (before === "In range") !== (after === "In range")) {
        rangeChange = after === "In range" ? "Entered reference range" : "Left reference range"
      }
    }
    return { row, previous, delta, rangeChange }
  })
  const missing = base.filter(item => !current.some(row => name(row) === name(item)))
  return { rows, missing }
}

export function defaultBaseline(items: HistoryItem[], measured?: string, savedAt?: string) {
  if (measured) {
    const earlier = items.filter(i => i.measured && i.measured < measured)
    earlier.sort((a, b) => (b.measured || "").localeCompare(a.measured || ""))
    if (earlier.length) return earlier[0].id
  }
  // Older reviews lack collection dates. Upload order is only a selection hint.
  return items.find(i => (!measured || !i.measured) && (!savedAt || i.created < savedAt))?.id || ""
}
