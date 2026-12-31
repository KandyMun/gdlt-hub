import { useId } from 'react'
import ShowTitle from '../packs/ShowTitle'
import { RARITIES } from '../rules'
import { inputCls, Select } from '../ui'
import { Colour, Num } from './controls'
import { TITLE_EFFECTS, TITLE_LONGEST, TITLE_SPEEDS, type Title } from './design'
import { wtxt } from './text'

const OPTIONS = TITLE_EFFECTS.map((effect): [string, string] => [effect, wtxt.titleEffects[effect]])

// Where a maker writes and colours the big words under a special card in its show.
export default function TitleField({ title, rarity, onChange }: { title: Title; rarity: string; onChange: (set: Partial<Title>, mark: string) => void }) {
  const id = useId()
  const { effect } = title
  const change = (set: Partial<Title>) => onChange(set, `title ${Object.keys(set).join()}`)
  return (
    <div className="flex flex-col gap-3">
      <h2 className="text-white font-semibold text-sm">{wtxt.showTitle}</h2>
      <p className="text-neutral-400 text-xs">{wtxt.titleHint}</p>
      <div className="title-look">
        {/* Another effect or text begins its movement anew. */}
        <ShowTitle key={`${effect} ${title.text}`} title={title} rarity={RARITIES.find((r) => r.id === rarity)?.color ?? '#ffffff'} />
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor={id} className="text-xs text-neutral-400">{wtxt.titleText}</label>
        <input id={id} type="text" value={title.text} maxLength={TITLE_LONGEST} onChange={(e) => change({ text: e.target.value })} className={inputCls} />
      </div>
      <Select label={wtxt.effectKind} value={effect} options={OPTIONS} onChange={(to) => change({ effect: to as Title['effect'] })} />
      {effect !== 'rainbow' && (
        <>
          <Colour label={wtxt.titleColours.colour} value={title.colour} onChange={(colour) => change({ colour })} />
          <Colour label={wtxt.titleColours.colour2} value={title.colour2} onChange={(colour2) => change({ colour2 })} />
          <Colour label={wtxt.titleColours.colour3} value={title.colour3} onChange={(colour3) => change({ colour3 })} />
          {effect === 'shine' && <Colour label={wtxt.titleColours.shine} value={title.shine} onChange={(shine) => change({ shine })} />}
        </>
      )}
      {effect !== 'none' && <Num label={wtxt.speedOf} value={title.speed} min={TITLE_SPEEDS[0]} max={TITLE_SPEEDS[1]} step={0.1} slider onChange={(speed) => change({ speed })} />}
    </div>
  )
}
