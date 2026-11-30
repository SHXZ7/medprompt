export function SkeletonLines({ label }: { label: string }) {
  return (
    <div role="status" className="w-full animate-pulse space-y-2.5 py-1">
      <span className="sr-only">{label}</span>
      <div className="h-3 w-11/12 rounded-full bg-muted" />
      <div className="h-3 w-full rounded-full bg-muted" />
      <div className="h-3 w-4/5 rounded-full bg-muted" />
      <div className="h-3 w-2/3 rounded-full bg-muted" />
    </div>
  )
}
