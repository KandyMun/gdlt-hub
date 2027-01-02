import { useEffect, useMemo, useRef, useState } from 'react'
import type { CardLevel } from '../data'
import { RARITIES } from '../rules'
import { Button, panelCls } from '../ui'
import CardView from '../CardView'
import Align, { CARD } from './Align'
import Arrange from './Arrange'
import { boxOf, CARD_BOX, lineUp, type Way } from './lines'
import { Check, Colour, Num } from './controls'
import { codesOf, newLayer, readDesign, type Design, type Layer, type LayerKind, type LayerOf, withCodes } from './design'
import { namesWait, saveDesign, shownDesign, type SavedSpecial } from './designs'
import { useHistory } from './history'
import LayerFields, { type Tab } from './LayerFields'
import LayerList from './LayerList'
import AuraField from './AuraField'
import { check } from './shader'
import { filmHasSound } from './clips'
import ShowField, { PlayShow, ShowSound } from './ShowField'
import SoundField from './SoundField'
import { wtxt } from './text'
import TitleField from './TitleField'
import { mergeDesign, readOwnDesign, useTogether } from './together'

const newId = () => Math.random().toString(36).slice(2, 10)
const asText = (d: Design) => JSON.stringify(readDesign(d))

// ─── What this browser remembers ─────────────────────────────────────────────

// Unsaved changes, in case the page is closed. `base` is the saved version they were made to, and
// `from` is what it was like, as somebody else may have changed it since.
const keptKey = (id: string) => `card-design ${id}`
function readKept(saved: SavedSpecial): Design | null {
  try {
    const { base, from, design } = JSON.parse(localStorage.getItem(keptKey(saved.id)) ?? '') as { base: number; from?: unknown; design: unknown }
    const [old, mine] = [readDesign(from), readDesign(design)]
    const kept = base === saved.updatedAt ? mine : old && mine && mergeDesign(old, saved.design, mine)
    return kept && asText(kept) !== asText(saved.design) ? kept : null
  } catch {
    return null
  }
}
function keep(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, value)
  } catch { /* private browsing: works without it */ }
}

// Set while a new shader runs its first moments. If it is still there when the page opens,
// that shader may have frozen the browser, so shaders start switched off.
const trialKey = (id: string) => `card-shader-trial ${id}`
const TRIAL = 2500 // ms

// Whether this browser may run the shaders of somebody who added this member to their design.
const trustKey = (id: string) => `card-shaders-of-others ${id}`

// The code of each shader that was last seen working, by its name (codesOf).
type Working = Record<string, string>
const workingOf = (layers: Layer[], before: Working): Working =>
  Object.fromEntries(layers.flatMap(codesOf).flatMap(([name, now]) => {
    const code = now.trim() && check(now)?.length === 0 ? now : before[name]
    return code ? [[name, code]] : []
  }))

// ─── The editor ──────────────────────────────────────────────────────────────

