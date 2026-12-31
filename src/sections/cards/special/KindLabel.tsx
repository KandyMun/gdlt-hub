import { LOOKS, type Kind } from './kinds'
import { wtxt } from './text'

// The signs of the kinds of works (kinds.ts).

export function KindIcon({ kind, className = 'size-4' }: { kind: Kind; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={`shrink-0 ${className}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d={LOOKS[kind].icon} />
    </svg>
  )
}

export function KindTitle({ kind, children }: { kind: Kind; children: React.ReactNode }) {
  return <h3 className={`flex items-center gap-2 font-semibold ${LOOKS[kind].text}`}><KindIcon kind={kind} className="size-5" />{children}</h3>
}

export function KindBadge({ kind }: { kind: Kind }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${LOOKS[kind].badge}`}>
      <KindIcon kind={kind} className="size-3.5" />{wtxt.kindNames[kind]}
    </span>
  )
}
