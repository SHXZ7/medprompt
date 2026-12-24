import { assess, type Status } from "./assessment"
import type { Finding } from "./documents"
import { labels, panelName, panelTests } from "./panels"

export type Line = Pick<Finding, "name" | "value" | "unit" | "range" | "flag">
export const goals = ["Understand related results", "Check collection conditions", "Compare with earlier reports"] as const
const families: [string[], string, string][] = [
  [["Fasting glucose", "Glucose", "HbA1c"], "Blood sugar", "A glucose reading reflects one sample. HbA1c reflects a longer period."],
  [["Hemoglobin", "Hematocrit", "RBC"], "Red blood cells", "These tests describe different aspects of red blood cells, so their numbers use different scales."],
  [["Hemoglobin", "Ferritin", "Iron"], "Iron and blood", "Hemoglobin carries oxygen. Ferritin stores iron. These measurements answer different questions."],
  [["Creatinine", "BUN", "eGFR", "Urea"], "Kidney tests", "These are different measures that clinicians may consider together when reviewing kidney function."],
  [["Potassium", "Sodium", "Chloride", "Magnesium", "Calcium"], "Electrolytes", "Each electrolyte has its own reference interval."],
  [["ALT", "AST"], "Enzymes", "These enzymes can be reviewed together, but their levels alone cannot identify a cause."],
  [["Total cholesterol", "LDL cholesterol", "HDL cholesterol", "Triglycerides"], "Blood fats", "These measure different parts of a lipid panel. Each has its own comparison range."],
]
const wording: Record<Status, string> = {
  "In range": "within range", "Above range": "above range", "Below range": "below range", "Check report": "needs checking",
}
function classify(row: Line) {
  return assess({ ...row, page: 1, source: "" })
}
function issue(row: Line) {
  const missing = [!row.name.trim() && "test name", !row.value.trim() && "value", !row.unit.trim() && "unit", !row.range.trim() && "reference interval"].filter(Boolean)
  if (missing.length) return `Missing ${missing.join(", ")}. Check the original line.`
  if (row.flag.trim() && classify({ ...row, flag: "" }) !== "Check report") {
    return /^(h|high|l|low|n|normal|abnormal)$/i.test(row.flag.trim())
      ? `The printed flag (${row.flag}) conflicts with the value and interval. Verify all three against the original.`
      : `The flag (${row.flag}) is unfamiliar. Check the lab's key.`
  }
  return "The value or reference interval is ambiguous. Check the original wording and any comparison signs."
}
const shortList = (names: string[]) => names.slice(0, 3).join(", ") + (names.length > 3 ? ` and ${names.length - 3} more` : "")

