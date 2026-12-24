"use client"

import { useRef, useState, type KeyboardEvent } from "react"
import Link from "next/link"
import {
  Activity,
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  Check,
  CheckCircle2,
  ChevronDown,
  FileText,
  Heart,
  HeartPulse,
  LayoutDashboard,
  LineChart,
  Lock,
  MessagesSquare,
  Plus,
  Minus,
  ShieldCheck,
  Sparkles,
  Stethoscope,
} from "lucide-react"
import { Brand } from "@/components/brand"
import { SiteHeader } from "@/components/site-header"
import { useAuth } from "@/components/auth-provider"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

const previewTabs = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "documents", label: "Documents", icon: FileText },
  { id: "assistant", label: "Assistant", icon: MessagesSquare },
] as const
type PreviewTab = (typeof previewTabs)[number]["id"]

const questions = [
  {
    question: "What does BMI mean?",
    answer:
      "BMI compares weight with height. It’s a screening measure, not a diagnosis, and doesn’t describe your whole health. A clinician can help interpret it alongside your other measurements.",
  },
  {
    question: "How do I track my glucose?",
    answer:
      "Record the reading, date, time, and whether you were fasting or had eaten. Follow your care team’s testing schedule and discuss unexpected readings with them.",
  },
  {
    question: "Can you explain a lab report?",
    answer:
      "Yes—inside your workspace, upload a report for a plain-language summary. AI can miss details, so confirm important findings and next steps with a qualified clinician.",
  },
]

const features = [
  {
    icon: Activity,
    number: "01",
    name: "Understand your numbers.",
    description:
      "Bring your health metrics together for a diabetes risk estimate and personalized lifestyle suggestions.",
    label: "Explore assessments",
    path: "/assessment",
    color: "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300",
  },
  {
    icon: FileText,
    number: "02",
    name: "Make sense of reports.",
    description:
      "Turn dense PDFs and lab report images into readable summaries. Ask follow-up questions about your PDFs.",
    label: "Explore documents",
    path: "/documents",
    color: "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300",
  },
  {
    icon: MessagesSquare,
    number: "03",
    name: "Ask. Learn. Follow up.",
    description:
      "Explore health topics with an AI assistant that follows the conversation. Type your question or use your voice.",
    label: "Meet your AI assistant",
    path: "/ai-chat",
    color: "bg-violet-100 text-violet-800 dark:bg-violet-900/30 dark:text-violet-300",
  },
  {
    icon: LineChart,
    number: "04",
    name: "See the bigger picture.",
    description:
      "Plot glucose, weight, BMI and blood pressure readings, explore changes over time, and take clearer questions to your next appointment.",
    label: "Explore visualizations",
    path: "/visualization",
    color: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300",
  },
]

const faqs = [
  {
    question: "Is MedPrompt+ a replacement for my doctor?",
    answer:
      "No. MedPrompt+ is an educational health assistant, not a medical professional or diagnostic service. AI summaries and risk estimates can be incorrect. Discuss medical decisions with a qualified clinician. If you think you’re experiencing an emergency, contact your local emergency service.",
  },
  {
    question: "What can I do after creating an account?",
    answer:
      "You can use the health assessment, ask the AI assistant questions, analyze PDF and image reports, and track glucose, weight, BMI and blood pressure. The dashboard overview uses example values.",
  },
  {
    question: "Where is my account stored?",
    answer:
      "Accounts and password handling are managed by Supabase Auth. Your browser session uses HttpOnly cookies, so session tokens aren’t exposed to page JavaScript. This prototype has not been certified for handling sensitive health information; use sample or de-identified reports.",
  },
  {
    question: "Will my documents be available after a restart?",
    answer:
      "Your account persists between restarts. Document search indexes are separate for each account but currently stay in backend memory, so you’ll need to upload PDFs again after the backend restarts. Charts and chat conversations are not saved when you leave their pages.",
  },
  {
    question: "Does the AI work offline?",
    answer:
      "No. Chat, summaries, and recommendations need an internet connection and a configured Groq API key on the backend. Relevant questions and report text are sent to that provider. Local risk estimates and chart generation do not use the external AI API.",
  },
]

