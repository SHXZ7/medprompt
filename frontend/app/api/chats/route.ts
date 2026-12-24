import { NextRequest, NextResponse } from "next/server"
import { randomUUID } from "node:crypto"
import { mkdir, readdir, rename, rm, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { sameOrigin, supabaseServer } from "@/lib/supabase-server"
import { storage } from "@/lib/report-store"
import { validText, validTurn, type Thread } from "@/lib/chat"

export const dynamic = "force-dynamic"
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i
const reply = (body: object, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } })
const summary = ({ id, title, pinned, updated }: Thread) => ({ id, title, pinned, updated })

async function chats(request: NextRequest) {
  const method = request.method
  if (method !== "GET" && !sameOrigin(request)) return reply({}, 403)
  const id = request.nextUrl.searchParams.get("id")
  if ((id !== null || method !== "GET") && (!id || !uuid.test(id))) return reply({}, 400)
  try {
    const db = await supabaseServer()
    const { data: { user }, error } = await db.auth.getUser()
    if (!user || error) return reply({}, 401)
    const { read, seal, folder } = await storage(user.id, "chats")
    const load = async (key: string): Promise<Thread> => JSON.parse((await read(key, "thread")).toString())
    if (!id) {
      const items = []
      for (const key of await readdir(folder)) {
        if (!uuid.test(key)) continue
        try { items.push(summary(await load(key))) }
        catch (err) { if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err }
      }
      return reply(items.sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updated - a.updated))
    }
    if (method === "GET") return reply(await load(id))
    const dir = join(folder, id)
    if (method === "DELETE") {
      await rm(dir, { recursive: true, force: true })
      return reply({ id })
    }
    const size = Number(request.headers.get("content-length"))
    if (!size || size > 2000000) return reply({}, 413)
    const body = await request.json()
    if (!validText(body?.title, 100) || !body.title.trim() || typeof body.pinned !== "boolean" ||
      !Array.isArray(body.turns) || !body.turns.length || body.turns.length > 100 || !body.turns.every(validTurn)) return reply({}, 400)
    const thread: Thread = { id, title: body.title.trim(), pinned: body.pinned, updated: Date.now(), turns: body.turns }
    await mkdir(dir, { mode: 0o700, recursive: true })
    const temp = join(dir, randomUUID())
    try {
      await writeFile(temp, seal(id, "thread", Buffer.from(JSON.stringify(thread))), { mode: 0o600, flag: "wx" })
      await rename(temp, join(dir, "thread"))
    } finally { await rm(temp, { force: true }) }
    return reply(summary(thread))
  } catch { return reply({ detail: "Chat history unavailable." }, 503) }
}
export { chats as GET, chats as PUT, chats as DELETE }
