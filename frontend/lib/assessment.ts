import type { Finding, Report } from "./documents"

export type Status = "Above range" | "Below range" | "In range" | "Check report"

// Compare only exact readings with explicit, unambiguous lab intervals.
export function assess(row: Finding): Status {
  const number = row.value.trim(), range = row.range.trim()
  if (!row.name.trim() || !row.unit.trim() || !/^-?\d{1,9}(?:\.\d{1,6})?$/.test(number)) return "Check report"
  const value = Number(number)
  const pair = /^(-?\d{1,9}(?:\.\d{1,6})?)\s*[-–—]\s*(-?\d{1,9}(?:\.\d{1,6})?)$/.exec(range)
  const bound = /^(<=|>=|≤|≥|<|>)\s*(-?\d{1,9}(?:\.\d{1,6})?)$/.exec(range)
  let status: Status = "In range"
  if (pair && +pair[1] < +pair[2]) {
    if (value < +pair[1]) status = "Below range"
    if (value > +pair[2]) status = "Above range"
  } else if (bound) {
    const [, op, limit] = bound
    if (["<", "<=", "≤"].includes(op)) {
      if (value > +limit || (op === "<" && value === +limit)) status = "Above range"
    } else if (value < +limit || (op === ">" && value === +limit)) status = "Below range"
  } else return "Check report"
  const flag = row.flag.trim().toLowerCase()
  if (!flag || (status === "Above range" && ["high", "h"].includes(flag)) ||
    (status === "Below range" && ["low", "l"].includes(flag)) ||
    (status === "In range" && ["normal", "n"].includes(flag)) ||
    (flag === "abnormal" && status !== "In range")) return status
  return "Check report"
}

export const questions = [
  "Could the timing of my meal or sample affect this result?",
  "Which related tests would help you interpret this finding?",
  "How does this compare with my earlier results?",
  "Should we repeat this test, and if so, when?",
  "Which reference interval applies to me?",
]

export type Explanation = { explanation?: string; question?: string; model?: string }
// Only these canonical labels may leave the server for glossary generation.
const tests = ["Fasting glucose", "Fasting blood glucose", "Glucose", "Blood glucose", "Sodium", "Potassium", "Hemoglobin", "Haemoglobin", "Ferritin", "Serum ferritin", "Calcium", "Creatinine", "Serum creatinine", "Urea", "BUN", "HbA1c", "Hemoglobin A1c", "TSH", "ALT", "AST", "Bilirubin", "Albumin", "Total cholesterol", "HDL cholesterol", "LDL cholesterol", "Triglycerides", "Platelets", "Platelet count", "White blood cells", "Red blood cells", "WBC", "RBC", "Hematocrit", "Chloride", "Vitamin D", "Vitamin B12", "Iron", "Magnesium", "eGFR", "CRP"]
export const canonicalTest = (name: string) => tests.find(test => test.toLowerCase() === name.trim().toLowerCase())
export const sampleReport: Report = {
  summary: "Fictional example", warning: "",
  findings: [
    ["Fasting glucose", "112", "mg/dL", "70–99", "High"],
    ["Sodium", "140", "mmol/L", "135–145", ""],
    ["Hemoglobin", "11.5", "g/dL", "12–16", "Low"],
    ["Potassium", "4.2", "mmol/L", "3.5–5.1", ""],
    ["Ferritin", "37", "ng/mL", "", ""],
  ].map(([name, value, unit, range, flag]) => ({name, value, unit, range, flag, page: 1, source: [name, value, unit, range, flag].join(" ").trim()})),
}
