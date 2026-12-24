"use client"

import Link from "next/link"
import { useAuth } from "@/components/auth-provider"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import WeeklyChecklist from "@/components/weekly-checklist"
import {
  Activity,
  ArrowUpRight,
  CalendarDays,
  FileText,
  Heart,
  LineChart,
  MessagesSquare,
  Scale,
  ShieldCheck,
  ArrowRight,
} from "lucide-react"
import { PageWrapper } from "@/components/page-wrapper"
import DailyHealthTipCard from "@/components/DailyHealthTipCard"
import { DashboardMetricArtwork, DashboardToolArtwork, type DashboardMetric, type DashboardTool } from "@/components/dashboard-artwork"
import { cn } from "@/lib/utils"

const palette = {
  blue: { surface: "border-blue-100 bg-blue-50/70 dark:border-blue-900/50 dark:bg-blue-950/25", ink: "text-blue-800 dark:text-blue-300", icon: "border-blue-100 bg-blue-100/70 text-blue-800 dark:border-blue-900 dark:bg-blue-900/40 dark:text-blue-300" },
  violet: { surface: "border-violet-100 bg-violet-50/70 dark:border-violet-900/50 dark:bg-violet-950/25", ink: "text-violet-800 dark:text-violet-300", icon: "border-violet-100 bg-violet-100/70 text-violet-800 dark:border-violet-900 dark:bg-violet-900/40 dark:text-violet-300" },
  mint: { surface: "border-emerald-100 bg-emerald-50/70 dark:border-emerald-900/50 dark:bg-emerald-950/25", ink: "text-emerald-800 dark:text-emerald-300", icon: "border-emerald-100 bg-emerald-100/70 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-900/40 dark:text-emerald-300" },
  amber: { surface: "border-amber-100 bg-amber-50/80 dark:border-amber-900/50 dark:bg-amber-950/25", ink: "text-amber-800 dark:text-amber-300", icon: "border-amber-100 bg-amber-100/70 text-amber-800 dark:border-amber-900 dark:bg-amber-900/40 dark:text-amber-300" },
}

// Placeholder figures: there is no stored health history behind these yet.
const quickStats = [
  { title: "Health score", value: "85", unit: "/100", icon: Heart, tone: "blue", artwork: "score" },
  { title: "Risk level", value: "Low", unit: "risk", icon: ShieldCheck, tone: "violet", artwork: "risk" },
  { title: "BMI", value: "24.2", unit: "kg/m²", icon: Scale, tone: "mint", artwork: "bmi" },
  { title: "Next check", value: "5", unit: "days", icon: CalendarDays, tone: "amber", artwork: "calendar" },
] satisfies { title: string; value: string; unit: string; icon: typeof Heart; tone: keyof typeof palette; artwork: DashboardMetric }[]

const tools = [
  {
    title: "Health assessment",
    description: "Check lab results against their printed ranges and prepare questions for your next visit.",
    icon: Activity,
    href: "/assessment",
    label: "A moment to check in",
    action: "Start a check-in",
    tone: "blue",
    artwork: "assessment",
  },
  {
    title: "AI chat assistant",
    description: "Big question or small curiosity? Make a little more sense of it, one conversation at a time.",
    icon: MessagesSquare,
    href: "/ai-chat",
    label: "Good questions welcome",
    action: "Start a conversation",
    tone: "violet",
    artwork: "chat",
  },
  {
    title: "Document parser",
    description: "Bring a PDF or image. Explore the medical language and ask questions about your report.",
    icon: FileText,
    href: "/documents",
    label: "Less jargon, more clarity",
    action: "Explore a report",
    tone: "amber",
    artwork: "documents",
  },
  {
    title: "Health visualizations",
    description: "See how your glucose, weight, BMI and blood pressure change over time.",
    icon: LineChart,
    href: "/visualization",
    label: "See the bigger picture",
    action: "Chart your readings",
    tone: "mint",
    artwork: "trends",
  },
] satisfies { title: string; description: string; icon: typeof Activity; href: string; label: string; action: string; tone: keyof typeof palette; artwork: DashboardTool }[]

