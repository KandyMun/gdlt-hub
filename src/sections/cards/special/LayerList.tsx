import { Button, panelCls } from '../ui'
import { LAYERS_MAX, LAYER_KINDS, type Layer, type LayerKind } from './design'
import { wtxt } from './text'

const SIGNS: Record<LayerKind, string> = { picture: '🖼', text: 'T', shape: '■', stars: '★', frame: '▢', shader: 'ƒ' }

// The layers of a card, the top one first, with buttons to add, order, hide and remove them.
// Under them all is the card itself: picked when no layer is.
export default function LayerList({ layers, picked, onPick, onAdd, onMove, onHide, onCopy, onRemove }: {
  layers: Layer[]
  picked: string | null
  onPick: (id: string | null) => void
  onAdd: (kind: LayerKind) => void
  onMove: (id: string, by: 1 | -1) => void
  onHide: (id: string, hidden: boolean) => void
  onCopy: (id: string) => void
  onRemove: (id: string) => void
}) {
  const at = layers.findIndex((l) => l.id === picked)
  const chosen = layers[at]
  const full = layers.length >= LAYERS_MAX
  return (
    <>
      <section className={panelCls}>
        <h2 className="text-white font-semibold text-sm mb-3">{wtxt.add}</h2>
        <div className="grid grid-cols-3 lg:grid-cols-2 gap-1.5">
          {LAYER_KINDS.map((kind) => (
            <Button key={kind} title={wtxt.kinds[kind]} className="px-2! py-1.5! text-xs! flex items-center gap-1.5 min-w-0" disabled={full} onClick={() => onAdd(kind)}>
              <span aria-hidden="true" className="w-4 text-center text-neutral-400">{SIGNS[kind]}</span>
              <span className="truncate">{kind === 'picture' ? wtxt.picture : wtxt.kinds[kind]}</span>
            </Button>
          ))}
        </div>
      </section>
      <section className={`${panelCls} flex flex-col gap-3`}>
        <h2 className="text-white font-semibold text-sm">{wtxt.layers}</h2>
        <ul className="flex flex-col gap-1" aria-label={wtxt.layers}>
          {[...layers].reverse().map((l) => (
            <li key={l.id} className={`flex items-center rounded-lg text-sm ${l.id === picked ? 'bg-violet-600/40' : 'bg-neutral-800/60 hover:bg-neutral-800'}`}>
              <button
                type="button" aria-pressed={l.id === picked} onClick={() => onPick(l.id === picked ? null : l.id)}
                className={`flex-1 min-w-0 flex items-center gap-2 px-3 py-1.5 text-left ${l.hidden ? 'text-neutral-500' : 'text-neutral-200'}`}
              >
                <span aria-hidden="true" className="w-4 text-center text-neutral-400">{SIGNS[l.kind]}</span>
                <span className="truncate">{l.name || wtxt.kinds[l.kind]}</span>
              </button>
              <button type="button" onClick={() => onHide(l.id, !l.hidden)} className="px-3 py-1.5 text-xs text-neutral-400 hover:text-white">
                {l.hidden ? wtxt.show : wtxt.hide}
              </button>
            </li>
          ))}
          {layers.length === 0 && <li className="text-neutral-500 text-sm">{wtxt.noLayers}</li>}
        </ul>
        {chosen ? (
          <div className="flex flex-wrap gap-1.5">
            <Button className="px-2.5 py-1 text-xs" disabled={at === layers.length - 1} onClick={() => onMove(chosen.id, 1)}>{wtxt.up}</Button>
            <Button className="px-2.5 py-1 text-xs" disabled={at === 0} onClick={() => onMove(chosen.id, -1)}>{wtxt.down}</Button>
            <Button className="px-2.5 py-1 text-xs" disabled={full} onClick={() => onCopy(chosen.id)}>{wtxt.duplicate}</Button>
            <Button className="px-2.5 py-1 text-xs hover:bg-red-600" onClick={() => onRemove(chosen.id)}>{wtxt.del}</Button>
          </div>
        ) : <p className="text-neutral-500 text-xs">{wtxt.layersHint}</p>}
        <button
          type="button" aria-pressed={!chosen} onClick={() => onPick(null)}
          className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm text-left text-neutral-200 ${chosen ? 'bg-neutral-800/60 hover:bg-neutral-800' : 'bg-violet-600/40'}`}
        >
          <span aria-hidden="true" className="w-4 text-center text-neutral-400">▮</span>
          {wtxt.card}
        </button>
      </section>
    </>
  )
}
