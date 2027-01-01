import type { CardLevel } from '../data'
import { Button, Select, inputCls } from '../ui'
import { Check, Colour, Num } from './controls'
import EffectFields from './EffectFields'
import { ALIGNS, BLENDS, CARD_H, CARD_W, FITS, FONTS, FRAME_EFFECTS, LEVEL_PICTURE, type Layer, type LayerKind, type LayerOf } from './design'
import { EXAMPLES, FRAME_EXAMPLES } from './examples'
import { FONT_FILES, missingIn, uploadFont, useFont } from './fonts'
import { uploadOnCard } from './pictures'
import ShaderCode from './ShaderCode'
import { wtxt } from './text'
import Upload from './Upload'
import { fill, WORDS } from './words'

// The settings of a layer are split into tabs. What a shader draws is its code, so for a
// shader layer that comes first. A text has so many settings that its colours are apart.
export type Tab = 'look' | 'colours' | 'shader' | 'place' | 'effects'
const tabsOf = (l: Layer): Tab[] =>
  l.kind === 'shader' ? ['shader', 'look', 'place', 'effects'] : l.kind === 'frame' ? ['look', 'shader', 'place', 'effects']
    : l.kind === 'text' ? ['look', 'colours', 'place', 'effects'] : ['look', 'place', 'effects']

// The simple settings of each kind of layer, in the order they are shown, under headings where
// there are many. The rest (a file, a text, the code of a shader) have controls of their own below.
type Row<K extends LayerKind> = { [F in keyof LayerOf<K>]:
  LayerOf<K>[F] extends boolean ? { key: F; label: string; as: 'check' }
    : LayerOf<K>[F] extends number ? { key: F; label: string; as: 'number'; min: number; max: number; step?: number }
      : { key: F; label: string; as: 'colour' } | { key: F; label: string; as: 'choice'; options: [string, string][] }
}[keyof LayerOf<K>] | { key: `# ${string}`; label: string; as: 'heading' }

const BLEND_NAMES: Record<(typeof BLENDS)[number], string> = {
  normal: 'Paprastas', screen: 'Šviesinti (screen)', 'plus-lighter': 'Sudėti šviesą', multiply: 'Tamsinti (multiply)', overlay: 'Overlay',
  'soft-light': 'Švelni šviesa', 'hard-light': 'Stipri šviesa', 'color-dodge': 'Color dodge', 'color-burn': 'Color burn',
  difference: 'Skirtumas', hue: 'Tik atspalvis', color: 'Tik spalva',
}
const FIT_NAMES: Record<(typeof FITS)[number], string> = { cover: 'Užpildyti apkerpant', contain: 'Sutalpinti visą', fill: 'Ištempti' }
const FONT_NAMES: Record<Exclude<(typeof FONTS)[number], 'own'>, string> = {
  site: 'Svetainės', serif: 'Su užraitais', mono: 'Kodo', heavy: 'Storas siauras', round: 'Apvalus', hand: 'Ranka rašytas',
}
const ALIGN_NAMES: Record<(typeof ALIGNS)[number], string> = { left: 'Kairėje', center: 'Viduryje', right: 'Dešinėje' }

const EFFECT_NAMES: Record<(typeof FRAME_EFFECTS)[number], string> = {
  none: 'Nejuda', flow: 'Tekančios spalvos', light: 'Bėganti šviesa', rainbow: 'Vaivorykštė', pulse: 'Pulsuoja', tilt: 'Blizga sukant kortą',
}

