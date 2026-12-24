import "server-only"
import { createCipheriv, createDecipheriv, randomBytes, randomUUID } from "node:crypto"
import { mkdir, readFile, readdir, rename, rm, writeFile } from "node:fs/promises"
import { homedir } from "node:os"
import { isAbsolute, join } from "node:path"
import type { HistoryItem, Report } from "./documents"

const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i
const options = { mode: 0o600, flag: "wx" }

// Production requires an explicitly configured private persistent mount and external key.
export async function storage(owner: string, area: "reports" | "chats" = "reports") {
  const production = process.env.NODE_ENV === "production"
  const mount = process.env.MEDPROMPT_HISTORY_DIR || ""
  const secret = process.env.MEDPROMPT_HISTORY_KEY || ""
  if (!uuid.test(owner) || (production && (!isAbsolute(mount) || !/^[a-f0-9]{64}$/i.test(secret)))) throw new Error("Private history unavailable")
  const root = join(production ? mount : join(homedir(), ".medprompt"), area)
  const folder = join(root, owner)
  await mkdir(folder, { recursive: true, mode: 0o700 })
  const keyPath = join(root, "history.key")
  if (!production) {
    try { await writeFile(keyPath, randomBytes(32), options) }
    catch (err) { if ((err as NodeJS.ErrnoException).code !== "EEXIST") throw err }
  }
  const key = production ? Buffer.from(secret, "hex") : await readFile(keyPath)
  const aad = (id: string, part: string) => Buffer.from(`${production ? area + ':' : ''}${owner}:${id}:${part}`)

  function seal(id: string, part: string, bytes: Buffer) {
    const nonce = randomBytes(12)
    const cipher = createCipheriv("aes-256-gcm", key, nonce)
    cipher.setAAD(aad(id, part))
    const data = Buffer.concat([cipher.update(bytes), cipher.final()])
    return Buffer.concat([nonce, cipher.getAuthTag(), data])
  }
  async function read(id: string, part: string) {
    const bytes = await readFile(join(folder, id, part))
    const decipher = createDecipheriv("aes-256-gcm", key, bytes.subarray(0, 12))
    decipher.setAAD(aad(id, part))
    decipher.setAuthTag(bytes.subarray(12, 28))
    return Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()])
  }
  return { folder, seal, read }
}

export async function saveReport(owner: string, file: File, bytes: Buffer, report: Report) {
  const { folder, seal } = await storage(owner)
  const id = randomUUID()
  const item: HistoryItem = { id, name: file.name.slice(0, 255), type: file.type, count: report.findings.length, created: new Date().toISOString(), measured: report.measured }
  const temp = join(folder, `${id}.tmp`)
  await mkdir(temp, { mode: 0o700 })
  try {
    await writeFile(join(temp, "info"), seal(id, "info", Buffer.from(JSON.stringify(item))), options)
    await writeFile(join(temp, "review"), seal(id, "review", Buffer.from(JSON.stringify(report))), options)
    await writeFile(join(temp, "original"), seal(id, "original", bytes), options)
    await rename(temp, join(folder, id))
    return item
  } catch (err) {
    await rm(temp, { recursive: true, force: true })
    throw err
  }
}

export async function history(owner: string, id: string | null, remove: boolean, reviewOnly = false) {
  if ((remove || id !== null) && (!id || !uuid.test(id))) return null
  const { folder, read } = await storage(owner)
  const info = async (key: string): Promise<HistoryItem> => JSON.parse((await read(key, "info")).toString())
  if (!id) {
    const items = []
    for (const key of await readdir(folder)) {
      if (uuid.test(key)) items.push(await info(key))
    }
    return items.sort((a, b) => b.created.localeCompare(a.created))
  }
  if (remove) {
    await rm(join(folder, id), { recursive: true })
    return { id }
  }
  const report: Report = JSON.parse((await read(id, "review")).toString())
  if (reviewOnly) return { findings: report.findings, summary: report.summary, measured: report.measured, warning: report.warning }
  return { item: await info(id), report, original: (await read(id, "original")).toString("base64") }
}
