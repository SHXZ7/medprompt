import "server-only"
import { readFile } from "node:fs/promises"
import { resolve } from "node:path"
import { parseEnv } from "node:util"

export async function groqKey() {
  if (process.env.GROQ_API_KEY) return process.env.GROQ_API_KEY.trim()
  if (process.env.NODE_ENV !== "development") return
  const env = await readFile(resolve(process.cwd(), "../backend/.env"), "utf8").catch(() => "")
  return parseEnv(env).GROQ_API_KEY?.trim()
}
