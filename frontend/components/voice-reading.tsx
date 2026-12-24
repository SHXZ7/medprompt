"use client"

import { useEffect, useRef, useState } from "react"
import { Mic, Square } from "lucide-react"
import { Button } from "@/components/ui/button"
import { parseReading, type SpokenReading } from "@/lib/spoken-reading"
import { recordClip } from "@/lib/voice-clip"

interface Recognizer {
  lang: string
  interimResults: boolean
  start(): void
  abort(): void
  stop(): void
  onspeechstart: () => void
  onspeechend: () => void
  onresult: (event: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void
  onend: () => void
  onerror: (event: { error: string }) => void
}

export function useVoiceReading(gemini: boolean) {
  const active = useRef<Pick<Recognizer, "abort" | "stop"> | null>(null)
  const [processing, setProcessing] = useState(false)
  const [speaking, setSpeaking] = useState(false)
  const [error, setError] = useState("")
  const [supported, setSupported] = useState(true)

  function cancel() {
    const current = active.current
    active.current = null
    current?.abort()
  }
  useEffect(() => cancel, [])

  function start(review: (reading: SpokenReading) => void) {
    cancel()
    setProcessing(false)
    setSpeaking(false)
    setError("")
    if (gemini) {
      active.current = recordClip({
        speaking: setSpeaking,
        processing: () => { setSpeaking(false); setProcessing(true) },
        fail: message => { setProcessing(false); setError(message) },
        review,
      })
      return
    }
    const speech = window as Window & { SpeechRecognition?: new () => Recognizer; webkitSpeechRecognition?: new () => Recognizer }
    const Recognition = speech.SpeechRecognition || speech.webkitSpeechRecognition
    setSupported(!!Recognition)
    if (!Recognition) return setError("Voice unavailable. Use Add reading.")
    try {
      const recognizer = new Recognition()
      active.current = recognizer
      recognizer.lang = "en-US"
      recognizer.interimResults = true
      function finish(message: string) {
        if (active.current !== recognizer) return
        active.current = null
        setSpeaking(false)
        setError(message)
      }
      recognizer.onspeechstart = () => { if (active.current === recognizer) setSpeaking(true) }
      recognizer.onspeechend = () => { if (active.current === recognizer) setSpeaking(false) }
      recognizer.onresult = event => {
        if (active.current !== recognizer) return
        const results = Array.from(event.results)
        if (results.some(result => result.isFinal === false)) return setSpeaking(true)
        const draft = parseReading(results.map(result => result[0]?.transcript).join(" ").trim())
        if (!draft) return finish("Try “Weight 72 kilograms”.")
        finish("")
        review(draft)
      }
      recognizer.onerror = event => finish(event.error === "not-allowed" ? "Allow microphone access to speak." : "Couldn’t hear you. Try again.")
      recognizer.onend = () => finish("No reading heard. Try again.")
      recognizer.start()
    } catch {
      cancel()
      setError("Microphone unavailable.")
    }
  }

  return { start, cancel, stop: () => active.current?.stop(), speaking, error, supported, processing, gemini }
}

export function VoiceReading({ voice, retry }: { voice: ReturnType<typeof useVoiceReading>; retry: () => void }) {
  return <>
    {voice.error ? <p role="alert" className="pl-3 text-xs">{voice.error}</p> : <>
      <div aria-hidden className="ml-3 flex h-8 items-center gap-[3px] text-violet-300" data-speaking={voice.speaking}>
        {[8, 16, 24, 13, 27, 19, 10, 20, 8].map((height, i) => <span key={i}
          className={`w-[3px] rounded-full bg-current ${voice.speaking ? "motion-safe:animate-[voice-bar_450ms_ease-in-out_infinite_alternate]" : ""}`}
          style={{ height: voice.speaking ? height : 4, animationDelay: `${-i * 137}ms` }} />)}
      </div>
      <span className="mx-2 text-xs" role="status">{voice.processing ? "Processing…" : "Listening…"}</span>
    </>}
    {voice.supported && !voice.processing && (!voice.gemini || voice.error) && <Button size="icon" variant="ghost" className="shrink-0" aria-label={voice.error ? "Try again" : "Stop listening"} onClick={voice.error ? retry : voice.stop}>
      {voice.error ? <Mic /> : <Square className="fill-current" />}
    </Button>}
  </>
}
