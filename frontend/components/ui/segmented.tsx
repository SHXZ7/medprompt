"use client"

import type { ComponentType, KeyboardEvent } from "react"
import { cn } from "@/lib/utils"

interface Option<T extends string> {
  value: T
  label: string
  icon?: ComponentType<{ className?: string }>
}

interface SegmentedProps<T extends string> {
  options: Option<T>[]
  value: T
  onChange: (value: T) => void
  label: string
  className?: string
  id: string
}

export function Segmented<T extends string>({ options, value, onChange, label, className, id }: SegmentedProps<T>) {
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return
    e.preventDefault()
    const step = e.key === "ArrowRight" ? 1 : -1
    const index = options.findIndex((o) => o.value === value)
    const next = e.key === "Home" ? 0 : e.key === "End" ? options.length - 1 : (index + step + options.length) % options.length
    onChange(options[next].value)
    e.currentTarget.querySelectorAll<HTMLButtonElement>("[role=tab]")[next]?.focus()
  }

  return (
    <div
      role="tablist"
      aria-label={label}
      onKeyDown={onKeyDown}
      className={cn("inline-flex max-w-full gap-1 self-start overflow-x-auto rounded-full border bg-muted/80 p-1.5 shadow-inner", className)}
    >
      {options.map(({ value: v, label: text, icon: Icon }) => {
        const selected = v === value
        return (
          <button
            key={v}
            type="button"
            role="tab"
            id={`${id}-tab-${v}`}
            aria-controls={selected ? `${id}-panel` : undefined}
            aria-selected={selected}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(v)}
            className={cn(
              "flex min-h-11 items-center gap-2 whitespace-nowrap rounded-full px-3 py-2 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:px-4",
              selected ? "bg-foreground text-background shadow-soft" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {Icon && <Icon className="hidden h-4 w-4 sm:block" />}
            {text}
          </button>
        )
      })}
    </div>
  )
}
