import { parseReading, type SpokenReading } from "@/lib/spoken-reading"

type Callbacks = {
  speaking: (value: boolean) => void
  processing: () => void
  fail: (message: string) => void
} & ({ review: (reading: SpokenReading) => void } | { dictate: (text: string) => void })

export function recordClip(callbacks: Callbacks) {
  const controller = new AbortController()
  const { signal } = controller
  let stream: MediaStream | undefined
  let recorder: MediaRecorder | undefined
  let context: AudioContext | undefined
  let timer: number | undefined
  let deadline: number | undefined
  let stopped = false

  function release() {
    window.clearInterval(timer)
    window.clearTimeout(deadline)
    stream?.getTracks().forEach(track => track.stop())
    if (context && context.state !== "closed") void context.close()
    context = undefined
  }
  function cancel() {
    controller.abort()
    if (recorder?.state === "recording") recorder.stop()
    release()
  }
  function fail(message: string) {
    if (signal.aborted) return
    cancel()
    callbacks.fail(message)
  }
  function stop() {
    if (stopped || signal.aborted) return
    if (recorder?.state !== "recording") return fail("No recording yet. Try again.")
    stopped = true
    recorder.stop()
    release()
    callbacks.processing()
  }
  async function send(clip: Blob) {
    if (signal.aborted) return
    if (!stopped || !clip.size || clip.size > 1024 * 1024) return fail("Try a shorter recording.")
    try {
      const chat = "dictate" in callbacks
      const response = await fetch(chat ? "/api/voice-reading?mode=chat" : "/api/voice-reading", { method: "POST", body: clip, signal, cache: "no-store" })
      if (signal.aborted) return
      if (response.status === 422) return fail(chat ? "Couldn’t hear that. Try again." : "Say one reading and its units.")
      if (!response.ok) return fail("Voice service unavailable. Try again later.")
      const { phrase } = await response.json()
      if (signal.aborted) return
      if (chat) return callbacks.dictate(phrase)
      const draft = typeof phrase === "string" && parseReading(phrase)
      if (!draft) return fail("Check the reading and try again.")
      if (!signal.aborted) callbacks.review(draft)
    } catch { fail("Couldn’t process audio. Try again.") }
  }
  async function begin() {
    try {
      const mimeType = ["audio/webm", "audio/ogg", "audio/mp4"].find(type => MediaRecorder.isTypeSupported(type))
      if (!mimeType) return fail("Recording unavailable. Use Add reading.")
      context = new AudioContext()
      stream = await navigator.mediaDevices.getUserMedia({ audio: { noiseSuppression: true } })
      if (signal.aborted) return release()
      const meter = context.createAnalyser()
      meter.fftSize = 1024
      context.createMediaStreamSource(stream).connect(meter)
      const samples = new Float32Array(meter.fftSize)
      const chunks: Blob[] = []
      recorder = new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 64000 })
      recorder.ondataavailable = event => { if (!signal.aborted) chunks.push(event.data) }
      recorder.onstop = () => void send(new Blob(chunks, { type: mimeType }))
      recorder.onerror = () => fail("Recording failed. Try again.")
      recorder.start()
      let lastSound = -Infinity
      let voiced = 0
      timer = window.setInterval(() => {
        meter.getFloatTimeDomainData(samples)
        // Use average signal energy so isolated clicks don't keep restarting the pause.
        const energy = samples.reduce((sum, sample) => sum + sample * sample, 0) / samples.length
        const now = performance.now()
        if (energy > 0.012 ** 2) { lastSound = now; voiced++ }
        callbacks.speaking(now - lastSound < 180)
        if (voiced >= 2 && now - lastSound >= 3000) stop()
      }, 60)
      deadline = window.setTimeout(() => voiced ? stop() : fail("No speech heard. Try again."), 15000)
    } catch { fail("Check microphone access and try again.") }
  }
  void begin()
  return { abort: cancel, stop }
}