// Where the maker of a special card puts it together: the layers, the card itself, and the
// settings of the picked layer.
export default function DesignEditor({ saved, level, rarity, own }: {
  saved: SavedSpecial
  level: CardLevel
  rarity: string // the card is shown with this one
  own: boolean // not one they were added to
}) {
  const [kept] = useState(() => readKept(saved))
  const history = useHistory(kept ?? saved.design)
  const design = history.now
  const [restored, setRestored] = useState(!!kept)
  const [picked, setPicked] = useState<string | null>(null)
  const [settings, setSettings] = useState<Tab | null>(null) // stays when another layer is picked
  const [arranging, setArranging] = useState(true)
  const [effects, setEffects] = useState<keyof typeof wtxt.effectsWays>('play') // only here, not on the card
  const [alignTo, setAlignTo] = useState(CARD) // stays when another layer is picked
  const preview = useRef<HTMLDivElement>(null)
  const { base, dirty, dropped, busy, error, setError, save } = useTogether({
    saved, theirs: saved.design, now: design, read: readOwnDesign, merge: mergeDesign, rebase: history.rebase, hold: restored,
    send: (value, submit, base) => saveDesign({ id: saved.id, levelId: saved.levelId, design: value, submit, base }).then((done) => { setRestored(false); return done }),
  })
  const [foreign, setForeign] = useState(() => !own && localStorage.getItem(trustKey(saved.id)) === null)
  const [off, setOff] = useState(() => foreign || localStorage.getItem(trialKey(saved.id)) !== null)
  const [working, setWorking] = useState<Working>(() => (off ? {} : workingOf(design.layers, {})))

  const layer = design.layers.find((l) => l.id === picked)
  const { undo, redo } = history

  // The layers without a shader's mistakes, and with lighter videos: the preview keeps the last code that worked.
  const codes = JSON.stringify(design.layers.map(codesOf))
  useEffect(() => {
    if (off) return
    const timer = setTimeout(() => setWorking((w) => {
      const now = workingOf(design.layers, w)
      return JSON.stringify(now) === JSON.stringify(w) ? w : now
    }), 350)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when a code changes
  }, [codes, off])
  const shown = useMemo((): Design => shownDesign(saved, {
    ...design, layers: design.layers.map((l) => withCodes(effects === 'hide' ? { ...l, effects: [] } : l, (name) => (off ? '' : working[name] ?? ''))),
  }), [saved, design, working, off, effects])

  useEffect(() => {
    if (off || Object.keys(working).length === 0) return
    const key = trialKey(saved.id)
    keep(key, '1')
    const timer = setTimeout(() => keep(key, null), TRIAL)
    return () => { clearTimeout(timer); keep(key, null) }
  }, [working, off, saved.id])

  useEffect(() => {
    const timer = setTimeout(() => keep(keptKey(saved.id), dirty ? JSON.stringify({ base: base.at, from: base.value, design }) : null), 400)
    return () => clearTimeout(timer)
  }, [design, dirty, saved.id, base])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // A text being typed has an undo of its own.
      if (!(e.ctrlKey || e.metaKey) || (e.target as HTMLElement).matches?.('textarea, input:not([type=range]):not([type=checkbox]):not([type=color])')) return
      const key = e.key.toLowerCase()
      const go = key === 'z' ? (e.shiftKey ? redo : undo) : key === 'y' ? redo : undefined
      if (go) { e.preventDefault(); go() }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [undo, redo])

  const setCard = (set: Partial<Design>) => history.change((d) => ({ ...d, ...set }), Object.keys(set).join())
  const setLayers = (to: (layers: Layer[]) => Layer[]) => history.change((d) => ({ ...d, layers: to(d.layers) }))
  const setLayer = (id: string, set: Partial<Layer>, mark: string) =>
    history.change((d) => ({ ...d, layers: d.layers.map((l) => (l.id === id ? { ...l, ...set } as Layer : l)) }), mark)

  function add(kind: LayerKind) {
    setSettings(null)
    const id = newId()
    const small = { picture: {}, text: { x: 40, y: 400, w: 580, h: 60 }, shape: { x: 130, y: 260, w: 400, h: 400, colour: '#7c3aed', colour2: '#ff5fa2' }, stars: { x: 200, y: 830, w: 260, h: 36 }, frame: {}, shader: {} }[kind]
    if (kind === 'frame') {
      // On top of everything, in place of the frame of the rarity.
      history.change((d) => ({ ...d, frame: false, layers: [...d.layers, newLayer(kind, id)] }))
      return setPicked(id)
    }
    setLayers((all) => {
      // Over the picked layer. Otherwise on top, but what covers the whole card only over the pictures.
      const under = picked ? all.findIndex((l) => l.id === picked)
        : kind === 'picture' || kind === 'shader' ? all.findLastIndex((l) => l.kind === 'picture' || l.kind === 'shader') : all.length - 1
      return all.toSpliced(under + 1, 0, newLayer(kind, id, small as Partial<LayerOf<typeof kind>>))
    })
    setPicked(id)
  }
  function copy(id: string) {
    const copyId = newId()
    setLayers((all) => all.flatMap((l) => (l.id === id ? [l, { ...l, id: copyId, x: l.x + 20, y: l.y + 20 }] : [l])))
    setPicked(copyId)
  }
  function move(id: string, by: 1 | -1) {
    setLayers((all) => {
      const from = all.findIndex((l) => l.id === id)
      const to = from + by
      if (from < 0 || to < 0 || to >= all.length) return all
      const next = [...all]
      ;[next[from], next[to]] = [next[to], next[from]]
      return next
    })
  }

  const others = design.layers.filter((l) => !l.hidden && l.id !== picked)
  const target = others.find((l) => l.id === alignTo)
  const seen = (l: Layer) => boxOf(l, preview.current)
  function align(ways: Way[]) {
    if (!layer) return
    const [box, to] = [seen(layer), target ? seen(target) : CARD_BOX]
    setLayer(layer.id, Object.assign({}, ...ways.map((way) => lineUp(layer, box, to, way))), '')
  }

  const broken = design.layers.some((l) => !l.hidden && codesOf(l).some(([, code]) => check(code)?.length !== 0))
  const renamed = saved.status === 'approved' && namesWait(saved, level)

  const tab = (on: boolean) => `px-3 py-1.5 rounded-lg text-sm font-medium ${on ? 'bg-violet-600 text-white' : 'text-neutral-400 hover:text-white'}`
  return (
    <div className="flex flex-col gap-4" style={{ '--rarity': RARITIES.find((r) => r.id === rarity)?.color } as React.CSSProperties}>
      <div className={`${panelCls} flex flex-wrap items-center gap-2`}>
        <Button disabled={!undo} onClick={undo}>↶ {wtxt.undo}</Button>
        <Button disabled={!redo} onClick={redo}>↷ {wtxt.redo}</Button>
        <span className={`text-sm ml-auto ${dirty ? 'text-amber-300' : 'text-neutral-500'}`}>{dirty ? wtxt.unsaved : wtxt.saved}</span>
        <Button look="good" disabled={busy || !dirty} onClick={() => save()}>{busy ? wtxt.saving : wtxt.save}</Button>
        <Button look="main" disabled={busy || (!dirty && !renamed && (saved.status === 'submitted' || saved.status === 'approved'))} onClick={() => (broken ? setError(wtxt.submitBroken) : save(true))}>{wtxt.submit}</Button>
        {error && (broken || error !== wtxt.submitBroken) && <p className="w-full text-red-400 text-sm">{error}</p>}
      </div>
      {dropped && <p className="text-amber-300 text-sm" role="status">{wtxt.dropped}</p>}
      {restored && (
        <p className="text-amber-300 text-sm">
          {wtxt.restored}{' '}
          <button type="button" className="underline hover:text-white" onClick={() => { history.change(() => saved.design); setRestored(false) }}>{wtxt.discard}</button>
        </p>
      )}
      {off && (!foreign || design.layers.some((l) => codesOf(l).length > 0)) && (
        <p className="text-amber-300 text-sm">
          {foreign ? wtxt.shadersForeign : wtxt.shadersOff}{' '}
          <button type="button" className="underline hover:text-white" onClick={() => { keep(trustKey(saved.id), '1'); setForeign(false); setOff(false); setWorking(workingOf(design.layers, {})) }}>{wtxt.shadersOn}</button>
        </p>
      )}

      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 items-start lg:grid-cols-[15rem_minmax(0,1fr)_22rem] xl:grid-cols-[15rem_minmax(0,1fr)_28rem]">
        <div className="order-2 lg:order-none flex flex-col gap-4">
          <LayerList
            layers={design.layers} picked={picked} onPick={setPicked} onAdd={add} onMove={move} onCopy={copy}
            onHide={(id, hidden) => setLayer(id, { hidden }, '')}
            onRemove={(id) => { setLayers((all) => all.filter((l) => l.id !== id)); setPicked(null) }}
          />
        </div>

        <section className="flex flex-col items-center gap-3 lg:sticky lg:top-20">
          <div className="flex gap-1 rounded-xl bg-neutral-900 p-1">
            <button type="button" aria-pressed={arranging} className={tab(arranging)} onClick={() => setArranging(true)}>{wtxt.arrange}</button>
            <button type="button" aria-pressed={!arranging} className={tab(!arranging)} onClick={() => setArranging(false)}>{wtxt.look}</button>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-1 text-sm text-neutral-400">
            <span className="mr-1">{wtxt.effectsShown}:</span>
            {(Object.keys(wtxt.effectsWays) as (typeof effects)[]).map((way) => (
              <button key={way} type="button" aria-pressed={effects === way} className={tab(effects === way)} onClick={() => setEffects(way)}>{wtxt.effectsWays[way]}</button>
            ))}
          </div>
          <p className="text-neutral-200 text-sm font-medium">{wtxt.cardSize}</p>
          <div ref={preview} className="relative" style={{ width: 'min(100%, 30rem, calc((100dvh - 27rem) * 660 / 924))', minWidth: 'min(100%, 16rem)' }}>
            <CardView card={{ levelId: level.levelId, rarity, types: ['special'] }} copyId="7K3F-9QXM-2B8D" level={level} design={shown} playing paused={effects === 'stop'} />
            {arranging && (
              <Arrange layers={design.layers} picked={layer} boxOf={seen} onPick={setPicked} onPlace={(id, place, mark) => setLayer(id, place, mark)} />
            )}
          </div>
          <p className="text-neutral-500 text-xs text-center max-w-md">{wtxt.cardSizeHint}</p>
          <p className="text-neutral-500 text-xs text-center max-w-md">{arranging ? wtxt.arrangeHint : wtxt.lookHint}</p>
        </section>

        <section className={`${panelCls} order-3 lg:order-none`}>
          {layer ? (
            <LayerFields key={layer.id} layer={layer} layers={design.layers} level={level} tab={settings} onTab={setSettings} onChange={(set, mark) => setLayer(layer.id, set, mark)}>
              <Align others={others} to={target ? alignTo : CARD} onTo={setAlignTo} onAlign={align} />
            </LayerFields>
          ) : (
            <div className="flex flex-col gap-3">
              <h2 className="text-white font-semibold text-sm">{wtxt.card}</h2>
              <Colour label={wtxt.background} value={design.background} onChange={(background) => setCard({ background })} />
              <Check label={wtxt.frame} value={design.frame} onChange={(frame) => setCard({ frame })} />
              <Num label={wtxt.still} value={design.still} min={0} max={30} step={0.1} slider onChange={(still) => setCard({ still })} />
              <p className="text-neutral-500 text-xs">{wtxt.stillHint}</p>
              <ShowField show={design.show} shown={shown.show} track={!!design.sound} onChange={(to, mark) => history.change((d) => ({ ...d, show: to(d.show) }), mark)} />
              {design.show && filmHasSound(design.show) && (
                <ShowSound show={design.show} onChange={(set, mark) => history.change((d) => ({ ...d, show: d.show && { ...d.show, ...set } }), mark)} />
              )}
              {!(design.show?.heard && filmHasSound(design.show)) && <SoundField sound={design.sound} hint={wtxt.soundSpecial} onChange={(sound) => setCard({ sound })} />}
              <AuraField design={shown} level={level} rarity={rarity} onChange={(set, mark) => history.change((d) => ({ ...d, aura: { ...d.aura, ...set } }), mark)} />
              <TitleField title={design.title} rarity={rarity} onChange={(set, mark) => history.change((d) => ({ ...d, title: { ...d.title, ...set } }), mark)} />
              <PlayShow design={shown} level={level} rarity={rarity} />
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
