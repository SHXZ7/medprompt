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
        "mx-auto w-full max-w-7xl px-4 py-7 sm:px-6 sm:py-8 lg:px-8 lg:py-10",
        fill && "flex h-[calc(100dvh-4rem)] min-h-[34rem] flex-col",
      )}
    >
      <header className="mb-8 flex flex-wrap items-end justify-between gap-5">
        <div className="min-w-0">
          <h1 className="text-[1.75rem] font-bold tracking-[-0.045em] sm:text-4xl lg:text-[2.5rem]">{title}</h1>
          {description && <p className="mt-2 max-w-2xl text-sm leading-7 text-muted-foreground sm:text-base">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </header>
      <div className={cn("animate-fade-up", fill && "flex min-h-0 flex-1 flex-col")}>{children}</div>
    </div>
  )
}
