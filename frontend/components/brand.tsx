import Link from "next/link"
import type { MouseEventHandler } from "react"
import { HeartPulse } from "lucide-react"
import { cn } from "@/lib/utils"

export function Brand({ href = "/", className, onClick }: { href?: string; className?: string; onClick?: MouseEventHandler<HTMLAnchorElement> }) {
  return (
    <Link
      href={href}
      aria-label="MedPrompt home"
      onClick={onClick}
      className={cn(
        "inline-flex shrink-0 items-center gap-2.5 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        className,
      )}
    >
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-[0_4px_10px_-4px_hsl(var(--primary)/0.5)]">
        <HeartPulse className="h-5 w-5" aria-hidden="true" />
      </span>
      <span className="text-xl font-semibold tracking-[-0.04em]">
        MedPrompt<span className="text-primary">+</span>
      </span>
    </Link>
  )
}
