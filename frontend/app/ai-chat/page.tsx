"use client"

import { useState, useEffect, useRef } from "react"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { ErrorAlert } from "@/components/ui/alert"
import { EmptyState } from "@/components/ui/empty-state"
import { Segmented } from "@/components/ui/segmented"
import { SkeletonLines } from "@/components/ui/skeleton-lines"
import { Markdown } from "@/components/markdown"
import { ArrowUp, Check, Copy, HeartPulse, Loader2, MessagesSquare, Mic, MicOff, RotateCcw, Trash2, Zap } from "lucide-react"
import { PageWrapper } from "@/components/page-wrapper"
import { cn } from "@/lib/utils"

type Mode = "chat" | "quick"

interface ChatEntry {
  user: string
  ai: string
}

const PENDING = "..."

const predefinedQuestions = [
  "What are the symptoms of diabetes?",
  "How can I prevent heart disease?",
  "What foods help lower blood pressure?",
  "What are healthy BMI ranges by age?",
  "How often should I check my glucose levels?",
  "What are the benefits of regular exercise?",
  "How much water should I drink daily?",
  "What vitamins are essential for immune health?",
]

function Suggestions({ onPick, disabled }: { onPick: (question: string) => void; disabled: boolean }) {
  return (
    <div className="grid w-full grid-cols-1 gap-2 sm:grid-cols-2">
      {predefinedQuestions.map((question) => (
        <button
          key={question}
          type="button"
          onClick={() => onPick(question)}
          disabled={disabled}
          className="rounded-xl border bg-card px-3.5 py-2.5 text-left text-sm transition-colors hover:border-primary/40 hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50"
        >
          {question}
        </button>
      ))}
    </div>
  )
}

