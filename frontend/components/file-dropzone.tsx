"use client"

import { useRef, useState } from "react"
import { FileText, UploadCloud, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

interface FileDropzoneProps {
  file: File | null
  onFile: (file: File | null) => void
  onReject: () => void
  accept: "application/pdf" | "image/*"
  title: string
  hint: string
}

function formatSize(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function FileDropzone({ file, onFile, onReject, accept, title, hint }: FileDropzoneProps) {
  const [dragging, setDragging] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  const matches = (candidate: File) =>
    accept === "image/*" ? candidate.type.startsWith("image/") : candidate.type === accept

  const remove = () => {
    if (inputRef.current) inputRef.current.value = ""
    onFile(null)
  }

  return (
    <div className="space-y-3">
      <label
        onDragOver={(e) => {
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDragging(false)
          const dropped = e.dataTransfer.files[0]
          if (!dropped) return
          if (matches(dropped)) onFile(dropped)
          else onReject()
        }}
        className={cn(
          "flex cursor-pointer flex-col items-center rounded-2xl border-2 border-dashed px-4 py-8 text-center transition-colors focus-within:border-primary focus-within:ring-4 focus-within:ring-ring/15",
          dragging ? "border-primary bg-primary/10" : "border-input hover:border-primary/60 hover:bg-primary/5",
        )}
      >
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
          <UploadCloud className="h-6 w-6" />
        </span>
        <span className="mt-3 text-sm font-semibold">{title}</span>
        <span className="mt-1 text-xs text-muted-foreground">{hint}</span>
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          className="sr-only"
          onChange={(e) => onFile(e.target.files?.[0] || null)}
        />
      </label>

      {file && (
        <div className="flex animate-fade-up items-center gap-3 rounded-xl border bg-muted/50 py-2 pl-3 pr-2">
          <FileText className="h-5 w-5 shrink-0 text-primary" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{file.name}</p>
            <p className="text-xs text-muted-foreground">{formatSize(file.size)}</p>
          </div>
          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={remove} aria-label="Remove file">
            <X />
          </Button>
        </div>
      )}
    </div>
  )
}
