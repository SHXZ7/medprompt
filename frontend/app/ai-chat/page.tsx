"use client"

import { useEffect, useRef, useState } from "react"
import { Activity, ArrowUp, ArrowUpRight, Check, Copy, FileText, History, Leaf, Mic, Paperclip, Pencil, Plus, RotateCcw, Sparkles, Square, Stethoscope, X } from "lucide-react"
import { useAuth } from "@/components/auth-provider"
import { Button } from "@/components/ui/button"
import { Markdown } from "@/components/markdown"
import { ChatContext, type ContextTab } from "@/components/chat-context"
import { ChatHistory, chatRequest } from "@/components/chat-history"
import { ChatModelPicker } from "@/components/chat-model-picker"
import { ChatReading } from "@/components/chat-reading"
import { models, sources, takeScore, emergency, urgent, type Model, type Thread, type Turn } from "@/lib/chat"
import { localMinute } from "@/lib/readings"
import { recordClip } from "@/lib/voice-clip"
import { useRecordTool } from "@/lib/weekly-plan"

const prompts = [
  { icon: Activity, title: "Explore my trends", text: "What patterns stand out in these readings?", color: "bg-emerald-50 border-emerald-200 dark:bg-emerald-950 dark:border-emerald-800", badge: "bg-emerald-200 text-emerald-950 -rotate-6", tab: "trends" },
  { icon: FileText, title: "Explain a report", text: "Explain these results in plain language and flag anything I should ask about.", color: "bg-amber-50 border-amber-200 dark:bg-amber-950 dark:border-amber-800", badge: "bg-amber-200 text-amber-950 rotate-6", tab: "reports" },
  { icon: Leaf, title: "Plan a balanced meal", text: "What are some simple ways to balance my meals?", color: "bg-violet-50 border-violet-200 dark:bg-violet-950 dark:border-violet-800", badge: "bg-violet-200 text-violet-950 rotate-3" },
  { icon: Stethoscope, title: "Prepare for a visit", text: "Help me prepare questions for my next checkup.", color: "bg-blue-50 border-blue-200 dark:bg-blue-950 dark:border-blue-800", badge: "bg-blue-200 text-blue-950 -rotate-3" },
] as const

function ChatGreeting() {
  return <svg aria-hidden viewBox="0 0 164 104" className="mx-auto h-[clamp(4rem,12dvh,7rem)] shrink-0">
    <ellipse cx="82" cy="96" rx="32" ry="4" fill="#7795fa" opacity=".18" />
    <g transform="rotate(-7 82 48)" strokeLinecap="round" strokeLinejoin="round">
      <path d="M64 12h36q25 0 25 26v12q0 26-25 26H78L58 88l3-13Q39 72 39 50V38q0-26 25-26Z" fill="#2563eb" stroke="#1746ba" strokeWidth="2" />
      <path d="M47 35Q48 19 66 19h21" fill="none" stroke="#699bff" strokeWidth="4" />
      <path d="M67 39v6m29-6v6m-21 7q7 9 14 0" fill="none" stroke="white" strokeWidth="5" />
      <path d="M55 50h5m43 0h5" stroke="#ffafbf" strokeWidth="5" />
    </g>
    <path d="M23 26q2 13 14 15-12 2-14 15-2-13-14-15 12-2 14-15Z" fill="#ffcf46" stroke="#d99b19" strokeWidth="1.5" />
    <path d="M130 34c-21-10-9-24 0-16 9-13 24 0 0 16Z" fill="#ff899c" stroke="#dc476c" strokeWidth="1.5" transform="rotate(14 130 24)" />
    <path d="M138 57v14m-7-7h14" stroke="#37c7a2" strokeWidth="6" strokeLinecap="round" />
    <circle cx="39" cy="74" r="4" fill="#ab94ff" />
  </svg>
}

const empty = (): Thread => ({ id: "", turns: [], title: "", pinned: false, updated: 0 })

export default function AIChat() {
  const { user } = useAuth()
  return user && <Chat key={user.id} user={user.id} voice={!!user.geminiVoice} />
}

