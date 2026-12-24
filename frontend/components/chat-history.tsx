"use client"

import { useEffect, useState } from "react"
import * as Dialog from "@radix-ui/react-dialog"
import { Pencil, Pin, Trash2, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import type { Summary, Thread } from "@/lib/chat"

export async function chatRequest(id = "", method = "GET", thread?: Thread) {
  const response = await fetch(`/api/chats${id ? `?id=${encodeURIComponent(id)}` : ""}`, {
    method, cache: "no-store", headers: { "Content-Type": "application/json" }, body: thread && JSON.stringify(thread),
  })
  if (!response.ok) throw new Error("Chat history unavailable")
  return response.json()
}

export function ChatHistory({ close, open, update }: { close: () => void; open: (chat: Thread) => void; update: (id: string, summary?: Summary) => void }) {
  const [items, setItems] = useState<Summary[]>([])
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState("")
  const [search, setSearch] = useState("")
  const [action, setAction] = useState<{ id: string; remove: boolean }>()
  const [title, setTitle] = useState("")
  useEffect(() => {
    chatRequest().then(setItems).catch(() => setError("Saved chats are unavailable on this server.")).finally(() => setBusy(false))
  }, [])
  async function run(id: string, task: "open" | "remove" | "rename" | "pin") {
    setBusy(true); setError("")
    try {
      if (task === "remove") {
        await chatRequest(id, "DELETE"); update(id); setItems(items.filter(t => t.id !== id))
      } else {
        const thread: Thread = await chatRequest(id)
        if (task === "open") return open(thread)
        if (task === "rename") thread.title = title.trim()
        else thread.pinned = !thread.pinned
        const updated: Summary = await chatRequest(id, "PUT", thread)
        update(id, updated)
        setItems([updated, ...items.filter(t => t.id !== id)].sort((a, b) => Number(b.pinned) - Number(a.pinned)))
      }
      setAction(undefined)
    } catch { setError("Couldn’t update chat history. Reopen history and try again.") }
    finally { setBusy(false) }
  }
  const results = items.filter(t => t.title.toLowerCase().includes(search.trim().toLowerCase()))
  return <Dialog.Root open onOpenChange={v => { if (!v && !busy) close() }}><Dialog.Portal>
    <Dialog.Overlay className="fixed inset-0 z-50 bg-black/40" />
    <Dialog.Content className="fixed right-2 top-2 z-50 flex h-[calc(100dvh-1rem)] w-[min(29rem,96vw)] flex-col gap-4 rounded-3xl border bg-card p-5 shadow-lift">
      <div className="flex items-center justify-between"><Dialog.Title className="text-xl font-bold">Chat history</Dialog.Title><Dialog.Close asChild><Button disabled={busy} size="icon" variant="ghost" aria-label="Close"><X /></Button></Dialog.Close></div>
      <Dialog.Description className="text-sm text-muted-foreground">Saved for your account on this local server. Temporary chats aren’t listed.</Dialog.Description>
      <input type="search" aria-label="Search chats" className="min-h-11 rounded-xl border bg-background px-3" placeholder="Search chat titles" value={search} onChange={e => setSearch(e.target.value)} />
      {error && <p role="alert">{error}</p>}{busy ? <p role="status">Loading…</p> : !results.length && !error && <p>{search ? "No matches." : "No saved chats yet."}</p>}
      <ul className="min-h-0 divide-y overflow-y-auto p-1">{results.map(item => <li key={item.id} className="py-2">
        <div className="flex items-center">
          <button disabled={busy} className="min-w-0 flex-1 rounded-xl px-2 py-3 text-left hover:bg-muted" onClick={() => run(item.id, "open")}><strong className="block truncate text-sm">{item.title}</strong><span className="text-xs text-muted-foreground">{item.pinned && "Pinned · "}{new Date(item.updated).toLocaleDateString()}</span></button>
          <Button disabled={busy} size="icon" variant="ghost" aria-label={`Pin ${item.title}`} aria-pressed={item.pinned} onClick={() => run(item.id, "pin")}><Pin className={item.pinned ? "fill-current" : ""} /></Button>
          <Button disabled={busy} size="icon" variant="ghost" aria-label={`Rename ${item.title}`} onClick={() => { setTitle(item.title); setAction({ id: item.id, remove: false }) }}><Pencil /></Button>
          <Button disabled={busy} size="icon" variant="ghost" aria-label={`Delete ${item.title}`} onClick={() => setAction({ id: item.id, remove: true })}><Trash2 /></Button>
        </div>
        {action?.id === item.id && <form className="space-y-2 rounded-xl bg-muted p-3" onSubmit={e => { e.preventDefault(); void run(item.id, action.remove ? "remove" : "rename") }}>
          {action.remove ? <p>Permanently delete this chat?</p> : <input aria-label="Chat title" maxLength={100} required className="min-h-11 w-full rounded-xl border bg-background px-3" value={title} onChange={e => setTitle(e.target.value)} />}
          <Button disabled={busy || (!action.remove && !title.trim())} type="submit" variant={action.remove ? "destructive" : "default"}>{action.remove ? "Delete chat" : "Save title"}</Button>
          <Button disabled={busy} variant="ghost" onClick={() => setAction(undefined)}>Cancel</Button>
        </form>}
      </li>)}</ul>
    </Dialog.Content>
  </Dialog.Portal></Dialog.Root>
}
