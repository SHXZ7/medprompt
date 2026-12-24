import { AlertCircle, X } from "lucide-react"
import { cn } from "@/lib/utils"

export function ErrorAlert({
  message,
  onDismiss,
  className,
}: {
  message: string
  onDismiss?: () => void
  className?: string
}) {
  if (!message) return null

  return (
    <div
      role="alert"
      className={cn(
        "flex animate-fade-up items-start gap-2.5 rounded-xl border border-destructive/30 bg-destructive/10 px-3.5 py-3 text-sm text-destructive",
        className,
      )}
    >
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
      <p className="flex-1">{message}</p>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss error"
          className="-my-2 -mr-1 grid h-11 w-11 shrink-0 place-items-center rounded-lg hover:bg-destructive/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-destructive"
        >
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  )
}