function Chat({ user, voice }: { user: string; voice: boolean }) {
  const record = useRecordTool("chat")
  const [thread, setThread] = useState<Thread>(empty)
  const [model, setModel] = useState<Model>("groq")
  const [temporary, setTemporary] = useState(process.env.NODE_ENV === "production")
  const [text, setText] = useState("")
  const [context, setContext] = useState("")
  const [panel, setPanel] = useState<ContextTab>()
  const [history, setHistory] = useState(false)
  const [pending, setPending] = useState<Turn>()
  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [unsaved, setUnsaved] = useState(false)
  const [error, setError] = useState("")
  const [copied, setCopied] = useState(-1)
  const [mic, setMic] = useState<"listening" | "processing">()
  const [speaking, setSpeaking] = useState(false)
  const clip = useRef<ReturnType<typeof recordClip> | null>(null)
  const request = useRef<AbortController | null>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const log = useRef<HTMLDivElement>(null)
  const follow = useRef(true)
  const turns = thread.turns
  const locked = !!pending || saving || !!mic
  const last = turns[turns.length - 1]

  useEffect(() => {
    const assessment = takeScore(user)
    if (assessment && 'finding' in assessment) {
      setText("What does this lab test measure and what should I ask my clinician?")
      setContext(assessment.finding)
    } else if (assessment) {
      setText(assessment.sample ? "Explain this fictional example and the limitations of the model." : "Explain my assessment score, its limitations and what to ask my clinician.")
      setContext(`MedPrompt diabetes assessment model score: ${assessment.score} on a 0–1 scale. Experimental, not a calibrated probability.${assessment.sample ? " Fictional example only." : ""}`)
    }
    return () => { request.current?.abort(); clip.current?.abort() }
  }, [user])
  useEffect(() => {
    const box = log.current
    if (box && follow.current && (pending || turns.length)) box.scrollTop = box.scrollHeight
  }, [turns, pending])
  useEffect(() => {
    const box = input.current
    if (box) { box.style.height = "auto"; box.style.height = `${Math.min(135, box.scrollHeight)}px` }
  }, [text])

  function reset(next = empty()) {
    if ((unsaved || (temporary && turns.length) || text || context) && !window.confirm("Leave this chat and discard unsaved messages or drafts?")) return
    setThread(next); setHistory(false); setUnsaved(false); setError(""); setEditing(false)
    setText(""); setContext(""); setCopied(-1); follow.current = true
    if (next.id) { setTemporary(false); setModel(next.turns[next.turns.length - 1].model) }
    input.current?.focus()
  }
  async function persist(next: Thread) {
    setSaving(true)
    try { await chatRequest(next.id, "PUT", next); setUnsaved(false) }
    catch { setUnsaved(true) }
    finally { setSaving(false) }
  }
  async function send(retry = false) {
    const question = retry ? last.question : text.trim()
    const shared = retry ? last.context : context
    if (!question || locked || request.current) return
    const prior = retry || editing ? turns.slice(0, -1) : turns
    if (prior.length >= 100) return setError("This chat has 100 messages. Start a new chat to continue.")
    const controller = new AbortController(); request.current = controller
    const turn = { question, context: shared, model, answer: "", time: retry || editing ? last.time : localMinute() }
    setPending(turn); setError(""); setCopied(-1); follow.current = true
    if (retry) setEditing(true)
    try {
      const response = await fetch("/api/chat", {
        method: "POST", signal: controller.signal, headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question, context: shared, model, history: prior.slice(-8) }),
      })
      if (response.status === 401) window.dispatchEvent(new Event("medprompt:unauthorized"))
      if (!response.ok) { setError((await response.json()).detail || "Please retry."); return }
      if (!response.body) throw new Error()
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
      let answer = ""
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        answer += value
        setPending({ ...turn, answer })
      }
      if (!answer.trim() || controller.signal.aborted) throw new Error()
      const next = { ...thread, id: thread.id || crypto.randomUUID(), title: thread.title || question.replace(/\s+/g, " ").slice(0, 64), updated: Date.now(), turns: [...prior, { ...turn, answer }] }
      setThread(next); setPending(undefined); setText(""); setContext(""); setEditing(false)
      if (!temporary) { record(); await persist(next) }
    } catch {
      setError(controller.signal.aborted ? "Reply stopped." : "The response was interrupted. Retry or choose another model.")
    } finally {
      if (retry) setEditing(false)
      request.current = null; setPending(undefined)
      requestAnimationFrame(() => input.current?.focus())
    }
  }
  function cancelVoice() { clip.current?.abort(); setMic(undefined); setSpeaking(false) }
  function listen() {
    setError(""); setMic("listening"); setSpeaking(false)
    clip.current = recordClip({
      speaking: setSpeaking, processing: () => { setSpeaking(false); setMic("processing") },
      dictate: phrase => {
        const draft = [text, phrase].filter(Boolean).join(" ")
        if (draft.length > 4000) setError("Message too long. Shorten the draft and dictate again.")
        else setText(draft)
        setMic(undefined); requestAnimationFrame(() => input.current?.focus())
      },
      fail: message => { setError(message); setMic(undefined) },
    })
  }
  const visible = pending ? [...(editing ? turns.slice(0, -1) : turns), pending] : turns
  return <div onKeyDown={e => { if (e.key === "Escape" && mic) cancelVoice() }} className="mx-auto flex h-[calc(100dvh-4rem)] min-h-[34rem] max-w-7xl flex-col px-4 py-7 sm:px-6 sm:py-8 lg:px-8 lg:py-10">
    <header className="mb-8 flex flex-wrap items-end justify-between gap-5">
      <h1 className="text-[1.75rem] font-bold tracking-[-0.045em] sm:text-4xl lg:text-[2.5rem]">AI Chat</h1>
      <div className="flex items-center gap-1.5">
        {process.env.NODE_ENV !== "production" && <Button aria-label="Chat history" title="Chat history" disabled={locked} size="sm" variant="outline" onClick={() => setHistory(true)}><History aria-hidden /><span className="hidden sm:inline">History</span></Button>}
        <Button size="sm" disabled={locked} onClick={() => reset()}><Plus aria-hidden />New chat</Button>
      </div>
    </header>
    <div ref={log} role="log" aria-label="Conversation" aria-busy={!!pending} onScroll={e => {
      const box = e.currentTarget; follow.current = box.scrollHeight - box.scrollTop - box.clientHeight < 80
    }} className="min-h-0 flex-1 overflow-y-auto px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {!visible.length ? <div className="chat-welcome mx-auto flex min-h-full max-w-2xl flex-col justify-center gap-5 py-3 text-center sm:gap-7">
        <ChatGreeting />
        <div><h2 className="text-3xl font-bold tracking-[-0.04em] sm:text-4xl">What’s on your mind?</h2><p className="mt-2 text-sm leading-5 text-muted-foreground">Type a question, use your voice, or pick a starting point.</p></div>
        <div className="grid grid-cols-2 gap-2 sm:gap-3">{prompts.map(p => <button key={p.title} disabled={locked || !!context || !!text} onClick={() => {
          setText(p.text); if ("tab" in p) setPanel(p.tab); else input.current?.focus()
        }} className={`group relative flex flex-col items-start gap-3 rounded-[1.35rem] border p-3 text-left text-sm font-semibold shadow-soft transition hover:shadow-md motion-safe:enabled:hover:-translate-y-0.5 focus-visible:ring-2 disabled:opacity-60 min-[480px]:flex-row min-[480px]:items-center sm:p-4 ${p.color}`}>
          <span className={`grid size-10 shrink-0 place-items-center rounded-2xl transition-transform group-hover:rotate-0 ${p.badge}`}><p.icon size={20} aria-hidden /></span>{p.title}
          <ArrowUpRight aria-hidden size={16} className="absolute right-3 top-3 opacity-50 group-hover:opacity-100 min-[480px]:static min-[480px]:ml-auto" />
        </button>)}</div>
      </div> : <div className="mx-auto max-w-3xl space-y-8 py-4 [overflow-wrap:anywhere]">
        {visible.map((turn, i) => <article key={`${i}-${turn.time}`} className="space-y-4">
          <div className="ml-auto w-fit max-w-[92%] space-y-2 rounded-3xl rounded-br-md bg-foreground px-5 py-3 text-sm leading-6 text-background">
            <p className="whitespace-pre-wrap">{turn.question}</p>
            {turn.context && <details><summary className="cursor-pointer text-xs">Shared context</summary><p className="mt-2 whitespace-pre-wrap">{turn.context}</p></details>}
          </div>
          <div className="flex items-center gap-2 text-xs font-semibold"><span className="grid size-8 -rotate-6 place-items-center rounded-xl bg-violet-100 text-violet-900"><Sparkles size={17} aria-hidden /></span>{emergency.test(turn.question) ? "Urgent help" : models[turn.model]}</div>
          {turn.answer ? <Markdown>{turn.answer}</Markdown> : <p className="text-sm motion-safe:animate-pulse">Thinking…</p>}
          {turn !== pending && <>
            <ChatReading text={turn.question} time={turn.time} />
            {!!sources(turn.question).length && !emergency.test(turn.question) && <div className="flex flex-wrap items-center gap-2 text-xs">MedlinePlus:{sources(turn.question).map(s => <a key={s.path} className="rounded-full border bg-card px-3 py-2 underline" href={`https://medlineplus.gov/${s.path}`} target="_blank" rel="noreferrer">{s.name}</a>)}</div>}
            <div className="flex flex-wrap gap-1">
              <Button size="sm" variant="ghost" aria-label="Copy answer" onClick={async () => {
                try { await navigator.clipboard.writeText(turn.answer); setCopied(i) } catch { setError("Copy unavailable. Select the answer to copy it.") }
              }}>{copied === i ? <><Check />Copied</> : <><Copy />Copy</>}</Button>
              {turn === last && <>
                <Button disabled={locked || !!text || !!context} size="sm" variant="ghost" onClick={() => { setText(turn.question); setContext(turn.context); setEditing(true); input.current?.focus() }}><Pencil />Edit</Button>
                <Button disabled={locked || !!text || !!context} size="sm" variant="ghost" onClick={() => send(true)}><RotateCcw />Regenerate</Button>
              </>}
            </div>
          </>}
        </article>)}
      </div>}
    </div>
    <div className="mx-auto w-full max-w-3xl space-y-2">
      {unsaved && <div role="alert" className="text-sm">This chat hasn’t been saved. <Button disabled={locked} variant="link" onClick={() => persist(thread)}>Retry save</Button></div>}
      {error && <p role="alert" className="text-sm">{error}</p>}
      {mic && <div className="mx-auto flex w-fit items-center gap-3 rounded-full bg-zinc-900 pl-5 text-sm text-white"><div className="flex items-center gap-1" data-speaking={speaking} aria-hidden>{[10,18,26,14,22,10].map((h,i) => <span key={i} className={`w-1 rounded-full bg-violet-300 ${speaking ? "motion-safe:animate-[voice-bar_450ms_ease-in-out_infinite_alternate]" : ""}`} style={{ height: speaking ? h : 4, animationDelay: `${-i * 131}ms` }} />)}</div><span role="status">{mic === "listening" ? "Listening…" : "Transcribing…"}</span><Button autoFocus aria-label="Cancel dictation" size="icon" variant="ghost" className="text-white" onClick={cancelVoice}><X /></Button></div>}
      {!pending && emergency.test(text) && <p role="alert" className="rounded-xl bg-amber-100 p-3 text-sm text-amber-950">{urgent}</p>}
      <form onSubmit={e => { e.preventDefault(); void send() }} className="rounded-[1.65rem] border border-primary/20 bg-card p-2 shadow-[0_8px_30px_-12px_rgba(37,99,235,0.25)] transition-shadow focus-within:border-primary/60 focus-within:ring-4 focus-within:ring-primary/10">
        {editing && !pending && <div className="flex items-center justify-between px-3 text-xs">Replacing the last exchange<Button variant="ghost" size="sm" onClick={() => { setEditing(false); setText(""); setContext("") }}>Cancel edit</Button></div>}
        {context && !pending && <div className="flex items-start justify-between gap-2 rounded-2xl bg-muted px-3 text-sm"><details className="min-w-0 py-3"><summary className="cursor-pointer truncate">Attached · {context.split("\n")[0]}</summary><p className="max-h-36 overflow-auto whitespace-pre-wrap [overflow-wrap:anywhere]">{context}</p></details><Button disabled={locked} size="icon" variant="ghost" aria-label="Remove context" onClick={() => setContext("")}><X /></Button></div>}
        <textarea ref={input} rows={1} maxLength={4000} aria-label="Your message" disabled={locked} value={pending ? "" : text} placeholder="Ask a health question…" className="block min-h-12 w-full resize-none bg-transparent px-3 py-3 text-base outline-none placeholder:text-muted-foreground" onChange={e => setText(e.target.value)} onKeyDown={e => {
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); e.currentTarget.form?.requestSubmit() }
        }} />
        <div className="flex items-center gap-1">
          <Button variant="secondary" size="icon" className="shrink-0" aria-label="Add context" title="Attach a report, readings or checklist" disabled={locked} onClick={() => setPanel("reports")}><Paperclip /></Button>
          <ChatModelPicker model={model} disabled={locked} onChange={next => {
            if (next !== model && (!turns.length || window.confirm("Future messages will share up to 8 recent exchanges, including attached text, with the selected provider. Continue?"))) setModel(next)
          }} />
          <span className="ml-auto" />
          {voice && <Button className="shrink-0 bg-violet-100 text-violet-900 hover:bg-violet-200" size="icon" aria-label="Dictate message" aria-describedby="voice-notice" title="Send up to 15 seconds of audio to Google for transcription" disabled={locked} onClick={listen}><Mic /></Button>}
          {pending ? <Button key="stop" size="icon" aria-label="Stop reply" onClick={() => request.current?.abort()}><Square /></Button> : <Button key="send" type="submit" size="icon" aria-label="Send message" disabled={locked || !text.trim() || text.length > 4000}><ArrowUp /></Button>}
        </div>
      </form>
      <div className="flex flex-wrap items-center justify-center gap-x-4 text-center text-xs leading-5 text-muted-foreground">
        {!turns.length && process.env.NODE_ENV !== "production" ? <label className="flex min-h-7 cursor-pointer items-center gap-2 font-medium text-foreground" title="Skip local chat history and weekly activity tracking"><input type="checkbox" className="peer sr-only" checked={temporary} disabled={locked} onChange={e => setTemporary(e.target.checked)} /><span aria-hidden className="pointer-events-none h-5 w-9 rounded-full bg-slate-500 p-0.5 after:block after:size-4 after:rounded-full after:bg-white after:transition-transform peer-checked:bg-primary peer-checked:after:translate-x-4 peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-2" />Temporary chat</label> : <span>{temporary ? "Temporary chat" : saving ? "Saving…" : unsaved ? "Unsaved" : "Saved locally"}</span>}
        <span>{!turns.length && !temporary && "Saved locally. "}Use sample data. AI can make mistakes.</span>
        {voice && <span id="voice-notice">Google transcribes voice.</span>}
      </div>
    </div>
    {panel && <ChatContext user={user} initial={panel} close={() => setPanel(undefined)} attach={data => { setPanel(undefined); setContext(data); input.current?.focus() }} />}
    {history && <ChatHistory close={() => setHistory(false)} open={reset} update={(id, summary) => {
      if (thread.id === id) { if (summary) setThread({ ...thread, ...summary }); else { setThread(empty()); setUnsaved(false); setText(""); setContext(""); setEditing(false) } }
    }} />}
  </div>
}