export default function Dashboard() {
  const { user } = useAuth()
  return (
    <PageWrapper
      title={`Welcome back${user ? `, ${user.name.split(" ")[0]}` : ""}`}
      description="Your health overview and shortcuts to every MedPrompt+ tool."
      actions={
        <>
          <Button asChild variant="outline">
            <Link href="/ai-chat">
              <MessagesSquare />
              Ask AI
            </Link>
          </Button>
          <Button asChild>
            <Link href="/assessment">
              <Activity />
              Start assessment
            </Link>
          </Button>
        </>
      }
    >
      <section aria-labelledby="start-heading" className="tactile-card relative mb-9 grid overflow-hidden rounded-[1.75rem] md:grid-cols-[1.3fr_0.7fr]">
        <div className="p-6 sm:p-8"><p className="mb-4 inline-flex items-center gap-2 text-xs font-medium text-muted-foreground"><span className="h-1.5 w-1.5 rounded-full bg-primary" aria-hidden="true" />YOUR SPACE TO UNDERSTAND</p><h2 id="start-heading" className="text-3xl font-bold leading-[1.1] tracking-[-0.045em] sm:text-[2.5rem]">A little curiosity.<br /><span className="text-muted-foreground">A clearer picture.</span></h2><p className="mt-4 max-w-md text-sm leading-7 text-muted-foreground">A number, a report, a question. Start wherever you are—your health tools are all right here.</p><Button asChild className="mt-5 gap-4 pl-5 pr-2"><Link href="/assessment">Start a check-in<span className="arrow-bubble"><ArrowRight aria-hidden="true" /></span></Link></Button></div>
        <div className="dot-grid hidden items-center justify-center border-l bg-muted/50 p-6 md:flex"><div className="w-full max-w-[200px] rotate-3 rounded-2xl border border-amber-200 bg-amber-100 p-5 text-amber-950 shadow-lift"><CalendarDays className="h-5 w-5" aria-hidden="true" /><p className="mt-4 text-xl font-semibold leading-tight tracking-tight">One small step<br />is still progress.</p><p className="mt-3 text-xs leading-6 text-amber-900">Take a moment for yourself today.</p><div className="mt-5 flex gap-1.5" aria-hidden="true">{[1,2,3,4,5,6,7].map(day=><span key={day} className={day<5?"h-2 flex-1 rounded-full bg-amber-800":"h-2 flex-1 rounded-full bg-amber-800/15"} />)}</div></div></div>
      </section>
      <section aria-labelledby="overview-heading" aria-describedby="overview-label">
        <div className="mb-5">
          <div><p id="overview-label" className="mb-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Example health overview</p><h2 id="overview-heading" className="text-2xl font-semibold tracking-[-0.04em]">Your health, at a glance.</h2></div>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          {quickStats.map((stat, index) => (
            <Card key={stat.title} className={cn("relative min-w-0 overflow-hidden rounded-3xl p-4 shadow-soft sm:p-5", palette[stat.tone].surface)}>
              <div className="flex items-center justify-between gap-2">
                <span className={cn("grid h-9 w-9 place-items-center rounded-xl border shadow-soft", palette[stat.tone].icon, index % 2 ? "rotate-6" : "-rotate-6")}><stat.icon className="h-4 w-4" aria-hidden="true" /></span>
                <span className={cn("text-[10px] font-medium tracking-widest opacity-70", palette[stat.tone].ink)} aria-hidden="true">0{index + 1}</span>
              </div>
              <h3 className="mt-3 text-sm font-medium text-muted-foreground">{stat.title}</h3>
              <p className="mt-1 flex flex-wrap items-baseline gap-x-1.5">
                <span className="text-[2rem] font-semibold leading-tight tracking-[-0.05em] sm:text-4xl">{stat.value}</span>
                <span className="text-xs text-muted-foreground">{stat.unit}</span>
              </p>
              <div className={cn("mt-2", palette[stat.tone].ink)}><DashboardMetricArtwork kind={stat.artwork} /></div>
            </Card>
          ))}
        </div>
      </section>

      <div className="mt-9 grid grid-cols-1 gap-8 xl:grid-cols-[minmax(0,1fr)_minmax(270px,0.48fr)]">
        <section aria-labelledby="tools-heading" className="min-w-0">
          <div className="mb-5 flex items-end justify-between gap-3"><div><p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Made for your everyday</p><h2 id="tools-heading" className="text-2xl font-semibold tracking-[-0.04em]">What’s on your mind?</h2></div><span className="mb-1 shrink-0 rounded-lg border bg-card px-2 py-1 text-[10px] font-medium tracking-wider text-muted-foreground">04 TOOLS</span></div>
          <div className="grid auto-rows-fr grid-cols-1 gap-5 sm:grid-cols-2">
          {tools.map((tool, index) => (
            <Link
              key={tool.href}
              href={tool.href}
              aria-labelledby={`tool-${tool.artwork}-heading`}
              className="group min-w-0 rounded-[1.75rem] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4 focus-visible:ring-offset-background"
            >
              <Card className="flex h-full flex-col p-4 transition-[transform,border-color] duration-200 group-hover:-translate-y-1 group-hover:border-primary/30 sm:p-5">
                <div className="flex items-center justify-between gap-3">
                  <span className={cn("grid h-10 w-10 -rotate-6 place-items-center rounded-xl border shadow-soft transition-transform group-hover:rotate-0", palette[tool.tone].icon)}>
                    <tool.icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="text-[10px] font-medium tracking-widest text-muted-foreground" aria-hidden="true">TOOL / 0{index + 1}</span>
                </div>
                <p className={cn("mt-5 text-[11px] font-medium", palette[tool.tone].ink)}>{tool.label}</p>
                <h3 id={`tool-${tool.artwork}-heading`} className="mt-1 text-xl font-semibold tracking-[-0.035em]">{tool.title}</h3>
                <p className="mb-5 mt-2 flex-1 text-sm leading-6 text-muted-foreground">{tool.description}</p>
                <div className={cn("rounded-2xl", palette[tool.tone].surface, palette[tool.tone].ink)}><DashboardToolArtwork kind={tool.artwork} /></div>
                <div className="mt-4 flex min-h-11 items-center justify-between gap-2 border-t pt-3 text-xs font-semibold"><span>{tool.action}</span><span className={cn("grid h-8 w-8 shrink-0 place-items-center rounded-full border transition-transform group-hover:-rotate-12", palette[tool.tone].icon)}><ArrowUpRight className="h-4 w-4" aria-hidden="true" /></span></div>
              </Card>
            </Link>
          ))}
          </div>
        </section>

        <aside aria-label="Daily tip and weekly plan" className="grid min-w-0 content-start gap-7 sm:grid-cols-2 xl:grid-cols-1 xl:pt-1">
          <DailyHealthTipCard />
          {user && <WeeklyChecklist key={user.id} userId={user.id} />}
        </aside>
      </div>
    </PageWrapper>
  )
}
