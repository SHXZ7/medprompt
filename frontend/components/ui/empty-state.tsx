import type { ComponentType, ReactNode } from "react"
import { cn } from "@/lib/utils"

export function EmptyState({
  icon: Icon,
  title,
  children,
  className,
  headingLevel = 3,
}: {
  icon: ComponentType<{ className?: string }>
  title: string
  children?: ReactNode
  className?: string
  headingLevel?: 2 | 3
}) {
  const Heading = headingLevel === 2 ? "h2" : "h3"
  return (
    <div className={cn("flex flex-col items-center justify-center px-6 py-12 text-center", className)}>
      <span className="flex h-16 w-16 -rotate-6 items-center justify-center rounded-[1.3rem] border bg-card text-primary shadow-tactile">
        <Icon className="h-6 w-6 rotate-6" aria-hidden="true" />
      </span>
      <Heading className="mt-5 text-lg font-semibold tracking-tight">{title}</Heading>
      {children && <div className="mt-2 max-w-sm text-sm leading-7 text-muted-foreground">{children}</div>}
    </div>
  )
}
