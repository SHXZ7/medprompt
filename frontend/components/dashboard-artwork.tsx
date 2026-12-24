import { Activity, Check, FileText, HeartPulse, Sparkles } from "lucide-react"

export type DashboardTool = "assessment" | "chat" | "documents" | "trends"
export type DashboardMetric = "score" | "risk" | "bmi" | "calendar"

/** Decorative previews only; these never represent the user's health data. */
export function DashboardToolArtwork({ kind }: { kind: DashboardTool }) {
  return (
    <div aria-hidden="true" className="dot-grid relative flex h-36 items-center justify-center overflow-hidden rounded-2xl border border-current/10 bg-card/50 px-4">
      {kind === "assessment" && (
        <div className="w-full max-w-[240px] -rotate-2 rounded-2xl border bg-card p-3.5 shadow-soft transition-transform duration-300 group-hover:rotate-0">
          <div className="flex items-center justify-between gap-2 border-b pb-2.5 text-[10px] font-medium text-muted-foreground"><span>Your check-in</span><Activity className="h-3.5 w-3.5 text-primary" /></div>
          <div className="mt-3 flex items-center gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300"><HeartPulse className="h-5 w-5" /></span>
            <div className="flex-1 space-y-2"><div className="h-1.5 w-3/4 rounded-full bg-muted" /><div className="flex gap-1.5">{[0, 1, 2, 3].map(index => <span key={index} className="h-1.5 flex-1 rounded-full bg-primary/60 last:bg-muted" />)}</div></div>
            <span className="grid h-6 w-6 place-items-center rounded-full bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300"><Check className="h-3.5 w-3.5" /></span>
          </div>
        </div>
      )}
      {kind === "chat" && (
        <div className="w-full max-w-[250px] space-y-3 text-xs">
          <div className="ml-auto w-fit rotate-2 rounded-2xl rounded-br-sm bg-foreground px-4 py-2.5 text-background shadow-soft">What does this mean?</div>
          <div className="flex items-center gap-2.5"><span className="grid h-8 w-8 shrink-0 -rotate-6 place-items-center rounded-xl border bg-card text-violet-700 shadow-soft dark:text-violet-300"><Sparkles className="h-4 w-4" /></span><div className="-rotate-1 rounded-2xl rounded-tl-sm border bg-card px-4 py-3 text-foreground shadow-soft">Let’s unpack it, together.</div></div>
        </div>
      )}
      {kind === "documents" && (
        <div className="relative flex items-center justify-center gap-4">
          <div className="absolute left-0 top-1 h-24 w-20 -rotate-12 rounded-xl border bg-card/70" />
          <div className="relative flex h-28 w-24 -rotate-3 flex-col rounded-xl border bg-card p-3 shadow-soft transition-transform duration-300 group-hover:rotate-0"><FileText className="h-6 w-6 text-amber-700 dark:text-amber-300" /><div className="mt-auto space-y-1.5"><div className="h-1 w-full rounded-full bg-border" /><div className="h-1 w-4/5 rounded-full bg-border" /><div className="h-1 w-3/5 rounded-full bg-border" /></div></div>
          <div className="relative max-w-[120px]"><span className="inline-flex rotate-3 items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-100 px-2.5 py-2 text-[10px] font-semibold text-amber-950 shadow-soft dark:border-amber-800 dark:bg-amber-900 dark:text-amber-100"><Sparkles className="h-3 w-3" />Less jargon.</span><p className="mt-2.5 text-xs font-medium leading-5 text-foreground">A clearer<br />kind of reading.</p></div>
        </div>
      )}
      {kind === "trends" && (
        <div className="w-full max-w-[250px] rotate-2 rounded-2xl border bg-card p-3 shadow-soft transition-transform duration-300 group-hover:rotate-0">
          <div className="flex items-center justify-between gap-2 text-[10px]"><span className="font-medium text-foreground">The bigger picture</span><span className="text-muted-foreground">Illustration</span></div>
          <svg viewBox="0 0 240 64" className="mt-2 h-16 w-full text-emerald-700 dark:text-emerald-300" fill="none"><path d="M0 16H240M0 40H240M0 63H240" stroke="currentColor" strokeDasharray="3 5" className="text-border" /><path d="M4 47C24 47 25 22 45 30S75 55 100 35S130 12 155 25S195 43 215 18L236 11" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" /><circle cx="236" cy="11" r="4" fill="currentColor" /></svg>
        </div>
      )}
    </div>
  )
}

export function DashboardMetricArtwork({ kind }: { kind: DashboardMetric }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 100 40" fill="none" className="h-10 w-24 max-w-full">
      {kind === "score" && <><path d="M2 32L18 30L29 33L43 19L56 23L72 12L83 16L98 5" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" /><path d="M2 39H98" stroke="currentColor" strokeOpacity="0.2" strokeDasharray="2 4" /></>}
      {kind === "risk" && (
        <>
          {/* Keep the full stroke inside the viewBox; share one arc for both layers. */}
          <path d="M13 36A32 32 0 0 1 77 36" stroke="currentColor" strokeOpacity="0.15" strokeWidth="7" strokeLinecap="round" />
          <path d="M13 36A32 32 0 0 1 77 36" pathLength="100" strokeDasharray="30 100" stroke="currentColor" strokeWidth="7" strokeLinecap="round" />
          <path d="M45 36L30.3 15.8" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
          <circle cx="45" cy="36" r="3.5" fill="currentColor" />
        </>
      )}
      {kind === "bmi" && <>{[13, 22, 18, 30, 24, 34, 29, 36].map((height, index) => <rect key={index} x={index * 12 + 2} y={40 - height} width="7" height={height} rx="3.5" fill="currentColor" opacity={index < 5 ? 0.25 : 0.8} />)}</>}
      {kind === "calendar" && <>{[0, 1, 2, 3, 4].map((day) => <g key={day}><rect x={day * 20 + 1} y="9" width="15" height="22" rx="4" fill="currentColor" opacity={day === 4 ? 0.85 : 0.12} /><path d={`M${day * 20 + 5} 6V12M${day * 20 + 12} 6V12`} stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></g>)}</>}
    </svg>
  )
}
