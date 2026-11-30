"use client"

import { useState, type ReactNode } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import { ErrorAlert } from "@/components/ui/alert"
import { EmptyState } from "@/components/ui/empty-state"
import { Segmented } from "@/components/ui/segmented"
import { SkeletonLines } from "@/components/ui/skeleton-lines"
import { Markdown } from "@/components/markdown"
import { FileDropzone } from "@/components/file-dropzone"
import { FileText, ImageIcon, Loader2, Search, Sparkles } from "lucide-react"
import { PageWrapper } from "@/components/page-wrapper"

type Tab = "pdf" | "image" | "ask"

interface Risk {
  risk_score?: number
  risk_level?: string
}

interface PdfResult {
  summary: string
  risk_score?: Risk
}

interface ImageResult {
  raw_text: string
  risk_score?: Risk
  ai_explanation: string
}

function RiskSummary({ risk }: { risk: Risk }) {
  const level = risk.risk_level ?? ""
  const variant = /high/i.test(level) ? "destructive" : /moderate/i.test(level) ? "warning" : "success"

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4">
      <div>
        <p className="text-xs font-medium text-muted-foreground">Risk score</p>
        <p className="text-2xl font-bold tracking-tight">{risk.risk_score?.toFixed(3) ?? "—"}</p>
      </div>
      {level && <Badge variant={variant} className="px-3 py-1 text-sm">{level}</Badge>}
    </div>
  )
}

function ResultSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="mb-2 text-sm font-semibold">{title}</h3>
      {children}
    </section>
  )
}

const preClass =
  "scrollbar-thin max-h-56 overflow-auto whitespace-pre-wrap break-words rounded-xl bg-muted/70 p-3 text-xs leading-relaxed"

