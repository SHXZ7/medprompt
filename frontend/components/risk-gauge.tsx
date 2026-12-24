import { AlertCircle, CheckCircle2, Info } from "lucide-react"
import { Badge } from "@/components/ui/badge"

const bands = [
  { level: "Low", from: 0, to: 0.3, variant: "success", stroke: "stroke-success", icon: CheckCircle2 },
  { level: "Moderate", from: 0.3, to: 0.7, variant: "warning", stroke: "stroke-warning", icon: Info },
  { level: "High", from: 0.7, to: 1, variant: "destructive", stroke: "stroke-destructive", icon: AlertCircle },
] as const

const RADIUS = 80
const CENTER = 100

// Position on a half circle: 0 is the left end, 1 is the right end.
function point(value: number) {
  const angle = Math.PI * (1 - value)
  return { x: CENTER + RADIUS * Math.cos(angle), y: CENTER - RADIUS * Math.sin(angle) }
}

function arc(from: number, to: number) {
  const start = point(from)
  const end = point(to)
  return `M ${start.x} ${start.y} A ${RADIUS} ${RADIUS} 0 0 1 ${end.x} ${end.y}`
}

export function RiskGauge({ score }: { score: number }) {
  const value = Math.min(1, Math.max(0, score))
  const band = bands.find((b) => value < b.to) ?? bands[bands.length - 1]
  const marker = point(value)
  const Icon = band.icon

  return (
    <div className="flex flex-col items-center">
      <div className="relative w-full max-w-[16rem]">
        <svg
          viewBox="0 0 200 112"
          className="w-full"
          role="img"
          aria-label={`Risk score ${score.toFixed(3)} out of 1, ${band.level} risk`}
        >
          {bands.map((b) => (
            <path
              key={b.level}
              d={arc(b.from + (b.from > 0 ? 0.006 : 0), b.to - (b.to < 1 ? 0.006 : 0))}
              fill="none"
              strokeWidth={12}
              className={b.stroke}
              opacity={b.level === band.level ? 1 : 0.25}
            />
          ))}
          <circle cx={marker.x} cy={marker.y} r={9} className="fill-card stroke-foreground" strokeWidth={3} />
        </svg>
        <div className="absolute inset-x-0 bottom-0 text-center">
          <p className="text-4xl font-bold tracking-tight">{score.toFixed(3)}</p>
        </div>
      </div>
      <Badge variant={band.variant} className="mt-3 px-3 py-1 text-sm">
        <Icon className="h-4 w-4" />
        {band.level} risk
      </Badge>
      <dl className="mt-4 grid w-full grid-cols-3 gap-2 text-center text-xs text-muted-foreground">
        <div>
          <dt className="font-semibold text-foreground">Low</dt>
          <dd>below 0.30</dd>
        </div>
        <div>
          <dt className="font-semibold text-foreground">Moderate</dt>
          <dd>0.30 to &lt;0.70</dd>
        </div>
        <div>
          <dt className="font-semibold text-foreground">High</dt>
          <dd>0.70 and up</dd>
        </div>
      </dl>
    </div>
  )
}
