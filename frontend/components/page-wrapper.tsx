import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

interface PageWrapperProps {
  children: ReactNode
  title: string
  description?: string
  actions?: ReactNode
  /** Fit the page to the viewport height so a child can manage its own scrolling. */
  fill?: boolean
}

export function PageWrapper({ children, title, description, actions, fill }: PageWrapperProps) {
  return (
    <div
      className={cn(
        "mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8",
        fill && "flex h-[calc(100dvh-3.5rem)] min-h-[34rem] flex-col lg:h-dvh",
      )}
    >
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{title}</h1>
          {description && <p className="mt-1.5 max-w-2xl text-sm text-muted-foreground sm:text-base">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </header>
      <div className={cn("animate-fade-up", fill && "flex min-h-0 flex-1 flex-col")}>{children}</div>
    </div>
  )
}
