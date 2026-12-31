import type { CardLevel } from '../data'
import CardView from '../CardView'
import PullAura from '../packs/PullAura'
import { RARITIES } from '../rules'
import { Select } from '../ui'
import { Colour, Num } from './controls'
import { AURA_SIZES, AURA_SPEEDS, AURAS, type Aura, type Design } from './design'
import { wtxt } from './text'

const OPTIONS = AURAS.map((kind): [string, string] => [kind, wtxt.auras[kind]])
const STANDS: Aura['kind'][] = ['glow', 'none']
const NO_COLOURS: Aura['kind'][] = ['rainbow', 'none']

// Where a maker chooses the effect around a special card for when it is drawn.
export default function AuraField({ design, level, rarity, onChange }: {
  design: Design
  level: CardLevel
  rarity: string
  onChange: (set: Partial<Aura>, mark: string) => void
}) {
  const { aura, show } = design
  const change = (set: Partial<Aura>) => onChange(set, `aura ${Object.keys(set).join()}`)
  const colours = NO_COLOURS.includes(aura.kind) ? 0 : aura.kind === 'glow' && show ? 1 : 2 // the second one of the glow is only in the usual show
  return (
    <div className="flex flex-col gap-3">
      <h2 className="text-white font-semibold text-sm">{wtxt.aura}</h2>
      <p className="text-neutral-400 text-xs">{wtxt.auraHint}</p>
      <div className="aura-look">
        <div>
          <PullAura aura={aura} rarity={RARITIES.find((r) => r.id === rarity)?.color ?? '#ffffff'} />
          <CardView card={{ levelId: level.levelId, rarity, types: ['special'] }} copyId="7K3F-9QXM-2B8D" level={level} design={design} still />
        </div>
      </div>
      <Select label={wtxt.effectKind} value={aura.kind} options={OPTIONS} onChange={(kind) => change({ kind: kind as Aura['kind'] })} />
      {colours > 0 && <Colour label={wtxt.colour} value={aura.colour} onChange={(colour) => change({ colour })} />}
      {colours > 1 && <Colour label={wtxt.colour2} value={aura.colour2} onChange={(colour2) => change({ colour2 })} />}
      {aura.kind !== 'none' && (
        <Num label={wtxt.auraSize} value={Math.round(aura.size * 100)} min={AURA_SIZES[0] * 100} max={AURA_SIZES[1] * 100} slider onChange={(v) => change({ size: v / 100 })} />
      )}
      {!STANDS.includes(aura.kind) && <Num label={wtxt.speedOf} value={aura.speed} min={AURA_SPEEDS[0]} max={AURA_SPEEDS[1]} step={0.1} slider onChange={(speed) => change({ speed })} />}
    </div>
  )
}
