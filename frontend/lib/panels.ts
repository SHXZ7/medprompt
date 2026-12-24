import { assess, canonicalTest } from "./assessment"
import type { Finding } from "./documents"

const aliases: Record<string, string> = {
  "Fasting blood glucose": "Fasting glucose", "Blood glucose": "Glucose", "Hemoglobin A1c": "HbA1c",
  Haemoglobin: "Hemoglobin", "Serum ferritin": "Ferritin", "Serum creatinine": "Creatinine",
  "Platelet count": "Platelets", "White blood cells": "WBC", "Red blood cells": "RBC",
}
export const panelTests = ["Fasting glucose", "Glucose", "HbA1c", "Sodium", "Potassium", "Hemoglobin", "Ferritin",
  "Creatinine", "Albumin", "Bilirubin", "Calcium", "Chloride", "Magnesium", "Platelets", "Hematocrit", "WBC", "RBC",
  "TSH", "ALT", "AST", "BUN", "Total cholesterol", "LDL cholesterol", "HDL cholesterol", "Triglycerides"]
export const labels = { "Above range": "above", "Below range": "below", "In range": "within", "Check report": "unresolved" }
export const panelLabels = Object.values(labels)
export type PanelAnswer = { summary: string; explanations: string[]; focus: string; question: string; step: number }

export function groupFindings(rows: Finding[]) {
  const names = rows.map(row => panelName(row.name))
  // Repeated tests may have different sampling times or specimens. Never silently combine them.
  const supported = rows.flatMap((row, index) => {
    const name = names[index]
    if (!name || !panelTests.includes(name) || names.indexOf(name) !== names.lastIndexOf(name)) return []
    const status = assess(row)
    return [{ index, name, status, label: labels[status] }]
  })
  const groups = []
  for (let i = 0; i < supported.length; i += 5) groups.push(supported.slice(i, i + 5))
  return groups
}

export function panelName(raw: string) {
  const name = canonicalTest(raw)
  return name && (aliases[name] || name)
}
