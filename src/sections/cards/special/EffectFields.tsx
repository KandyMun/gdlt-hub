import { useState } from 'react'
import { Button, Select } from '../ui'
import { Colour, Num } from './controls'
import { EFFECTS, EFFECTS_MAX, POWER_MAX, type Effect, type EffectKind, type Layer } from './design'
import { EFFECT_EXAMPLES, firstEffect, nameOf, READY, sliderOf } from './effects'
import ShaderCode from './ShaderCode'
import { wtxt } from './text'

const OPTIONS = EFFECTS.map((kind): [string, string] => [kind, nameOf(kind)])
const isOwnWork = (e: Effect) => e.kind === 'own' && e.code.trim() !== '' && !EFFECT_EXAMPLES.some((x) => x.code === e.code)

// The effects put on a layer, in the order they are applied. The settings of one are open at a time.
export default function EffectFields({ layer, onChange }: {
  layer: Layer
  onChange: (effects: Effect[], mark: string) => void
}) {
  const { effects } = layer
  const [open, setOpen] = useState(0)
  const change = (i: number, set: Partial<Effect>) =>
    onChange(effects.map((e, n) => (n === i ? { ...e, ...set } : e)), `${layer.id} effect ${i} ${Object.keys(set).join()}`)
  const replace = (i: number, by: Effect[]) => {
    if (!isOwnWork(effects[i]) || confirm(wtxt.effectReplace)) onChange(effects.toSpliced(i, 1, ...by), '')
  }
  function setCode(i: number, set: { code?: string }) {
    const example = Object.values(READY).find((r) => r.code === set.code)
    change(i, { ...set, ...(example?.colours ? { colour: example.colours[0], colour2: example.colours[1] ?? '#ffffff' } : {}) })
  }
  return (
    <section aria-label={wtxt.effects} className="flex flex-col gap-3">
      {effects.map((e, i) => {
        const colours = e.kind === 'own' ? 2 : READY[e.kind].colours?.length ?? 0
        return (
          <div key={`${i} ${e.kind}`} className="rounded-xl bg-neutral-950/60 border border-neutral-800 flex flex-col">
            <button type="button" aria-expanded={open === i} onClick={() => setOpen(open === i ? -1 : i)} className="flex items-center gap-2 px-3 py-2 text-left text-sm text-neutral-200 hover:text-white">
              <span className="text-neutral-500 text-xs">{i + 1}</span>
              <span className="flex-1 min-w-0 truncate">{nameOf(e.kind)}</span>
              <span aria-hidden="true" className="text-neutral-500">{open === i ? '▾' : '▸'}</span>
            </button>
            {open === i && (
              <div className="px-3 pb-3 flex flex-col gap-3">
              <Select label={wtxt.effectKind} value={e.kind} options={OPTIONS} onChange={(kind) => replace(i, [firstEffect(kind as EffectKind, layer)])} />
              <Num label={wtxt.power} value={e.power} min={0} max={sliderOf(e.kind)} most={POWER_MAX} step={0.01} slider onChange={(power) => change(i, { power })} />
              <Num label={wtxt.speedOf} value={e.speed} min={0.1} max={5} step={0.1} slider onChange={(speed) => change(i, { speed })} />
              {colours > 0 && <Colour label={wtxt.colour} value={e.colour} onChange={(colour) => change(i, { colour })} />}
              {colours > 1 && <Colour label={wtxt.colour2} value={e.colour2} onChange={(colour2) => change(i, { colour2 })} />}
              {e.kind === 'own' && <ShaderCode code={e.code} examples={EFFECT_EXAMPLES} onChange={(set) => setCode(i, set)} />}
              <div className="flex flex-wrap gap-1.5">
                {i > 0 && (
                  <Button className="px-2.5 py-1 text-xs" onClick={() => { onChange(effects.toSpliced(i - 1, 2, e, effects[i - 1]), ''); setOpen(i - 1) }}>{wtxt.effectSooner}</Button>
                )}
                <Button className="px-2.5 py-1 text-xs hover:bg-red-600" onClick={() => replace(i, [])}>{wtxt.effectRemove}</Button>
              </div>
              </div>
            )}
          </div>
        )
      })}
      {effects.length < EFFECTS_MAX && (
        <Select
          label={effects.length ? wtxt.effectMore : wtxt.effectAdd} value="" options={[['', wtxt.effectPick], ...OPTIONS]}
          onChange={(kind) => {
            if (!kind) return
            onChange([...effects, firstEffect(kind as EffectKind, layer)], '')
            setOpen(effects.length)
          }}
        />
      )}
      <p className="text-neutral-500 text-xs">{wtxt.effectHint}</p>
    </section>
  )
}
