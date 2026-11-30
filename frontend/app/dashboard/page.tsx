import Link from "next/link"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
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
} from "lucide-react"
import { PageWrapper } from "@/components/page-wrapper"
import DailyHealthTipCard from "@/components/DailyHealthTipCard"

// Placeholder figures: there is no stored health history behind these yet.
const quickStats = [
  { title: "Health score", value: "85", unit: "/100", note: "+5%", good: true, icon: Heart },
  { title: "Risk level", value: "Low", unit: "risk", note: "Stable", good: false, icon: ShieldCheck },
  { title: "BMI", value: "24.2", unit: "kg/m²", note: "Normal", good: true, icon: Scale },
  { title: "Next check", value: "5", unit: "days", note: "Scheduled", good: false, icon: CalendarDays },
]

const tools = [
  {
    title: "Health assessment",
    description: "Estimate your risk from key health metrics, then get tips and a 7-day plan.",
    icon: Activity,
    href: "/assessment",
    features: ["Risk prediction", "Health tips", "7-day plan"],
  },
  {
    title: "AI chat assistant",
    description: "Ask health questions, either one at a time or as a running conversation.",
    icon: MessagesSquare,
    href: "/ai-chat",
    features: ["Voice input", "Conversation memory"],
  },
  {
    title: "Document parser",
    description: "Upload lab reports as PDFs or images and ask questions about them.",
    icon: FileText,
    href: "/documents",
    features: ["PDF analysis", "OCR", "Document Q&A"],
  },
  {
    title: "Health visualizations",
    description: "Chart your glucose and BMI readings to see how they change over time.",
    icon: LineChart,
    href: "/visualization",
    features: ["Interactive charts", "Trends", "Image export"],
  },
]

const recentActivities = [
  { action: "Health assessment completed", time: "2 hours ago", icon: Activity },
  { action: "AI chat session", time: "1 day ago", icon: MessagesSquare },
  { action: "Document uploaded", time: "3 days ago", icon: FileText },
  { action: "BMI chart generated", time: "1 week ago", icon: LineChart },
]

export default function Dashboard() {
  return (
    <PageWrapper
      title="Welcome back"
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
      <section aria-labelledby="overview-heading">
        <div className="mb-3 flex items-center gap-2">
          <h2 id="overview-heading" className="text-sm font-semibold text-muted-foreground">
            Overview
          </h2>
          <Badge variant="outline">Sample data</Badge>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          {quickStats.map((stat) => (
            <Card key={stat.title} className="p-4 sm:p-5">
              <div className="flex items-center justify-between gap-2 text-muted-foreground">
                <p className="text-sm font-medium">{stat.title}</p>
                <stat.icon className="h-4 w-4 shrink-0" />
              </div>
              <p className="mt-3 flex items-baseline gap-1">
                <span className="text-3xl font-bold tracking-tight">{stat.value}</span>
                <span className="text-sm text-muted-foreground">{stat.unit}</span>
              </p>
              <Badge variant={stat.good ? "success" : "secondary"} className="mt-2">
                {stat.note}
              </Badge>
            </Card>
          ))}
        </div>
      </section>

      <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-3">
        <section aria-label="Tools" className="grid auto-rows-fr grid-cols-1 gap-4 sm:grid-cols-2 xl:col-span-2">
          {tools.map((tool) => (
            <Link
              key={tool.href}
              href={tool.href}
              className="group rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            >
              <Card className="flex h-full flex-col p-5 transition-all duration-200 group-hover:-translate-y-0.5 group-hover:border-primary/40 group-hover:shadow-lift sm:p-6">
                <div className="flex items-start justify-between">
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                    <tool.icon className="h-5 w-5" />
                  </span>
                  <ArrowUpRight className="h-5 w-5 text-muted-foreground transition-colors group-hover:text-primary" />
                </div>
                <h3 className="mt-4 text-base font-semibold">{tool.title}</h3>
                <p className="mt-1.5 flex-1 text-sm leading-relaxed text-muted-foreground">{tool.description}</p>
                <ul className="mt-4 flex flex-wrap gap-1.5">
                  {tool.features.map((feature) => (
                    <li key={feature}>
                      <Badge variant="secondary">{feature}</Badge>
                    </li>
                  ))}
                </ul>
              </Card>
            </Link>
          ))}
        </section>

        <aside className="space-y-6">
          <DailyHealthTipCard />

          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0 pb-3 sm:pb-3">
              <CardTitle>Recent activity</CardTitle>
              <Badge variant="outline">Sample data</Badge>
            </CardHeader>
            <CardContent>
              <ul className="divide-y">
                {recentActivities.map((activity) => (
                  <li key={activity.action} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                      <activity.icon className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{activity.action}</p>
                      <p className="text-xs text-muted-foreground">{activity.time}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </aside>
      </div>
    </PageWrapper>
  )
}
