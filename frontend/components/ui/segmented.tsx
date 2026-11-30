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
}

export function Segmented<T extends string>({ options, value, onChange, label, className }: SegmentedProps<T>) {
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return
    e.preventDefault()
    const step = e.key === "ArrowRight" ? 1 : -1
    const index = options.findIndex((o) => o.value === value)
    const next = (index + step + options.length) % options.length
    onChange(options[next].value)
    e.currentTarget.querySelectorAll<HTMLButtonElement>("[role=tab]")[next]?.focus()
  }

  return (
    <div
      role="tablist"
      aria-label={label}
      onKeyDown={onKeyDown}
      className={cn("inline-flex max-w-full gap-1 self-start overflow-x-auto rounded-xl bg-muted p-1", className)}
    >
      {options.map(({ value: v, label: text, icon: Icon }) => {
        const selected = v === value
        return (
          <button
            key={v}
            type="button"
            role="tab"
            aria-selected={selected}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(v)}
            className={cn(
              "flex items-center gap-2 whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
              selected ? "bg-card text-foreground shadow-soft" : "text-muted-foreground hover:text-foreground",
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
