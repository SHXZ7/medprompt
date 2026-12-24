import type { ReactNode } from "react"
import { Info } from "lucide-react"
import { cn } from "@/lib/utils"

export function ToolNote({ title, children, className }: { title: string; children: ReactNode; className?: string }) {
  return <aside aria-label={title} className={cn("flex items-start gap-3 rounded-2xl border bg-card p-4 text-sm leading-6 shadow-soft sm:px-5", className)}><span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-primary/10"><Info className="h-4 w-4 text-primary" aria-hidden="true" /></span><div><p className="font-semibold">{title}</p><div className="mt-1 text-muted-foreground">{children}</div></div></aside>
}