function HealthPreview() {
  const [tab, setTab] = useState<PreviewTab>("overview")
  const [glucose, setGlucose] = useState(98)
  const [question, setQuestion] = useState(0)
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([])

  const changeTab = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let next = index
    if (event.key === "ArrowRight") next = (index + 1) % previewTabs.length
    else if (event.key === "ArrowLeft") next = (index + previewTabs.length - 1) % previewTabs.length
    else if (event.key === "Home") next = 0
    else if (event.key === "End") next = previewTabs.length - 1
    else return
    event.preventDefault()
    setTab(previewTabs[next].id)
    tabRefs.current[next]?.focus()
  }

  return (
    <div className="relative mx-auto w-full max-w-5xl rounded-[2rem] border bg-muted/70 p-1.5 shadow-[0_24px_70px_-25px_hsl(var(--foreground)/0.2)] sm:p-2">
      <div className="overflow-hidden rounded-[1.6rem] border bg-card">
      <div className="flex min-h-12 items-center justify-between gap-3 border-b bg-muted/35 px-4 sm:px-5">
        <div aria-hidden="true" className="browser-dots"><span className="bg-red-400" /><span className="bg-amber-400" /><span className="bg-emerald-400" /></div>
        <span className="inline-flex items-center gap-2 text-xs text-muted-foreground"><Lock className="h-3 w-3" aria-hidden="true" />MedPrompt+ workspace</span>
        <span className="grid h-7 w-7 place-items-center rounded-full bg-primary text-primary-foreground" aria-hidden="true"><HeartPulse className="h-4 w-4" /></span>
      </div>
      <div className="grid md:grid-cols-[200px_minmax(0,1fr)] lg:grid-cols-[220px_minmax(0,1fr)]">
      <aside aria-label="Preview shortcuts" className="hidden flex-col border-r bg-muted/40 p-4 md:flex">
        <div className="mb-8 flex items-center gap-2 px-2 pt-2"><span className="grid h-8 w-8 place-items-center rounded-xl bg-foreground text-background"><HeartPulse className="h-4 w-4" aria-hidden="true" /></span><div><p className="text-sm font-semibold">Your workspace</p><p className="text-xs text-muted-foreground">A clearer perspective</p></div></div>
        <p className="mb-3 px-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">The toolkit</p>
        <div className="space-y-1">{features.map(({icon: Icon,name,path})=><Link key={path} href={path} className="flex min-h-11 items-center gap-2.5 rounded-xl px-3 text-xs font-medium text-muted-foreground transition-colors hover:bg-card hover:text-foreground"><Icon className="h-4 w-4 text-primary" aria-hidden="true" />{name.replace(/\.$/, "")}</Link>)}</div>
        <div className="mt-auto rounded-2xl border bg-card p-4"><p className="text-xs font-semibold">A little progress, daily.</p><div className="mt-4 flex h-12 items-end gap-1.5" aria-hidden="true">{[40,60,48,80,65,92,78].map((height,index)=><span key={index} className="flex-1 rounded-sm bg-primary/80" style={{height:`${height}%`}} />)}</div><p className="mt-3 text-[11px] text-muted-foreground">Illustrative activity</p></div>
      </aside>
      <div className="min-w-0">
        <div className="flex items-center justify-between border-b px-5 py-4">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-primary" />
            <span className="text-sm font-semibold">Your health, at a glance</span>
          </div>
          <span className="rounded-full bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary">
            Interactive demo
          </span>
        </div>
        <div
          role="tablist"
          aria-label="Interactive workspace preview"
          className="mx-4 mt-4 flex gap-1 rounded-full border bg-muted/60 p-1.5 sm:mx-6"
        >
          {previewTabs.map(({ id, label, icon: Icon }, index) => (
            <button
              key={id}
              id={`preview-tab-${id}`}
              ref={(element) => {
                tabRefs.current[index] = element
              }}
              role="tab"
              aria-selected={tab === id}
              aria-controls={tab === id ? `preview-panel-${id}` : undefined}
              tabIndex={tab === id ? 0 : -1}
              onKeyDown={(event) => changeTab(event, index)}
              onClick={() => setTab(id)}
              className={cn(
                "flex min-h-11 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-full px-2 py-2 text-xs font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:text-sm",
                tab === id ? "bg-foreground text-background shadow-soft" : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Icon className="hidden h-4 w-4 shrink-0 min-[420px]:block" aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>
        <div
          key={tab}
          id={`preview-panel-${tab}`}
          role="tabpanel"
          tabIndex={0}
          aria-labelledby={`preview-tab-${tab}`}
          className="min-h-[365px] animate-fade-in p-5 focus-visible:outline-offset-[-4px] sm:p-6"
        >
          {tab === "overview" && (
            <>
              <div className="mb-5 flex items-center justify-between">
                <div>
                  <p className="text-xs text-muted-foreground">A little check-in</p>
                  <h2 className="mt-1 text-lg font-bold">Hello, healthier habits.</h2>
                </div>
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300">
                  <HeartPulse className="h-5 w-5" />
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-primary/10 bg-primary/[0.04] p-4">
                  <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Activity className="h-3.5 w-3.5" />
                    Glucose
                  </p>
                  <p className="mt-2 text-3xl font-bold tracking-tight">
                    {glucose}
                    <span className="ml-1 text-xs font-normal text-muted-foreground">mg/dL</span>
                  </p>
                </div>
                <div className="rounded-xl border p-4">
                  <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Heart className="h-3.5 w-3.5" />
                    BMI
                  </p>
                  <p className="mt-2 text-3xl font-bold tracking-tight">
                    24.2<span className="ml-1 text-xs font-normal text-muted-foreground">kg/m²</span>
                  </p>
                </div>
              </div>
              <div className="mt-4 rounded-xl border px-4 pb-3 pt-4">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold">A week in perspective</p>
                  <span className="text-xs text-muted-foreground">Sample</span>
                </div>
                <svg
                  viewBox="0 0 400 105"
                  className="mt-2 h-[90px] w-full overflow-visible text-primary"
                  role="img"
                  aria-label={`Illustrative glucose chart. Latest sample reading ${glucose} milligrams per deciliter.`}
                >
                  <defs>
                    <linearGradient id="preview-fill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="currentColor" stopOpacity="0.18" />
                      <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
                    </linearGradient>
                  </defs>
                  {[25, 60, 95].map((y) => (
                    <line
                      key={y}
                      x1="0"
                      x2="400"
                      y1={y}
                      y2={y}
                      stroke="currentColor"
                      className="text-border"
                      strokeDasharray="4 5"
                    />
                  ))}
                  <path
                    d={`M 0 63 C 25 63 32 35 65 38 S 105 86 135 73 S 180 28 205 40 S 252 78 275 66 S 320 37 340 47 S 375 ${105 - (glucose - 60) * 0.65} 400 ${105 - (glucose - 60) * 0.65} L 400 105 L 0 105 Z`}
                    fill="url(#preview-fill)"
                  />
                  <path
                    d={`M 0 63 C 25 63 32 35 65 38 S 105 86 135 73 S 180 28 205 40 S 252 78 275 66 S 320 37 340 47 S 375 ${105 - (glucose - 60) * 0.65} 400 ${105 - (glucose - 60) * 0.65}`}
                    fill="none"
                    stroke="currentColor"
                    className="text-primary"
                    strokeWidth="3"
                    strokeLinecap="round"
                  />
                  <circle
                    cx="400"
                    cy={105 - (glucose - 60) * 0.65}
                    r="4"
                    fill="currentColor"
                    className="text-primary"
                    stroke="white"
                    strokeWidth="2"
                  />
                </svg>
                <div className="mt-1 flex justify-between text-xs text-muted-foreground">
                  {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => (
                    <span key={day}>{day}</span>
                  ))}
                </div>
              </div>
              <label
                htmlFor="sample-glucose"
                className="mt-5 flex flex-wrap items-center justify-between gap-2 text-sm font-medium"
              >
                <span>Try a sample reading</span>
                <span className="text-xs font-normal text-muted-foreground">70–180 mg/dL</span>
              </label>
              <div className="mt-1 flex items-center gap-3">
              <Button variant="outline" size="icon" className="shrink-0 rounded-full" aria-label="Decrease sample glucose" disabled={glucose <= 70} onClick={() => setGlucose(value => Math.max(70, value - 1))}><Minus aria-hidden="true" /></Button>
              <input
                id="sample-glucose"
                type="range"
                min="70"
                max="180"
                value={glucose}
                onChange={(event) => setGlucose(Number(event.target.value))}
                className="h-11 min-w-0 flex-1 cursor-pointer accent-[hsl(var(--primary))]"
                aria-valuetext={`${glucose} milligrams per deciliter`}
              />
              <Button variant="outline" size="icon" className="shrink-0 rounded-full" aria-label="Increase sample glucose" disabled={glucose >= 180} onClick={() => setGlucose(value => Math.min(180, value + 1))}><Plus aria-hidden="true" /></Button>
              </div>
            </>
          )}
          {tab === "documents" && (
            <>
              <div className="mb-4 flex items-center gap-3">
                <span className="rounded-xl bg-orange-100 p-3 text-orange-800 dark:bg-orange-900/30 dark:text-orange-300">
                  <FileText className="h-5 w-5" />
                </span>
                <div>
                  <h2 className="text-base font-bold">Less jargon. More understanding.</h2>
                  <p className="mt-1 text-xs text-muted-foreground">An example of a report summary</p>
                </div>
              </div>
              <div className="rounded-xl border border-dashed bg-muted/40 p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold">sample-lab-report.pdf</span>
                  <CheckCircle2 className="h-4 w-4 text-primary" />
                </div>
                <div className="mt-4 space-y-2">
                  {["w-full", "w-4/5", "w-3/5"].map((width) => (
                    <div key={width} className={cn("h-2 rounded-full bg-foreground/10", width)} />
                  ))}
                </div>
              </div>
              <div className="mt-4 rounded-xl bg-primary/[0.06] p-4">
                <p className="flex items-center gap-2 text-xs font-semibold text-primary">
                  <Sparkles className="h-4 w-4" />
                  The plain-language version
                </p>
                <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                  This sample report includes glucose and body measurements. Your clinician can interpret the results
                  using your medical history, test conditions, and the lab’s reference ranges.
                </p>
              </div>
              <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
                Illustrative preview only. Create an account to analyze a de-identified report.
              </p>
            </>
          )}
          {tab === "assistant" && (
            <>
              <div className="mb-5 flex items-center gap-3">
                <span className="rounded-xl bg-primary/10 p-2.5 text-primary">
                  <Sparkles className="h-5 w-5" />
                </span>
                <div>
                  <h2 className="text-base font-bold">Good questions welcome.</h2>
                  <p className="mt-1 text-xs text-muted-foreground">Try a question below · scripted preview</p>
                </div>
              </div>
              <div className="mb-4 flex justify-end">
                <p className="rounded-2xl rounded-br-md bg-primary px-4 py-3 text-xs text-primary-foreground">
                  {questions[question].question}
                </p>
              </div>
              <div className="rounded-2xl rounded-tl-md bg-muted px-4 py-3 text-sm leading-relaxed" aria-live="polite">
                {questions[question].answer}
              </div>
              <div className="mt-5 flex flex-wrap gap-2">
                {questions.map((item, index) => (
                  <button
                    key={item.question}
                    onClick={() => setQuestion(index)}
                    aria-pressed={question === index}
                    className={cn(
                      "min-h-11 rounded-xl border px-3 py-2 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      question === index ? "border-primary/40 bg-primary/5 text-primary" : "hover:border-primary/40",
                    )}
                  >
                    {item.question}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
        <div className="flex items-center gap-2 border-t bg-muted/30 px-5 py-3 text-xs leading-5 text-muted-foreground">
          <span className="h-1.5 w-1.5 rounded-full bg-primary" />
          Interactive preview. Not a health assessment.
        </div>
      </div>
      </div>
      </div>
    </div>
  )
}

function FeatureArtwork({ index }: { index: number }) {
  return (
    <div aria-hidden="true" className="mt-6 min-h-40 rounded-2xl border bg-muted/60 p-4 sm:p-5">
      {index === 0 && <><div className="flex items-center justify-between text-xs"><span className="font-medium text-muted-foreground">Your check-in</span><span className="rounded-full bg-primary/10 px-2 py-1 text-primary">3 of 3 entered</span></div><div className="mt-5 grid grid-cols-3 gap-2">{[{label:"Glucose",value:"98",unit:"mg/dL"},{label:"BMI",value:"24.2",unit:"kg/m²"},{label:"Age",value:"35",unit:"years"}].map(item=><div key={item.label} className="rounded-xl border bg-card px-2 py-3 sm:px-3"><p className="text-[11px] text-muted-foreground">{item.label}</p><p className="mt-2 text-xl font-semibold sm:text-2xl">{item.value}</p><p className="mt-1 text-[10px] text-muted-foreground">{item.unit}</p></div>)}</div></>}
      {index === 1 && <div className="flex items-center gap-4"><div className="flex h-32 w-24 shrink-0 -rotate-3 flex-col rounded-xl border bg-card p-3 shadow-soft"><FileText className="h-6 w-6 text-primary" /><div className="mt-4 space-y-2">{["w-full","w-4/5","w-full","w-3/5"].map((width,i)=><div key={i} className={cn("h-1 rounded-full bg-border",width)} />)}</div></div><div><span className="inline-flex items-center gap-1.5 rounded-full border bg-card px-2 py-1 text-[11px] text-primary"><Sparkles className="h-3 w-3" />Plain-language summary</span><p className="mt-3 text-sm font-medium">Less jargon.<br />More understanding.</p><p className="mt-2 text-xs text-muted-foreground">Sample report preview</p></div></div>}
      {index === 2 && <div className="space-y-3"><p className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-sm bg-foreground px-4 py-2.5 text-xs text-background">What does BMI tell me?</p><div className="flex items-start gap-2"><span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"><HeartPulse className="h-4 w-4" /></span><p className="rounded-2xl rounded-tl-sm border bg-card px-4 py-3 text-xs leading-6 text-muted-foreground">It’s one screening measure, not the whole picture. Let’s add some context.</p></div></div>}
      {index === 3 && <><div className="flex items-center justify-between text-xs"><span className="font-medium">A week in perspective</span><span className="text-muted-foreground">Sample readings</span></div><svg viewBox="0 0 400 100" className="mt-4 h-24 w-full text-primary"><path d="M0 25H400M0 60H400M0 95H400" stroke="currentColor" className="text-border" strokeDasharray="4 5" /><path d="M0 75C30 75 30 35 65 45S120 85 155 55S215 20 245 40S300 65 330 35S375 25 400 15" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" /></svg></>}
    </div>
  )
}

export default function Home() {
  const { status } = useAuth()
  const signedIn = status === "authenticated"
  const startPath = (path = "/dashboard") => (signedIn ? path : `/signup?next=${encodeURIComponent(path)}`)

  return (
    <div className="min-h-dvh overflow-x-clip bg-background">
      <SiteHeader signedIn={signedIn} />

      <main id="main-content" tabIndex={-1} className="focus:outline-none">
        <section className="dot-grid relative px-5 pb-16 pt-16 sm:px-8 sm:pb-24 sm:pt-20 lg:pt-24">
          <div className="mx-auto max-w-5xl">
            <div className="mx-auto max-w-4xl animate-fade-up text-center">
              <h1 className="hero-headline">Your health.<br /><span className="text-muted-foreground">A clearer perspective.</span></h1>
              <p className="mx-auto mt-6 max-w-xl text-base leading-7 text-muted-foreground sm:text-lg sm:leading-8">Make sense of your numbers, reports, and everyday health questions. One thoughtful workspace. A clearer next step.</p>
              <div className="mt-8 flex flex-col items-stretch justify-center gap-3 min-[420px]:flex-row min-[420px]:items-center">
                <Button asChild size="lg" className="min-h-14 gap-4 pl-7 pr-3 shadow-[0_10px_25px_-9px_hsl(var(--primary)/0.55)]"><Link href={startPath()}>{signedIn ? "Open your workspace" : "Create your workspace"}<span className="arrow-bubble"><ArrowRight aria-hidden="true" /></span></Link></Button>
                <a href="#the-preview" className="group inline-flex min-h-14 items-center justify-center gap-3 rounded-full border bg-card px-7 text-sm font-semibold shadow-soft transition-colors hover:bg-accent">Explore the demo<ArrowDown className="h-4 w-4 transition-transform group-hover:translate-y-1" aria-hidden="true" /></a>
              </div>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs leading-6 text-muted-foreground"><span className="inline-flex items-center gap-1.5"><Check className="h-3.5 w-3.5" aria-hidden="true" />Four connected health tools</span><span>For understanding, not diagnosis</span></div>
              {!signedIn && <p className="mt-1 flex flex-wrap items-center justify-center gap-x-1.5 text-sm text-muted-foreground">Already have an account?<Link href="/signin" className="inline-flex min-h-11 items-center rounded-md px-1 font-semibold text-foreground underline-offset-4 hover:underline">Sign in<ArrowUpRight className="ml-1 h-3.5 w-3.5" aria-hidden="true" /></Link></p>}
            </div>
            <div id="the-preview" className="relative mt-12 scroll-mt-28 sm:mt-16">
              <div aria-hidden="true" className="pointer-events-none absolute -left-12 -top-10 z-10 hidden w-36 -rotate-6 rounded-sm border border-amber-200 bg-amber-100 p-4 text-xs leading-5 text-amber-950 shadow-lift xl:block"><p className="text-[10px] font-semibold uppercase tracking-wider text-amber-800">A note to self</p><p className="mt-2">Good questions.<br />Small steps.<br />A clearer picture.</p><Check className="mt-2 h-4 w-4" /></div>
              <HealthPreview />
            </div>
          </div>
        </section>

        <section aria-label="Our approach" className="border-y bg-card">
          <div className="mx-auto grid max-w-6xl gap-6 px-5 py-8 sm:grid-cols-3 sm:px-8 sm:py-10">
            {[
              {
                icon: Stethoscope,
                title: "Informed, not overwhelmed",
                text: "Health information in everyday language",
              },
              {
                icon: Heart,
                title: "A companion, not a clinician",
                text: "Support for your conversations with your doctor",
              },
              { icon: Lock, title: "A workspace of your own", text: "Account-based access to your tools" },
            ].map(({ icon: Icon, title, text }) => (
              <div key={title} className="flex items-center gap-3 sm:justify-center">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border bg-muted/50"><Icon className="h-5 w-5 text-primary" aria-hidden="true" /></span>
                <div>
                  <p className="text-sm font-semibold">{title}</p>
                  <p className="mt-1 text-xs leading-5 text-muted-foreground">{text}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section id="features" className="mx-auto max-w-6xl scroll-mt-24 px-5 py-20 sm:px-8 lg:py-28">
          <div className="mx-auto max-w-2xl text-center"><p className="section-label">The toolkit</p><h2 className="display-heading mt-5">Big health questions.<br /><span className="text-muted-foreground">A simpler place to start.</span></h2><p className="mt-5 text-base leading-7 text-muted-foreground">Four connected tools. Less scattered information.<br className="hidden sm:block" />More room to understand what matters.</p></div>
          <div className="mt-12 grid gap-7 md:grid-cols-2 lg:gap-8">
            {features.map(({ icon: Icon, number, name, description, label, path, color }, index) => (
              <article
                key={number}
                className="tactile-card group flex min-w-0 flex-col rounded-[1.75rem] p-5 transition-transform duration-300 hover:-translate-y-1 focus-within:outline focus-within:outline-2 focus-within:outline-offset-4 focus-within:outline-ring sm:p-7"
              >
                <div className="flex items-center justify-between">
                  <span className={cn("grid h-11 w-11 place-items-center rounded-xl", color)}>
                    <Icon className="h-5 w-5" />
                  </span>
                  <span className="rounded-md border bg-muted/50 px-2 py-1 text-[10px] font-semibold tracking-wider text-muted-foreground">TOOL / {number}</span>
                </div>
                <h3 className="mt-5 text-xl font-semibold tracking-tight">{name}</h3>
                <p className="mt-2 max-w-md flex-1 text-sm leading-7 text-muted-foreground">{description}</p>
                <FeatureArtwork index={index} />
                <Link
                  href={startPath(path)}
                  className="mt-4 flex min-h-11 w-fit items-center gap-2 rounded-lg text-sm font-semibold text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {label}
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                </Link>
              </article>
            ))}
          </div>
        </section>

        <section
          id="privacy"
          className="mx-auto grid max-w-6xl scroll-mt-24 items-center gap-10 px-5 py-20 sm:px-8 md:grid-cols-2 lg:py-28"
        >
          <div className="dot-grid relative grid min-h-80 place-items-center overflow-hidden rounded-[2rem] border bg-muted/40 p-8">
            <div aria-hidden="true" className="absolute h-64 w-64 rounded-full border border-dashed" />
            <div className="tactile-card relative w-full max-w-xs -rotate-3 rounded-3xl p-6"><span className="grid h-12 w-12 place-items-center rounded-2xl bg-foreground text-background"><ShieldCheck className="h-6 w-6" aria-hidden="true" /></span><p className="mt-5 text-xl font-semibold tracking-tight">Your care team<br />comes first.</p><p className="mt-3 text-sm leading-6 text-muted-foreground">Technology to help you learn.<br />Human judgment, always.</p><div className="mt-5 flex items-center gap-2 border-t pt-4 text-xs text-muted-foreground"><Lock className="h-3.5 w-3.5 text-primary" aria-hidden="true" />Account-based access</div></div>
          </div>
          <div>
            <p className="section-label">
              A clear-eyed approach
            </p>
            <h2 className="display-heading mt-5">
              Helpful technology.
              <br />
              <span className="text-muted-foreground">Human judgment, always.</span>
            </h2>
            <p className="mt-5 max-w-xl text-sm leading-7 text-muted-foreground">
              Your health deserves honesty. This is a local prototype—not a diagnostic tool or certified medical record
              system. Use sample or de-identified data, review AI outputs carefully, and keep your care team in the
              loop.
            </p>
            <p className="mt-4 max-w-xl text-xs leading-6 text-muted-foreground">
              AI features send relevant text to Groq for processing. Accounts use Supabase Auth; document searches are
              separated by account. Learn more in the FAQs below.
            </p>
          </div>
        </section>

        <section id="faq" className="mx-auto max-w-3xl scroll-mt-24 px-5 pb-20 sm:px-8 lg:pb-24">
          <div className="mb-9 text-center">
            <p className="section-label">A few things worth knowing</p>
            <h2 className="display-heading mt-5">
              Good questions.<br /><span className="text-muted-foreground">Honest answers.</span>
            </h2>
          </div>
          <div className="space-y-3">
            {faqs.map(({ question, answer }) => (
              <details key={question} className="group rounded-2xl border bg-card px-5 py-3 shadow-soft transition-colors open:border-primary/40 sm:px-6">
                <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-5 rounded-md text-base font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
                  {question}
                  <ChevronDown className="h-4 w-4 shrink-0 text-primary transition-transform group-open:rotate-180" />
                </summary>
                <p className="mb-3 mt-3 max-w-prose pr-4 text-sm leading-7 text-muted-foreground">{answer}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="px-5 pb-16 sm:px-8 lg:px-12">
          <div className="dot-grid relative mx-auto max-w-6xl overflow-hidden rounded-[2rem] border bg-card px-6 py-16 text-center shadow-tactile sm:py-20">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -left-20 -top-28 h-72 w-72 rounded-full border border-primary/10"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-36 -right-20 h-96 w-96 rounded-full border border-primary/10"
            />
            <span className="relative mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-primary text-primary-foreground shadow-lift"><HeartPulse className="h-6 w-6" aria-hidden="true" /></span>
            <h2 className="display-heading relative mt-6">
              Less uncertainty.<br /><span className="text-muted-foreground">More you.</span>
            </h2>
            <p className="relative mx-auto mt-5 max-w-md text-base leading-7 text-muted-foreground">
              You don’t need to know all the answers.
              <br />
              Just bring your first question.
            </p>
            <Button
              asChild
              size="lg"
              className="relative mt-7 min-h-14 gap-4 pl-7 pr-3"
            >
              <Link href={startPath()}>
                {signedIn ? "Open your workspace" : "Create your account"}
                <span className="arrow-bubble"><ArrowRight aria-hidden="true" /></span>
              </Link>
            </Button>
          </div>
        </section>
      </main>

      <footer className="border-t bg-card">
        <div className="mx-auto flex max-w-7xl flex-col gap-6 px-5 py-8 sm:px-8 lg:px-12">
          <div className="flex flex-wrap items-center justify-between gap-5">
            <Brand />
            <nav aria-label="Footer" className="flex flex-wrap gap-x-6 text-sm text-muted-foreground [&_a]:inline-flex [&_a]:min-h-11 [&_a]:items-center [&_a]:rounded-md">
              <a href="#features" className="hover:text-primary">
                Features
              </a>
              <a href="#privacy" className="hover:text-primary">
                Privacy & care
              </a>
              <a href="#faq" className="hover:text-primary">
                FAQs
              </a>
              <Link href={signedIn ? "/dashboard" : "/signin"} className="hover:text-primary">
                {signedIn ? "Dashboard" : "Sign in"}
              </Link>
            </nav>
          </div>
          <div className="flex flex-col justify-between gap-3 border-t pt-5 text-xs leading-6 text-muted-foreground sm:flex-row">
            <p>© {new Date().getFullYear()} MedPrompt+. Made for a little more clarity.</p>
            <p>For information only. Not a substitute for professional medical advice.</p>
          </div>
        </div>
      </footer>
    </div>
  )
}
