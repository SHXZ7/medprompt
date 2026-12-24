export const metrics = {
  glucose: { name: "Glucose", unit: "mg/dL" },
  weight: { name: "Weight", unit: "kg" },
  bmi: { name: "BMI", unit: "kg/m²" },
  pressure: { name: "Blood pressure", unit: "mmHg" },
}
export type Metric = keyof typeof metrics
export const contexts = ["Fasting", "Before meal", "After meal", "Other"]
export type Reading = {
  id: string
  metric: Metric
  measured_at: string
  value: number
  diastolic: number | null
  context: string
}

// Preserve the wall time entered at measurement, even when viewing from another zone.
export function localMinute(date = new Date()) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}

export function validReading(row: Omit<Reading, "id">) {
  const { metric, measured_at: stamp, value, diastolic, context } = row
  const time = new Date(`${stamp}:00Z`)
  return typeof metric === "string" && Object.prototype.hasOwnProperty.call(metrics, metric) && typeof stamp === "string" && stamp.length === 16 &&
    Number.isFinite(time.valueOf()) && time.toISOString().slice(0, 16) === stamp &&
    Number.isFinite(value) && value > 0 && value <= 9999.99 && Number(value.toFixed(2)) === value &&
    (metric === "pressure" ? Number.isInteger(value) && diastolic !== null && Number.isInteger(diastolic) && diastolic > 0 && diastolic <= value : diastolic === null) &&
    (context === "" || (metric === "glucose" && contexts.includes(context)))
}
