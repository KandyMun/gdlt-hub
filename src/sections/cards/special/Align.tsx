import { Button, Select } from '../ui'
import { WAYS, type Way } from './lines'
import type { Layer } from './design'
import { wtxt } from './text'

export const CARD = 'card' // lined up with the card itself, not with a layer

// The line that things are lined up with, and two bars standing at it.
const SIGNS: Record<Way, string> = {
  left: 'M2 1v14M4 4h9v3H4zM4 9h6v3H4z',
  middle: 'M8 1v14M3 4h10v3H3zM5 9h6v3H5z',
  right: 'M14 1v14M3 4h9v3H3zM6 9h6v3H6z',
  top: 'M1 2h14M4 4h3v9H4zM9 4h3v6H9z',
  centre: 'M1 8h14M4 3h3v10H4zM9 5h3v6H9z',
  bottom: 'M1 14h14M4 3h3v9H4zM9 6h3v6H9z',
}

// The names of the layers to line up with; the same ones get a number.
function namesOf(layers: Layer[]): [string, string][] {
  const names = layers.map((l) => l.name || (l.kind === 'text' ? `${wtxt.kinds.text}: ${l.text.trim().slice(0, 24)}` : wtxt.kinds[l.kind]))
  return layers.map((l, i) => {
    const same = names.slice(0, i).filter((n) => n === names[i]).length
    return [l.id, same ? `${names[i]} (${same + 1})` : names[i]]
  })
}

// Buttons that put the picked layer in line with the card or another layer.
export default function Align({ others, to, onTo, onAlign }: {
  others: Layer[]
  to: string // CARD or the id of a layer
  onTo: (to: string) => void
  onAlign: (ways: Way[]) => void
}) {
  return (
    <div className="flex flex-col gap-2 border-b border-neutral-800 pb-3">
      <Select label={wtxt.alignTo} value={to} options={[[CARD, wtxt.alignCard], ...namesOf(others)]} onChange={onTo} />
      <Button onClick={() => onAlign(['middle', 'centre'])}>{wtxt.centre}</Button>
      <div className="grid grid-cols-6 gap-1.5">
        {WAYS.map((way) => (
          <Button key={way} className="px-0! flex justify-center" title={wtxt.ways[way]} aria-label={wtxt.ways[way]} onClick={() => onAlign([way])}>
            <svg viewBox="0 0 16 16" className="size-4" fill="currentColor" stroke="currentColor" strokeWidth="1" aria-hidden="true"><path d={SIGNS[way]} /></svg>
          </Button>
        ))}
      </div>
    </div>
  )
}
