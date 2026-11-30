import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

// Small renderer for the Markdown subset that language models usually return.
// It only builds React elements, so model output is never injected as HTML.

function inline(text: string): ReactNode[] {
  return text.split(/(<br\s*\/?>|\*\*[^*]+\*\*|`[^`]+`|\*[^*\s](?:[^*]*[^*\s])?\*)/gi).map((part, i) => {
    if (/^<br\s*\/?>$/i.test(part)) {
      return <br key={i} />
    }
    if (part.length > 4 && part.startsWith("**") && part.endsWith("**")) {
      return <strong key={i}>{inline(part.slice(2, -2))}</strong>
    }
    if (part.length > 2 && part.startsWith("`") && part.endsWith("`")) {
      return (
        <code key={i} className="rounded bg-muted px-1 py-0.5 text-[0.9em]">
          {part.slice(1, -1)}
        </code>
      )
    }
    if (part.length > 2 && part.startsWith("*") && part.endsWith("*")) {
      return <em key={i}>{part.slice(1, -1)}</em>
    }
    return part
  })
}

const BULLET = /^\s*[-*•+]\s+(.*)$/
const QUOTE = /^\s*>\s?(.*)$/
const NUMBERED = /^\s*(\d+)[.)]\s+(.*)$/
const HEADING = /^\s*#{1,6}\s+(.*)$/
const TABLE_ROW = /^\s*\|.*\|\s*$/
const TABLE_DIVIDER = /^[\s|:-]+$/
const RULE = /^\s*([-*_])(\s*\1){2,}\s*$/

const cells = (row: string) =>
  row
    .trim()
    .slice(1, -1)
    .split("|")
    .map((c) => c.trim())

const startsBlock = (line: string) => [BULLET, NUMBERED, HEADING, TABLE_ROW, RULE, QUOTE].some((p) => p.test(line))

export function Markdown({ children, className }: { children: string; className?: string }) {
  const lines = String(children ?? "").split(/\r?\n/)
  const blocks: ReactNode[] = []
  let i = 0

  while (i < lines.length) {
    const line = lines[i]
    const key = i

    if (!line.trim()) {
      i++
    } else if (RULE.test(line)) {
      blocks.push(<hr key={key} />)
      i++
    } else if (HEADING.test(line)) {
      blocks.push(
        <h4 key={key} className="font-semibold">
          {inline(line.match(HEADING)![1])}
        </h4>,
      )
      i++
    } else if (QUOTE.test(line)) {
      const quoted: string[] = []
      while (i < lines.length && QUOTE.test(lines[i])) quoted.push(lines[i++].match(QUOTE)![1])
      blocks.push(
        <blockquote key={key} className="whitespace-pre-line border-l-2 border-primary/50 pl-3 text-muted-foreground">
          {inline(quoted.join("\n"))}
        </blockquote>,
      )
    } else if (BULLET.test(line)) {
      const items: { text: string; nested: boolean }[] = []
      const baseIndent = line.search(/\S/)
      while (i < lines.length && BULLET.test(lines[i])) {
        const nested = lines[i].search(/\S/) > baseIndent
        items.push({ text: lines[i++].match(BULLET)![1], nested })
      }
      blocks.push(
        <ul key={key} className="list-disc space-y-1 pl-5 marker:text-primary">
          {items.map((item, n) => (
            <li key={n} className={cn(item.nested && "ml-5 list-[circle]")}>
              {inline(item.text)}
            </li>
          ))}
        </ul>,
      )
    } else if (NUMBERED.test(line)) {
      const start = Number(line.match(NUMBERED)![1])
      const items: string[] = []
      while (i < lines.length && NUMBERED.test(lines[i])) items.push(lines[i++].match(NUMBERED)![2])
      blocks.push(
        <ol key={key} start={start} className="list-decimal space-y-1 pl-5 marker:font-semibold marker:text-primary">
          {items.map((item, n) => (
            <li key={n}>{inline(item)}</li>
          ))}
        </ol>,
      )
    } else if (TABLE_ROW.test(line)) {
      const rows: string[] = []
      while (i < lines.length && TABLE_ROW.test(lines[i])) rows.push(lines[i++])
      const [head, ...body] = rows.filter((row) => !TABLE_DIVIDER.test(row)).map(cells)
      if (head) {
        blocks.push(
          <div key={key} className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr>
                  {head.map((c, n) => (
                    <th key={n} className="border-b px-2 py-1.5 font-semibold">
                      {inline(c)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {body.map((row, r) => (
                  <tr key={r}>
                    {row.map((c, n) => (
                      <td key={n} className="border-b px-2 py-1.5 align-top">
                        {inline(c)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>,
        )
      }
    } else {
      const paragraph = [lines[i++]]
      while (i < lines.length && lines[i].trim() && !startsBlock(lines[i])) paragraph.push(lines[i++])
      blocks.push(
        <p key={key} className="whitespace-pre-line">
          {inline(paragraph.join("\n"))}
        </p>,
      )
    }
  }

  return <div className={cn("space-y-3 break-words text-sm leading-relaxed", className)}>{blocks}</div>
}
