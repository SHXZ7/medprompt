"use client"

import * as Dropdown from "@radix-ui/react-dropdown-menu"
import { Check, ChevronDown } from "lucide-react"
import { Button } from "@/components/ui/button"
import { models, type Model } from "@/lib/chat"

const choices = {
  groq: { provider: "Groq", name: "GPT-OSS 20B", use: "For everyday health questions" },
  gemini: { provider: "Google", name: "Gemini 3.1 Flash-Lite", use: "For explaining reports and trends" },
} satisfies Record<Model, { provider: string; name: string; use: string }>

export function ChatModelPicker({ model, disabled, onChange }: { model: Model; disabled: boolean; onChange: (model: Model) => void }) {
  return <Dropdown.Root modal={false}>
    <Dropdown.Trigger asChild>
      <Button size="sm" variant="ghost" disabled={disabled} aria-label={`AI model: ${models[model]}`} title={models[model]} className="group min-w-0 gap-2 border border-border bg-muted px-2.5 text-foreground shadow-none hover:bg-accent data-[state=open]:border-primary/40 data-[state=open]:bg-accent sm:px-3">
        <span className="truncate text-xs sm:text-sm">{models[model]}</span>
        <ChevronDown aria-hidden className="shrink-0 text-muted-foreground motion-safe:transition-transform group-data-[state=open]:rotate-180" />
      </Button>
    </Dropdown.Trigger>
    <Dropdown.Portal>
      <Dropdown.Content side="top" sideOffset={10} align="start" collisionPadding={12} aria-label="Choose an AI model" className="z-50 max-h-[var(--radix-dropdown-menu-content-available-height)] w-[min(20rem,calc(100vw-1.5rem))] overflow-y-auto rounded-2xl border bg-card p-1.5 text-card-foreground shadow-lift">
        <Dropdown.Label className="px-3 pb-2 pt-2.5 text-xs font-semibold text-muted-foreground">Choose an AI model</Dropdown.Label>
        <Dropdown.RadioGroup value={model} onValueChange={value => {
          if (value === "groq" || value === "gemini") onChange(value)
        }} className="space-y-1">
          {(Object.keys(choices) as Model[]).map(id => {
            const choice = choices[id]
            return <Dropdown.RadioItem key={id} value={id} textValue={choice.name} aria-label={models[id]} className="grid cursor-pointer grid-cols-[minmax(0,1fr)_1.25rem] items-center gap-3 rounded-xl border border-transparent px-3 py-2.5 outline-none data-[state=checked]:border-primary/25 data-[state=checked]:bg-primary/5 data-[highlighted]:bg-accent data-[highlighted]:ring-2 data-[highlighted]:ring-inset data-[highlighted]:ring-ring">
              <span className="min-w-0">
                <span className="block text-sm font-semibold leading-5">{choice.name}</span>
                <span className="block text-xs leading-5 text-muted-foreground">{choice.provider} · {choice.use}</span>
              </span>
              <Dropdown.ItemIndicator className="grid size-5 place-items-center rounded-full bg-primary text-primary-foreground"><Check size={13} aria-hidden /></Dropdown.ItemIndicator>
            </Dropdown.RadioItem>
          })}
        </Dropdown.RadioGroup>
      </Dropdown.Content>
    </Dropdown.Portal>
  </Dropdown.Root>
}