export default function AIChat() {
  const [mode, setMode] = useState<Mode>("chat")
  const [customPrompt, setCustomPrompt] = useState("")
  const [askedQuestion, setAskedQuestion] = useState("")
  const [aiResponse, setAiResponse] = useState("")
  const [chatHistory, setChatHistory] = useState<ChatEntry[]>([])
  const [message, setMessage] = useState("")
  const [isListening, setIsListening] = useState(false)
  const [asking, setAsking] = useState(false)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState("")
  const [copied, setCopied] = useState("")

  const chatContainerRef = useRef<HTMLDivElement>(null)
  const recognitionRef = useRef<any>(null)

  // Keep the latest message in view
  useEffect(() => {
    const container = chatContainerRef.current
    if (container && chatHistory.length > 0) {
      container.scrollTo({ top: container.scrollHeight, behavior: "smooth" })
    }
  }, [chatHistory, mode])

  // Clear error after 5 seconds
  useEffect(() => {
    if (error) {
      const timer = setTimeout(() => setError(""), 5000)
      return () => clearTimeout(timer)
    }
  }, [error])

  // Cleanup speech recognition on unmount
  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        recognitionRef.current.stop()
      }
    }
  }, [])

  const describeError = (err: any, fallback: string) => {
    if (err.name === "AbortError") return "Request timed out. Please try again."
    if (err.message.includes("fetch")) return "Cannot connect to AI service. Please check if the server is running."
    return err.message || fallback
  }

  const postJson = async (path: string, body: unknown) => {
    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), 30000) // 30 second timeout

    try {
      const res = await fetch(`http://localhost:8000${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: controller.signal,
      })

      if (!res.ok) {
        throw new Error(`Server error: ${res.status} ${res.statusText}`)
      }

      const data = await res.json()

      if (data.error) {
        throw new Error(data.error)
      }

      return data
    } finally {
      clearTimeout(timeoutId)
    }
  }

  const handleAskAI = async (prompt: string) => {
    const question = prompt.trim()
    if (!question) {
      setError("Please enter a question")
      return
    }

    setAsking(true)
    setAskedQuestion(question)
    setAiResponse("")
    setError("")

    try {
      const data = await postJson("/openrouter/ask", { prompt: question })
      setAiResponse(data.response || "No response received")
      setCustomPrompt("")
    } catch (err) {
      setError(describeError(err, "Failed to get AI response"))
      console.error("Ask AI failed:", err)
    } finally {
      setAsking(false)
    }
  }

  const sendChatMessage = async (text: string) => {
    const userMessage = text.trim()
    if (!userMessage || sending) return

    const historyFormatted = chatHistory.map((entry) => `User: ${entry.user}\nAssistant: ${entry.ai}`)

    // Add user message immediately for better UX
    setChatHistory((prev) => [...prev, { user: userMessage, ai: PENDING }])
    setMessage("")
    setSending(true)
    setError("")

    try {
      const data = await postJson("/openrouter/chat", {
        history: historyFormatted,
        user_message: userMessage,
      })

      // Update the last entry with the real AI response
      setChatHistory((prev) => [
        ...prev.slice(0, -1),
        { user: userMessage, ai: data.response || "No response received" },
      ])
    } catch (err) {
      // Remove the temporary entry and show error
      setChatHistory((prev) => prev.slice(0, -1))
      setMessage(userMessage) // Restore the message
      setError(describeError(err, "Failed to send message"))
      console.error("Chat failed:", err)
    } finally {
      setSending(false)
    }
  }

  const startListening = () => {
    const speechWindow = window as any
    const SpeechRecognition = speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition

    if (!SpeechRecognition) {
      setError("Speech recognition not supported in this browser.")
      return
    }

    const recognition = new SpeechRecognition()
    recognitionRef.current = recognition

    recognition.lang = "en-US"
    recognition.interimResults = false
    recognition.maxAlternatives = 1
    recognition.continuous = false

    recognition.onstart = () => {
      setIsListening(true)
      setError("")
    }

    recognition.onerror = (event: any) => {
      console.error("Speech recognition error:", event.error)
      setIsListening(false)

      switch (event.error) {
        case "no-speech":
          setError("No speech detected. Please try again.")
          break
        case "audio-capture":
          setError("No microphone found. Please check your microphone.")
          break
        case "not-allowed":
          setError("Microphone access denied. Please allow microphone access.")
          break
        default:
          setError("Speech recognition error. Please try again.")
      }
    }

    recognition.onend = () => {
      setIsListening(false)
    }

    recognition.onresult = (event: any) => {
      const transcript = event.results[0][0].transcript
      setMessage((prev) => (prev + " " + transcript).trim())
    }

    try {
      recognition.start()
    } catch (err) {
      setError("Failed to start speech recognition.")
      setIsListening(false)
    }
  }

  const stopListening = () => {
    if (recognitionRef.current) {
      recognitionRef.current.stop()
    }
    setIsListening(false)
  }

  const copyToClipboard = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(id)
      setTimeout(() => setCopied(""), 2000)
    } catch (err) {
      setError("Failed to copy to clipboard")
    }
  }

  const clearChat = () => {
    setChatHistory([])
    setMessage("")
    setError("")
  }

  const retryLastMessage = () => {
    if (chatHistory.length > 0) {
      const lastUserMessage = chatHistory[chatHistory.length - 1].user
      setChatHistory((prev) => prev.slice(0, -1))
      setMessage(lastUserMessage)
    }
  }

  const copyButton = (text: string, id: string) => (
    <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => copyToClipboard(text, id)}>
      {copied === id ? <Check /> : <Copy />}
      {copied === id ? "Copied" : "Copy"}
    </Button>
  )

  const avatar = (
    <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
      <HeartPulse className="h-4 w-4" />
    </span>
  )

  return (
    <PageWrapper
      title="AI health assistant"
      description="Chat with context, or get a one-off answer to a single question."
      fill
      actions={
        <Segmented<Mode>
          label="Chat mode"
          value={mode}
          onChange={setMode}
          options={[
            { value: "chat", label: "Conversation", icon: MessagesSquare },
            { value: "quick", label: "Quick answer", icon: Zap },
          ]}
        />
      }
    >
      <ErrorAlert message={error} onDismiss={() => setError("")} className="mb-3" />

      <Card className="flex min-h-0 flex-1 flex-col overflow-hidden">
        {mode === "chat" ? (
          <>
            {chatHistory.length > 0 && (
              <div className="flex items-center justify-end gap-1 border-b px-3 py-2">
                <Button variant="ghost" size="sm" onClick={retryLastMessage} disabled={sending}>
                  <RotateCcw />
                  Retry last
                </Button>
                <Button variant="ghost" size="sm" onClick={clearChat} disabled={sending}>
                  <Trash2 />
                  Clear
                </Button>
              </div>
            )}

            <div ref={chatContainerRef} className="scrollbar-thin min-h-0 flex-1 overflow-y-auto" aria-live="polite">
              {chatHistory.length === 0 ? (
                <div className="mx-auto flex min-h-full max-w-2xl flex-col items-center justify-center px-4 py-6">
                  <EmptyState icon={HeartPulse} title="How can I help today?" className="pt-0 pb-6">
                    Ask about symptoms, health topics or wellness goals. Follow-up questions keep their context.
                  </EmptyState>
                  <Suggestions onPick={sendChatMessage} disabled={sending} />
                </div>
              ) : (
                <ol className="mx-auto max-w-3xl space-y-6 px-4 py-6">
                  {chatHistory.map((entry, i) => (
                    <li key={i} className="animate-fade-up space-y-4">
                      <div className="flex justify-end">
                        <p className="max-w-[85%] whitespace-pre-wrap break-words rounded-2xl rounded-br-md bg-primary px-4 py-2.5 text-sm leading-relaxed text-primary-foreground">
                          {entry.user}
                        </p>
                      </div>
                      <div className="flex items-start gap-3">
                        {avatar}
                        <div className="min-w-0 flex-1">
                          {entry.ai === PENDING ? (
                            <SkeletonLines label="AI is thinking" />
                          ) : (
                            <>
                              <Markdown className="pt-1">{entry.ai}</Markdown>
                              <div className="mt-1 -ml-2">{copyButton(entry.ai, `chat-${i}`)}</div>
                            </>
                          )}
                        </div>
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </div>

            <div className="border-t p-3 sm:p-4">
              <form
                className="mx-auto flex max-w-3xl items-end gap-2"
                onSubmit={(e) => {
                  e.preventDefault()
                  sendChatMessage(message)
                }}
              >
                <Button
                  variant="outline"
                  size="icon"
                  className={cn("h-11 w-11 shrink-0", isListening && "border-destructive text-destructive")}
                  onClick={isListening ? stopListening : startListening}
                  disabled={sending}
                  aria-label={isListening ? "Stop voice input" : "Start voice input"}
                  title={isListening ? "Stop voice input" : "Start voice input"}
                >
                  {isListening ? <MicOff className="animate-pulse" /> : <Mic />}
                </Button>
                <Textarea
                  rows={1}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                      e.preventDefault()
                      sendChatMessage(message)
                    }
                  }}
                  placeholder={isListening ? "Listening..." : "Ask a question..."}
                  aria-label="Message"
                  className="max-h-32 min-h-[2.75rem] flex-1 resize-none py-2.5 [field-sizing:content]"
                  disabled={isListening}
                />
                <Button
                  type="submit"
                  size="icon"
                  className="h-11 w-11 shrink-0"
                  disabled={sending || !message.trim() || isListening}
                  aria-label="Send message"
                >
                  {sending ? <Loader2 className="animate-spin" /> : <ArrowUp />}
                </Button>
              </form>
              <p className="mt-2 text-center text-xs text-muted-foreground">
                Enter to send, Shift + Enter for a new line. AI answers can be wrong.
              </p>
            </div>
          </>
        ) : (
          <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto">
            <div className="mx-auto max-w-2xl space-y-6 px-4 py-6">
              <form
                className="space-y-3"
                onSubmit={(e) => {
                  e.preventDefault()
                  handleAskAI(customPrompt)
                }}
              >
                <Textarea
                  value={customPrompt}
                  onChange={(e) => setCustomPrompt(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && customPrompt.trim() && !asking) {
                      e.preventDefault()
                      handleAskAI(customPrompt)
                    }
                  }}
                  placeholder="Enter your health question..."
                  aria-label="Your question"
                  className="min-h-[6.5rem] resize-none"
                  disabled={asking}
                />
                <div className="flex items-center justify-between gap-3">
                  <p className="text-xs text-muted-foreground">Ctrl + Enter to send</p>
                  <Button type="submit" disabled={asking || !customPrompt.trim()}>
                    {asking ? <Loader2 className="animate-spin" /> : <Zap />}
                    {asking ? "Thinking..." : "Ask AI"}
                  </Button>
                </div>
              </form>

              {(asking || aiResponse) && (
                <section className="rounded-2xl border bg-muted/40 p-4 sm:p-5" aria-live="polite">
                  <h2 className="mb-3 text-sm font-semibold">{askedQuestion}</h2>
                  {asking ? (
                    <SkeletonLines label="AI is thinking" />
                  ) : (
                    <>
                      <Markdown>{aiResponse}</Markdown>
                      <div className="mt-2 -ml-2">{copyButton(aiResponse, "ai-response")}</div>
                    </>
                  )}
                </section>
              )}

              <div className="space-y-2.5">
                <p className="text-sm font-semibold text-muted-foreground">Common questions</p>
                <Suggestions onPick={handleAskAI} disabled={asking} />
              </div>
            </div>
          </div>
        )}
      </Card>
    </PageWrapper>
  )
}
