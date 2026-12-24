export const models = { groq: "Groq · GPT-OSS 20B", gemini: "Gemini 3.1 Flash-Lite" }
export type Model = keyof typeof models
export type Turn = { question: string; answer: string; context: string; model: Model; time: string }
export type Thread = { id: string; title: string; pinned: boolean; updated: number; turns: Turn[] }
export type Summary = Omit<Thread, "turns">
export const validModel = (value: unknown): value is Model => value === "groq" || value === "gemini"
export const validText = (value: unknown, max: number) => typeof value === "string" && value.length <= max
export function validTurn(t: Turn) {
  return t && validModel(t.model) && validText(t.question, 4000) && validText(t.context, 16000) && validText(t.answer, 24000)
}

const library = [
  { match: /a1c|glycated hemoglobin/i, name: "Hemoglobin A1C test", path: "lab-tests/hemoglobin-a1c-hba1c-test/", fact: "A1C measures glucose attached to hemoglobin and reflects average blood sugar over two to three months. Elevated A1C can be a sign of diabetes." },
  { match: /diabet|glucose|blood sugar/i, name: "Diabetes", path: "diabetes.html", fact: "Diabetes involves high blood glucose. Possible symptoms include thirst, frequent urination, blurry vision, fatigue and unintended weight loss. Diet, activity and medication can help manage it." },
  { match: /blood pressure|hypertension|\bbp\b/i, name: "High blood pressure", path: "highbloodpressure.html", fact: "Blood pressure readings list systolic first, then diastolic. High blood pressure often has no symptoms and increases the risk of heart disease and stroke." },
  { match: /exercise|physical activity|walking|fitness/i, name: "Exercise and fitness", path: "exerciseandphysicalfitness.html", fact: "Regular exercise supports fitness and reduces the risk of many chronic diseases." },
  { match: /diet|nutrition|meal|food/i, name: "Nutrition", path: "nutrition.html", fact: "A variety of foods helps you get the nutrients you need." },
  { match: /sleep|insomnia/i, name: "Healthy sleep", path: "healthysleep.html", fact: "For shift workers, limiting caffeine to the beginning of a shift and blocking light and noise during daytime sleep may help." },
  { match: /heart disease|heart health/i, name: "Preventing heart disease", path: "howtopreventheartdisease.html", fact: "A regular sleep schedule and suitable sleeping environment support heart health. Discuss frequent sleep problems with a clinician." },
]
export const sources = (text: string) => library.filter(entry => entry.match.test(text)).slice(0, 3)
export const emergency = /\b(?:i(?:'m| am|’m)? (?:can['’]?t breathe|cannot breathe|having (?:severe )?chest pain|having a stroke|having a heart attack|overdosed|want to (?:die|kill myself))|not breathing|unresponsive|severe chest pain|face (?:is )?drooping|suicidal|kill myself)\b/i
export const urgent = "If this is happening now, call your local emergency number immediately. Don’t wait for a chat reply or drive yourself. Ask someone nearby to stay with you."

// Explicit, single-use handoff within this tab. Never put a score in a URL.
let assessment: { user: string; time: number } & ({ score: number; sample: boolean } | { finding: string }) | undefined
export function shareFinding(user: string, finding: string) {
  assessment = { user, finding, time: Date.now() }
}
export function shareScore(user: string, score: number, sample = false) {
  assessment = { user, score, sample, time: Date.now() }
}
export function takeScore(user: string) {
  const pending = assessment
  assessment = undefined
  if (pending?.user === user && Date.now() - pending.time < 60000) return pending
}