export function reportGuide(rows: Line[], goal: string = goals[0]) {
  if (!rows.length) throw new Error("Provide at least one confirmed result.")
  const lines = rows.map((row, i) => {
    const known = panelName(row.name)
    const name = known || row.name.trim() || `Line ${i + 1}`
    const status = classify(row)
    return { row, known, name, key: name.toLowerCase(), i, status, outside: status === "Above range" || status === "Below range" }
  })
  const outside = lines.filter(x => x.outside)
  const checks = lines.filter(x => x.status === "Check report")
  const within = lines.length - checks.length - outside.length
  const observations: { tests: string[]; text: string }[] = []
  const limits: string[] = []
  // Store the answer with the exact option so reordering cannot detach its evidence.
  const answers = new Map<string, { text: string; indices: number[] }>()
  function add(list: string[], question: string, text: string, evidence: typeof lines, first = false) {
    if (first) list.unshift(question)
    else list.push(question)
    answers.set(question, { text, indices: evidence.map(line => line.i) })
  }
  const verify: string[] = []
  const related: string[] = []
  const collection: string[] = []
  const previous: string[] = []
  const repeats = new Set<string>()
  for (const line of lines) {
    const { name, key, row, known, i } = line
    const same = lines.filter(x => x.key === key)
    if (same.length > 1 && !repeats.has(key)) {
      repeats.add(key)
      observations.push({ tests: [name], text: same.map(x => `Line ${x.i + 1}: ${x.row.value || "value missing"} ${x.row.unit} (${wording[x.status]})`).join("; ") + "." })
      limits.push(`${name} appears more than once. Check the collection times and specimens before comparing these entries.`)
      add(verify, `Were the ${name} samples taken at different times or from different specimens, and how do they relate?`,
        `There are several entries for ${name}. The order on the page cannot tell us which sample came first. Check the collection times and specimen labels before comparing these values.`, same)
    }
    if (line.status === "Check report") {
      limits.push(`Line ${i + 1} - ${name}: ${issue(row)}`)
      add(verify, !row.range.trim() ? `Which reference interval applies to ${name} on line ${i + 1}?` : `Could we verify the ${name} value, unit, interval and flag on line ${i + 1} against the original?`,
        !row.range.trim() ? `The reference interval for ${name} is missing here. Check the original line or ask the lab which interval applies to this sample and unit. Intervals can differ between labs.` : issue(row), [line])
    }
    if (!known && row.name.trim() && same[0] === line) {
      limits.push(`${name}: this guide has no definition for this test. Only the printed comparison is available.`)
      add(verify, `What does ${name} measure and why was it ordered?`,
        `This guide has no definition for ${name}. The printed range alone cannot tell us what the test measures or why it was ordered. Ask the clinician who requested it for the full test name and purpose.`, [line])
    }
  }
  for (const [members, topic, background] of families) {
    const group = lines.filter(x => x.known && members.includes(x.known) && !repeats.has(x.key))
    if (group.length < 2) continue
    const tests = group.map(x => x.name)
    if (topic === "Iron and blood" && !(tests.includes("Hemoglobin") && tests.includes("Ferritin"))) continue
    const info = topic === "Blood sugar" && !tests.includes("HbA1c") ? "The test names alone do not confirm the collection conditions." : background
    observations.push({ tests, text: group.map(x => `${x.name}: ${wording[x.status]}`).join("; ") + `. ${info}` })
    if (group.every(x => x.status !== "Check report")) {
      add(related, `How do my ${tests.join(" and ")} results fit together when you review my ${topic.toLowerCase()}?`,
        `${info} ${group.every(x => !x.outside) ? "Each of these results falls within its own printed range. Your clinician can explain how they fit with the reason for testing." : "The comparisons below show how each result relates to its own range. They cannot establish a shared cause."}`, group)
    }
  }
  const glucose = lines.find(x => x.known === "Fasting glucose" || x.known === "Glucose")
  if (glucose) {
    limits.push("The test name alone cannot confirm when you last ate or whether you fasted.")
    if (!repeats.has(glucose.key) && glucose.status !== "Check report") add(collection, `Could the timing of my last meal or the sample collection affect how you interpret ${glucose.name}?`,
      `Yes. Eating before a blood draw can raise blood glucose. ${glucose.name === "Fasting glucose" ? "The test name alone does not confirm that you fasted." : "This result does not tell us when you last ate."} Check the time of your last meal and blood draw against the lab instructions. This reading alone cannot show whether timing affected it.`, [glucose])
  }
  const comparable = lines.filter(x => x.known && x.status !== "Check report" && !repeats.has(x.key))
  const flagged = comparable.filter(x => x.outside)
  if (flagged.length > 1) {
    const names = flagged.slice(0, 2).map(x => x.name).join(" and ")
    add(related, `Should we discuss ${names} together or follow up on them separately?`,
      "Bring both results to the same discussion. Each is outside its own printed range. These values alone cannot tell us whether they share a cause or need separate follow-up.", flagged.slice(0, 2), true)
    add(previous, `If I have earlier reports, have ${names} changed in the same direction or differently?`,
      "Only this report is included here. To see whether the results moved together, compare each test with its own dated earlier reading, checking the units and printed ranges separately.", flagged.slice(0, 2))
  }
  const focus = flagged.length ? flagged : comparable
  for (const entry of focus.slice(0, 4)) {
    const { name } = entry
    add(related, `How should we interpret ${name} in light of my symptoms and medical history?`,
      `For ${name}, the printed interval gives a comparison point. It cannot explain the cause or significance of a result for you. Your clinician can consider why the test was ordered, any symptoms and previous readings.`, [entry])
    add(related, `Which other results would help put ${name} in context?`,
      observations.find(o => o.tests.includes(name) && o.tests.length > 1)?.text ?? `This guide found no matching group for ${name} in these results. Which tests are relevant depends on why ${name} was ordered.`, [entry])
    add(collection, `Could the time of day the sample was collected affect ${name}?`,
      name === "Fasting glucose" || name === "Glucose" ? "Yes. Glucose can vary through the day, including around meals. A single reading cannot show a daily pattern. Note the time of the draw and whether it was before or after a meal." : `The importance of timing depends on the test. These lines cannot show whether the time of day affected ${name}. Check the draw time and any timing instructions from the lab.`, [entry])
    add(collection, `What sample preparation details should I check with the lab for ${name}?`,
      `Check the collection instructions for ${name}. ${name === "Fasting glucose" ? "Look for the requested fasting period, what drinks the lab allowed and when the sample was taken. Compare those instructions with what you remember." : "Look for instructions about timing, food and drinks, and note any differences in how the sample was collected."} The value alone cannot confirm how you prepared.`, [entry])
    add(previous, `How does ${name} compare with my earlier results, if available?`,
      `There is no earlier reading in this view to compare with ${name}. Bring the earlier value, date, units and printed range to see whether the two measurements can be compared.`, [entry])
    add(previous, `If I have an earlier ${name} result, do its units and reference interval allow a direct comparison?`,
      `Check that the earlier report lists the same test, specimen type and units. Different labs may use different methods or reference intervals. Without the earlier ${name} entry we cannot confirm a direct comparison.`, [entry])
  }
  const choices = goal === goals[2] ? previous : goal === goals[1] ? collection : related
  if (!choices.length && !verify.length) add(verify, "Could we check the test names and details against the original report?",
    "Check the test name, value, units, interval and flag against the original report. An unclear entry can prevent a reliable comparison.", [])
  limits.push("These results alone cannot explain a cause or rule out a health concern. This comparison does not include your symptoms or medical history.")
  const summary = [
    outside.length ? `Outside the printed range: ${shortList(outside.map(x => `${x.name} (${labels[x.status]})`))}.` : "",
    within ? `${within} ${within === 1 ? "result is" : "results are"} within the printed range.` : "",
    checks.length ? `${checks.length} ${checks.length === 1 ? "line needs" : "lines need"} checking against the original.` : "",
  ].filter(Boolean).join(" ")

  // Show a direct observation even when no related pair was found.
  if (!observations.length) {
    for (const status of ["Above range", "Below range", "Check report", "In range"] as const) {
      const group = lines.filter(x => x.status === status)
      if (!group.length) continue
      const text = status === "Check report"
        ? "Verify the details below before drawing conclusions."
        : group.map(({ row, name }) => `${name}: ${row.value} ${row.unit}, ${wording[status]} (printed interval: ${row.range})`).join("; ")
      observations.push({ tests: group.map(x => x.name), text })
    }
  }
  const candidates = [...new Set(choices)].slice(0, 8)
  const required = [...new Set(verify)].slice(0, candidates.length ? 2 : 3)
  // Keep a variety of topics before a focus is chosen. Always lead with verification.
  const questions = [...new Set([...required, ...candidates.slice(0, 1),
    ...(goal === goals[0] ? [...collection.slice(0, 1), ...previous.slice(0, 1)] : []), ...candidates])].slice(0, 3)
  return { summary, observations, limits, questions, candidates, required, answers, outside: outside.length, check: checks.length,
    source: "Report rules and reference notes" }
}

// Keep raw source lines, dates and unsupported free text out of the model prompt.
export function modelRows(rows: Line[]) {
  if (!rows.length || rows.length > 25) return null
  const safe = []
  for (const row of rows) {
    const test = panelName(row.name)
    if ([row.flag, row.unit, row.range, row.value].some(value => /[\r\n]/.test(value)) || row.flag.length > 20 || !test || !panelTests.includes(test) || !/^[0-9.<>+\-\s\u2264\u2265]{0,24}$/.test(row.value) ||
      !/^[0-9.<>+=\-\s\u2013\u2014\u2264\u2265]{0,48}$/.test(row.range) || !/^[a-zA-Z0-9%/^.\u00b5\u03bc*\- ]{0,20}$/.test(row.unit) ||
      !/^(high|low|normal|abnormal|h|l|n)?$/i.test(row.flag.trim())) return null
    safe.push({ test, value: row.value, unit: row.unit, interval: row.range, flag: row.flag, status: labels[classify(row)] })
  }
  return safe
}
