"use client"

import { useRef, useState } from "react"
import { FileText, X } from "lucide-react"
import { DashboardToolArtwork } from "@/components/dashboard-artwork"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

interface FileDropzoneProps {
  file: File | null
  onFile: (file: File | null) => void
  onReject: () => void
  accept: string
  title: string
  hint: string
  disabled?: boolean
}

function formatSize(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function FileDropzone({ file, onFile, onReject, accept, title, hint, disabled = false }: FileDropzoneProps) {
  const [dragging, setDragging] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  const matches = (candidate: File) =>
    accept === "image/*" ? candidate.type.startsWith("image/") : accept.split(",").includes(candidate.type)

  const remove = () => {
    if (inputRef.current) inputRef.current.value = ""
    onFile(null)
    inputRef.current?.focus()
  }

  return (
    <div className="space-y-3">
      <label
        onDragOver={(e) => {
          e.preventDefault()
          if (disabled) return
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDragging(false)
          if (disabled) return
          const dropped = e.dataTransfer.files[0]
          if (!dropped) return
          if (e.dataTransfer.files.length === 1 && matches(dropped)) onFile(dropped)
          else onReject()
        }}
        className={cn(
          "group flex cursor-pointer flex-col items-center rounded-2xl border-2 border-dashed bg-primary/[0.025] px-3 py-5 text-center transition-colors focus-within:border-primary focus-within:outline focus-within:outline-2 focus-within:outline-offset-4 focus-within:outline-ring",
          dragging ? "border-primary bg-primary/10" : "border-input hover:border-primary/60 hover:bg-primary/5",
          disabled && "pointer-events-none opacity-60",
        )}
      >
        <div className="w-full [&>div]:border-0 [&>div]:bg-transparent"><DashboardToolArtwork kind="documents" /></div>
        <span className="mt-3 text-sm font-semibold">{title}</span>
        <span className="mt-2 text-xs leading-6 text-muted-foreground">{hint}</span>
        <span className="mt-5 inline-flex min-h-11 items-center rounded-full border bg-card px-5 text-sm font-semibold text-primary shadow-soft">Browse files</span>
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          aria-label={title}
          disabled={disabled}
          className="sr-only"
          onChange={(e) => {
            const candidate = e.target.files?.[0]
            e.target.value = ""
            if (!candidate) return
            if (matches(candidate)) onFile(candidate)
            else { e.target.value = ""; onReject() }
          }}
        />
      </label>

      {file && (
        <div className="flex animate-fade-up items-center gap-3 rounded-xl border bg-muted/50 py-2 pl-3 pr-2">
          <FileText className="h-5 w-5 shrink-0 text-primary" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{file.name}</p>
            <p className="text-xs text-muted-foreground">{formatSize(file.size)}</p>
          </div>
          <Button variant="ghost" size="icon" disabled={disabled} onClick={remove} aria-label="Remove file">
            <X />
          </Button>
        </div>
      )}
    </div>
  )
}