const ROWS: { [K in LayerKind]: Row<K>[] } = {
  picture: [
    { key: 'fit', label: 'Kaip telpa', as: 'choice', options: Object.entries(FIT_NAMES) },
    { key: 'round', label: 'Kampų apvalumas', as: 'number', min: 0, max: 330 },
  ],
  text: [
    { key: 'size', label: 'Dydis', as: 'number', min: 6, max: 250 },
    { key: 'weight', label: 'Storis', as: 'number', min: 100, max: 900, step: 100 },
    { key: 'italic', label: 'Pasviręs', as: 'check' },
    { key: 'align', label: 'Lygiuotė', as: 'choice', options: Object.entries(ALIGN_NAMES) },
    { key: 'line', label: 'Eilučių aukštis', as: 'number', min: 0.5, max: 3, step: 0.05 },
    { key: 'spacing', label: 'Tarpai tarp raidžių', as: 'number', min: -10, max: 50 },
    { key: 'colour', label: 'Spalva', as: 'colour' },
    { key: 'outline', label: 'Apvadas', as: 'number', min: 0, max: 20 },
    { key: 'outlineColour', label: 'Apvado spalva', as: 'colour' },
    { key: 'glow', label: 'Švytėjimas arba šešėlis', as: 'number', min: 0, max: 60 },
    { key: 'glowColour', label: 'Švytėjimo spalva', as: 'colour' },
  ],
  shape: [
    { key: 'colour', label: 'Spalva', as: 'colour' },
    { key: 'colour2', label: 'Kita perėjimo spalva', as: 'colour' },
    { key: 'angle', label: 'Perėjimo kryptis, °', as: 'number', min: 0, max: 360 },
    { key: 'round', label: 'Kampų apvalumas', as: 'number', min: 0, max: 460 },
    { key: 'border', label: 'Rėmelis', as: 'number', min: 0, max: 60 },
    { key: 'borderColour', label: 'Rėmelio spalva', as: 'colour' },
  ],
  stars: [
    { key: 'colour', label: 'Spalva', as: 'colour' },
    { key: 'across', label: 'Vienoje eilutėje', as: 'check' },
    { key: 'gap', label: 'Tarpai', as: 'number', min: 0, max: 60 },
  ],
  frame: [
    { key: '# shape', label: 'Forma', as: 'heading' },
    { key: 'thick', label: 'Storis', as: 'number', min: 1, max: 150 },
    { key: 'round', label: 'Kampų apvalumas', as: 'number', min: 0, max: 330 },
    { key: '# colours', label: 'Spalvos', as: 'heading' },
    { key: 'colour', label: 'Spalva', as: 'colour' },
    { key: 'colour2', label: 'Antra spalva', as: 'colour' },
    { key: 'glow', label: 'Švytėjimas', as: 'number', min: 0, max: 60 },
    { key: 'glowColour', label: 'Švytėjimo spalva', as: 'colour' },
    { key: 'effect', label: 'Spalvų judėjimas', as: 'choice', options: Object.entries(EFFECT_NAMES) },
    { key: 'speed', label: 'Vienas ratas trunka, s', as: 'number', min: 0.5, max: 30, step: 0.5 },
    { key: 'angle', label: 'Perėjimo kryptis, °', as: 'number', min: 0, max: 360 },
    { key: 'under', label: 'Spalvas ir jų judėjimą palikti po shaderiu', as: 'check' },
  ],
  shader: [],
}
const TEXT_COLOURS = ['colour', 'outline', 'outlineColour', 'glow', 'glowColour']
// Settings of a frame that change nothing at the moment aren't shown.
function isIdle(l: Layer, key: string): boolean {
  if (l.kind !== 'frame') return false
  const coded = l.code.trim() !== ''
  if (key === 'under') return !coded
  if (key === 'colour' || key === 'colour2') return !coded && l.effect === 'rainbow'
  if (!['effect', 'speed', 'angle'].includes(key)) return false
  if (coded && !l.under) return true
  return key === 'speed' ? l.effect === 'none' || l.effect === 'tilt' : key === 'angle' && ['flow', 'light', 'rainbow'].includes(l.effect)
}
const PLACE = [
  ['x', 'X', -2 * CARD_W, 2 * CARD_W], ['y', 'Y', -2 * CARD_H, 2 * CARD_H], ['w', 'Plotis', 4, 3 * CARD_W], ['h', 'Aukštis', 4, 3 * CARD_H],
] as const

function Picture({ layer, onChange }: { layer: LayerOf<'picture'>; onChange: (set: Partial<LayerOf<'picture'>>) => void }) {
  return (
    <Upload
      label={wtxt.file} accept="image/*,video/mp4,video/webm" hint={wtxt.fileHint}
      onFile={async (file, uid, onConvert) => onChange({ src: await uploadOnCard(file, uid, onConvert), video: file.type.startsWith('video/') })}
    >
      {layer.src !== LEVEL_PICTURE && (
        <Button className="px-3 py-1.5" onClick={() => onChange({ src: LEVEL_PICTURE, video: false })}>{wtxt.levelPicture}</Button>
      )}
    </Upload>
  )
}