export default function Documents() {
  const [tab, setTab] = useState<Tab>("pdf")
  const [pdfFile, setPdfFile] = useState<File | null>(null)
  const [pdfResponse, setPdfResponse] = useState<PdfResult | null>(null)
  const [reportImage, setReportImage] = useState<File | null>(null)
  const [imageResult, setImageResult] = useState<ImageResult | null>(null)
  const [ragPrompt, setRagPrompt] = useState("")
  const [ragAnswer, setRagAnswer] = useState("")
  const [ragContext, setRagContext] = useState("")
  const [ragConfidence, setRagConfidence] = useState<number | null>(null)
  const [busy, setBusy] = useState<Record<Tab, boolean>>({ pdf: false, image: false, ask: false })
  const [errors, setErrors] = useState<Record<Tab, string>>({ pdf: "", image: "", ask: "" })

  const start = (key: Tab) => {
    setBusy((prev) => ({ ...prev, [key]: true }))
    setErrors((prev) => ({ ...prev, [key]: "" }))
  }
  const finish = (key: Tab) => setBusy((prev) => ({ ...prev, [key]: false }))
  const fail = (key: Tab, message: string) => setErrors((prev) => ({ ...prev, [key]: message }))

  const upload = async (path: string, file: File) => {
    const formData = new FormData()
    formData.append("file", file)

    const res = await fetch(`http://localhost:8000${path}`, { method: "POST", body: formData })
    if (!res.ok) throw new Error("Upload failed")
    return res.json()
  }

  const handlePdfUpload = async () => {
    if (!pdfFile) return

    start("pdf")
    try {
      setPdfResponse(await upload("/openrouter/parse-pdf", pdfFile))
    } catch (err) {
      fail("pdf", "Failed to process PDF. Please try again.")
      setPdfResponse(null)
    } finally {
      finish("pdf")
    }
  }

  const handleImageUpload = async () => {
    if (!reportImage) return fail("image", "Please upload an image")

    start("image")
    try {
      setImageResult(await upload("/openrouter/parse-image", reportImage))
    } catch (err) {
      fail("image", "Failed to process image. Please try again.")
      setImageResult(null)
    } finally {
      finish("image")
    }
  }

  const handleRagQuery = async () => {
    if (!ragPrompt.trim()) return

    start("ask")
    try {
      const res = await fetch("http://localhost:8000/openrouter/ask-rag", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: ragPrompt }),
      })
      if (!res.ok) throw new Error("Query failed")
      const data = await res.json()
      setRagAnswer(data.response)
      setRagContext(data.context_used)
      setRagConfidence(typeof data.confidence === "number" ? data.confidence : null)
    } catch (error) {
      fail("ask", "Failed to query documents. Please try again.")
      setRagAnswer("")
      setRagContext("")
      setRagConfidence(null)
    } finally {
      finish("ask")
    }
  }

  const resultCard = (loading: boolean, loadingLabel: string, empty: ReactNode, result: ReactNode) => (
    <Card className="lg:col-span-3" aria-live="polite">
      <CardHeader>
        <CardTitle>Results</CardTitle>
      </CardHeader>
      <CardContent>
        {loading ? <SkeletonLines label={loadingLabel} /> : result ? <div className="animate-fade-up space-y-5">{result}</div> : empty}
      </CardContent>
    </Card>
  )

  return (
    <PageWrapper
      title="Documents"
      description="Upload medical reports for AI summaries and risk estimates, then ask questions about them."
    >
      <div className="flex flex-col gap-5">
        <Segmented<Tab>
          label="Document tools"
          value={tab}
          onChange={setTab}
          options={[
            { value: "pdf", label: "PDF report", icon: FileText },
            { value: "image", label: "Lab image", icon: ImageIcon },
            { value: "ask", label: "Ask documents", icon: Search },
          ]}
        />

        {tab === "pdf" && (
          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-5">
            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle>PDF analysis</CardTitle>
                <CardDescription>Get a plain-language summary and risk estimate.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <FileDropzone
                  file={pdfFile}
                  onFile={(file) => {
                    setPdfFile(file)
                    fail("pdf", "")
                  }}
                  onReject={() => fail("pdf", "Only PDF files are supported.")}
                  accept="application/pdf"
                  title="Drop your medical PDF here"
                  hint="or click to browse"
                />
                <ErrorAlert message={errors.pdf} onDismiss={() => fail("pdf", "")} />
                <Button onClick={handlePdfUpload} disabled={!pdfFile || busy.pdf} className="w-full">
                  {busy.pdf ? <Loader2 className="animate-spin" /> : <Sparkles />}
                  {busy.pdf ? "Processing..." : "Analyze PDF"}
                </Button>
              </CardContent>
            </Card>

            {resultCard(
              busy.pdf,
              "Analyzing PDF",
              <EmptyState icon={FileText} title="Nothing analyzed yet">
                Choose a PDF and run the analysis to see its summary here.
              </EmptyState>,
              pdfResponse && (
                <>
                  {pdfResponse.risk_score && <RiskSummary risk={pdfResponse.risk_score} />}
                  <ResultSection title="AI summary">
                    <Markdown>{pdfResponse.summary}</Markdown>
                  </ResultSection>
                </>
              ),
            )}
          </div>
        )}

        {tab === "image" && (
          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-5">
            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle>Lab report image</CardTitle>
                <CardDescription>Extract the text from a photo or scan and explain it.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <FileDropzone
                  file={reportImage}
                  onFile={(file) => {
                    setReportImage(file)
                    fail("image", "")
                  }}
                  onReject={() => fail("image", "Only image files are supported.")}
                  accept="image/*"
                  title="Drop your lab report image here"
                  hint="or click to browse"
                />
                <ErrorAlert message={errors.image} onDismiss={() => fail("image", "")} />
                <Button onClick={handleImageUpload} disabled={!reportImage || busy.image} className="w-full">
                  {busy.image ? <Loader2 className="animate-spin" /> : <Sparkles />}
                  {busy.image ? "Processing..." : "Analyze image"}
                </Button>
              </CardContent>
            </Card>

            {resultCard(
              busy.image,
              "Reading image",
              <EmptyState icon={ImageIcon} title="Nothing analyzed yet">
                Choose an image and run the analysis to see the extracted text here.
              </EmptyState>,
              imageResult && (
                <>
                  {imageResult.risk_score && <RiskSummary risk={imageResult.risk_score} />}
                  <ResultSection title="AI explanation">
                    <Markdown>{imageResult.ai_explanation}</Markdown>
                  </ResultSection>
                  <ResultSection title="Extracted text">
                    <pre className={preClass}>{imageResult.raw_text}</pre>
                  </ResultSection>
                </>
              ),
            )}
          </div>
        )}

        {tab === "ask" && (
          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-5">
            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle>Document Q&amp;A</CardTitle>
                <CardDescription>Ask questions based on your uploaded medical documents.</CardDescription>
              </CardHeader>
              <CardContent>
                <form
                  className="space-y-4"
                  onSubmit={(e) => {
                    e.preventDefault()
                    handleRagQuery()
                  }}
                >
                  <Textarea
                    value={ragPrompt}
                    onChange={(e) => setRagPrompt(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && !busy.ask) {
                        e.preventDefault()
                        handleRagQuery()
                      }
                    }}
                    placeholder="Ask a health question based on uploaded records..."
                    aria-label="Question about your documents"
                    className="min-h-[8rem]"
                  />
                  <ErrorAlert message={errors.ask} onDismiss={() => fail("ask", "")} />
                  <Button type="submit" disabled={!ragPrompt.trim() || busy.ask} className="w-full">
                    {busy.ask ? <Loader2 className="animate-spin" /> : <Search />}
                    {busy.ask ? "Searching..." : "Ask AI"}
                  </Button>
                </form>
              </CardContent>
            </Card>

            {resultCard(
              busy.ask,
              "Searching your documents",
              <EmptyState icon={Search} title="No answer yet">
                Upload a PDF first, then ask a question about it.
              </EmptyState>,
              ragAnswer && (
                <>
                  <section>
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold">Answer</h3>
                      {ragConfidence !== null && <Badge>Confidence: {ragConfidence.toFixed(2)}</Badge>}
                    </div>
                    <Markdown>{ragAnswer}</Markdown>
                  </section>
                  {ragContext && (
                    <details className="rounded-xl border p-3">
                      <summary className="cursor-pointer text-sm font-semibold">Context used</summary>
                      <pre className={`${preClass} mt-3`}>{ragContext}</pre>
                    </details>
                  )}
                </>
              ),
            )}
          </div>
        )}
      </div>
    </PageWrapper>
  )
}
