import { dotOf } from './effects'
import { txt } from './text'
import { panelCls } from './ui'

export interface FilterOption {
  id: string
  name: string
  colours?: string[] // of the dot; several make a gradient
  count: number // how many cards there are of it
}

// A list of things to filter by, each with how many cards it has. Any number of them
// can be chosen; none chosen means all of them, unless the hint says otherwise.
export default function FilterList({ title, hint, options, chosen, onChange }: {
  title: string
  hint?: string // what is shown when none is chosen, if not all of them
  options: FilterOption[]
  chosen: string[]
  onChange: (chosen: string[]) => void
}) {
  const toggle = (id: string) =>
    onChange(chosen.includes(id) ? chosen.filter((x) => x !== id) : [...chosen, id])
  return (
    <section role="group" aria-label={title} className={`${panelCls} px-2!`}>
      <div className="flex items-baseline justify-between px-2 mb-1.5">
        <h2 className="text-white font-bold">{title}</h2>
        {chosen.length > 0 && (
          <button type="button" onClick={() => onChange([])} className="text-xs text-neutral-400 hover:text-white">{txt.clear}</button>
        )}
      </div>
      {hint && !chosen.length && <p className="px-2 mb-1.5 text-xs text-neutral-500">{hint}</p>}
      {options.map((o) => {
        const on = chosen.includes(o.id)
        return (
          <button
            key={o.id}
            type="button"
            aria-pressed={on}
            onClick={() => toggle(o.id)}
            className={`w-full flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-sm font-medium transition-colors ${
              on ? 'bg-neutral-700/70 text-white' : `hover:bg-neutral-800 ${chosen.length ? 'text-neutral-500' : 'text-neutral-300'}`
            }`}
          >
            <span
              className="size-3 shrink-0 rounded-full"
              style={{ background: dotOf(o.colours) }}
            />
            <span className="min-w-0 truncate">{o.name}</span>
            <span className="ml-auto text-xs text-neutral-500 tabular-nums">{o.count.toLocaleString('lt-LT')}</span>
          </button>
        )
      })}
    </section>
  )
}