// The ready fonts, those uploaded for any text of this card, and a button for one more.
function Font({ layer, layers, level, onChange }: {
  layer: LayerOf<'text'>
  layers: Layer[]
  level: CardLevel
  onChange: (set: Partial<LayerOf<'text'>>) => void
}) {
  const { font, state } = useFont(layer)
  const uploaded = new Map(layers.flatMap((l) => (l.kind === 'text' && l.fontFile ? [[l.fontFile, l.fontName]] : [])))
  const missing = state === 'ready' ? missingIn(font, fill(layer.text, level, '7K3F-9QXM-2B8D')) : []
  return (
    <>
      <Select
        label="Šriftas" value={layer.font === 'own' ? layer.fontFile : layer.font}
        options={[...Object.entries(FONT_NAMES), ...[...uploaded].map(([file, name]): [string, string] => [file, wtxt.ownFont(name)])]}
        onChange={(v) => onChange(uploaded.has(v) ? { font: 'own', fontFile: v, fontName: uploaded.get(v) } : { font: v as keyof typeof FONT_NAMES })}
      />
      {state === 'failed' && <p className="text-red-400 text-sm">{wtxt.fontRefused}</p>}
      {missing.length > 0 && <p className="text-amber-300 text-xs">{wtxt.fontMissing(missing.join(' '))}</p>}
      <Upload
        label={wtxt.fontFile} accept={FONT_FILES} hint={wtxt.fontHint}
        onFile={async (file, uid) => onChange({ font: 'own', ...await uploadFont(file, uid) })}
      />
    </>
  )
}

function Words({ layer, level, onChange }: { layer: LayerOf<'text'>; level: CardLevel; onChange: (set: Partial<LayerOf<'text'>>) => void }) {
  return (
    <div className="flex flex-col gap-2">
      <textarea aria-label={wtxt.kinds.text} value={layer.text} maxLength={500} rows={3} onChange={(e) => onChange({ text: e.target.value })} className={inputCls} />
      <div className="flex flex-wrap gap-1">
        {Object.keys(WORDS).map((word) => (
          <button
            key={word} type="button" title={fill(`{${word}}`, level, '7K3F-9QXM-2B8D') || '–'}
            onClick={() => onChange({ text: `${layer.text}{${word}}`.slice(0, 500) })}
            className="font-mono text-xs px-1.5 py-0.5 rounded bg-neutral-800 text-neutral-300 hover:text-white"
          >
            {`{${word}}`}
          </button>
        ))}
      </div>
    </div>
  )
}

// Everything about the picked layer.
export default function LayerFields({ layer, layers, level, tab: wanted, onTab, onChange, children }: {
  layer: Layer
  layers: Layer[]
  level: CardLevel
  onChange: (set: Partial<Layer>, mark: string) => void
  tab: Tab | null // null: the first one
  onTab: (tab: Tab) => void
  children?: React.ReactNode // shown first among the settings of its place
}) {
  // The kinds share this code, so which fields belong to which kind is checked in ROWS above.
  const values = layer as unknown as Record<string, never>
  const set = (key: string, value: unknown) => onChange({ [key]: value } as Partial<Layer>, `${layer.id} ${key}`)
  const all = (part: object) => onChange(part as Partial<Layer>, `${layer.id} ${Object.keys(part).join()}`)
  const tabs = tabsOf(layer)
  const tab = wanted && tabs.includes(wanted) ? wanted : tabs[0]
  const apart = layer.kind === 'text'
  return (
    <div className="flex flex-col gap-3">
      <input
        aria-label="Sluoksnio pavadinimas" value={layer.name} placeholder={wtxt.kinds[layer.kind]} maxLength={60}
        onChange={(e) => set('name', e.target.value)} className={`${inputCls} py-1.5 font-semibold`}
      />
      <div role="tablist" aria-label={wtxt.settings} className="flex border-b border-neutral-800 -mx-4 px-2">
        {tabs.map((t) => (
          <button
            key={t} type="button" role="tab" aria-selected={t === tab} onClick={() => onTab(t)}
            className={`flex-1 px-1 pb-2 pt-1 text-xs font-medium border-b-2 -mb-px transition-colors ${t === tab ? 'border-violet-500 text-white' : 'border-transparent text-neutral-400 hover:text-white'}`}
          >
            {wtxt.tabs[t]}{t === 'effects' && layer.effects.length > 0 && <span className="text-violet-300"> {layer.effects.length}</span>}
          </button>
        ))}
      </div>
      {(tab === 'look' || tab === 'colours') && (
        <>
          {layer.kind === 'picture' && <Picture layer={layer} onChange={all} />}
          {layer.kind === 'text' && tab === 'look' && (
            <>
              <Words layer={layer} level={level} onChange={all} />
              <Font layer={layer} layers={layers} level={level} onChange={all} />
            </>
          )}
          {(ROWS[layer.kind] as { key: string; label: string; as: string; min: number; max: number; step?: number; options: [string, string][] }[]).filter((r) => !isIdle(layer, r.key) && (!apart || TEXT_COLOURS.includes(r.key) === (tab === 'colours'))).map((r) => {
            const value = values[r.key]
            const onValue = (v: unknown) => set(r.key, v)
            switch (r.as) {
              case 'heading': return <h3 key={r.key} className="text-white font-semibold text-sm not-first:mt-2">{r.label}</h3>
              case 'check': return <Check key={r.key} label={r.label} value={value} onChange={onValue} />
              case 'colour': return <Colour key={r.key} label={r.label} value={value} onChange={onValue} />
              case 'choice': return <Select key={r.key} label={r.label} value={value} options={r.options} onChange={onValue} />
              default: return <Num key={r.key} label={r.label} value={value} min={r.min} max={r.max} step={r.step} slider onChange={onValue} />
            }
          })}
          {(!apart || tab === 'colours') && (
            <>
              <h3 className="text-white font-semibold text-sm not-first:mt-2">{wtxt.mixing}</h3>
              <Num label={wtxt.clear} value={Math.round((1 - layer.opacity) * 100)} min={0} max={100} slider onChange={(v) => set('opacity', (100 - v) / 100)} />
              <Select label="Maišymas su tuo, kas po juo" value={layer.blend} options={Object.entries(BLEND_NAMES)} onChange={(v) => set('blend', v)} />
            </>
          )}
        </>
      )}
      {tab === 'shader' && layer.kind === 'shader' && <ShaderCode key={layer.id} code={layer.code} examples={EXAMPLES} drawn={{ layer, layers, level }} onChange={all} />}
      {tab === 'shader' && layer.kind === 'frame' && (layer.code.trim() ? (
        <>
          <ShaderCode key={layer.id} code={layer.code} examples={FRAME_EXAMPLES} drawn={{ layer, layers, level }} onChange={all} />
          <Button className="self-start" onClick={() => { if (FRAME_EXAMPLES.some((e) => e.code === layer.code) || confirm(wtxt.removeShaderConfirm)) all({ code: '' }) }}>{wtxt.removeShader}</Button>
        </>
      ) : (
        <>
          <p className="text-neutral-400 text-sm">{wtxt.addShaderHint}</p>
          <Button onClick={() => all({ code: FRAME_EXAMPLES[0].code })}>{wtxt.addShader}</Button>
        </>
      ))}
      {tab === 'place' && (
        <>
          {children}
          <div className="grid grid-cols-4 gap-2">
            {PLACE.map(([key, label, min, max]) => (
              <Num key={key} label={label} value={layer[key]} min={min} max={max} onChange={(v) => set(key, v)} />
            ))}
          </div>
          <Num label="Pasukimas, °" value={layer.turn} min={-180} max={180} slider onChange={(v) => set('turn', v)} />
          <Num label="Gylis (kiek slenka pasukus kortą)" value={layer.depth} min={-100} max={100} slider onChange={(v) => set('depth', v)} />
        </>
      )}
      {tab === 'effects' && <EffectFields layer={layer} onChange={(effects, mark) => onChange({ effects }, mark)} />}
    </div>
  )
}
