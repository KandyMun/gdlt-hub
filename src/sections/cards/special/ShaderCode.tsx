import { useEffect, useMemo, useRef, useState } from 'react'
import { imagesOf, type CardLevel } from '../data'
import { Select, inputCls } from '../ui'
import { CARD_H, CARD_W, CODE_MAX, LEVEL_PICTURE, type Coded, type Layer, type LayerOf } from './design'
import type { Example } from './examples'
import { check, forget, measure, openSource, type ShaderPicture } from './shader'
import { EFFECT_HELP, SHADER_HELP, wtxt } from './text'

const HEAVY = 10 // ms for one frame of a whole card, on the maker's own device

// What an effect is timed on, in place of a layer.
function sheet() {
  const canvas = document.createElement('canvas')
  canvas.width = CARD_W
  canvas.height = CARD_H
  canvas.getContext('2d')?.fillRect(CARD_W / 4, CARD_H / 4, CARD_W / 2, CARD_H / 2)
  return canvas
}

// The code of a shader layer, a frame or an effect, checked while it is typed.
export default function ShaderCode({ code, examples, drawn, onChange }: {
  code: string
  examples: Example[]
  drawn?: { layer: Coded; layers: Layer[]; level: CardLevel } // not for an effect: it can't use other pictures
  onChange: (set: Partial<LayerOf<'shader'>>) => void
}) {
  const layer = drawn?.layer
  const band = layer?.kind === 'frame' ? `${layer.thick / layer.w} ${layer.round / layer.w}` : ''
  const isEffect = !drawn
  const numbers = useRef<HTMLDivElement>(null)
  const [settled, setSettled] = useState(code) // checked only when typing stops
  const [speed, setSpeed] = useState<{ code: string; ms: number | null }>()
  const [refused, setRefused] = useState('') // the picture that can't be used
  useEffect(() => {
    const timer = setTimeout(() => setSettled(code), 350)
    return () => clearTimeout(timer)
  }, [code])
  const problems = useMemo(() => (settled.trim() ? check(settled) : []), [settled])
  const works = problems?.length === 0 && !!settled.trim()

  const pictures = (drawn?.layers ?? []).filter((l) => l.kind === 'picture')
  const picture = pictures.find((l) => l.id === layer?.picture)
  // As text, so that it only changes when the picture does.
  const wanted = picture && drawn ? JSON.stringify({ addresses: picture.src === LEVEL_PICTURE ? imagesOf(drawn.level) : [picture.src], video: picture.video }) : ''

  // How heavy it is, once it works.
  useEffect(() => {
    if (!works) return
    const painting = { code: settled, time: 1, pointer: [0.4, 0.4] as [number, number], hover: 1, seed: 1, rarity: [1, 1, 1] as [number, number, number],
      frame: band ? band.split(' ').map(Number) as [number, number] : undefined }
    if (!wanted) {
      const timer = setTimeout(() => {
        const under = isEffect ? sheet() : null
        setSpeed({ code: settled, ms: measure({ ...painting, pictures: [under] }, CARD_W, CARD_H) })
        if (under) forget(under)
      })
      return () => clearTimeout(timer)
    }
    let done = false
    const source = openSource(JSON.parse(wanted) as ShaderPicture, () => {
      if (done) return
      done = true
      setRefused('')
      setSpeed({ code: settled, ms: measure({ ...painting, pictures: [source, source] }, CARD_W, CARD_H) })
      forget(source)
    }, () => { if (!done) setRefused(wanted) })
    return () => { done = true; forget(source); source.removeAttribute('src') }
  }, [works, settled, wanted, band, isEffect])

  function useExample(name: string) {
    const example = examples.find((e) => e.name === name)
    if (!example) return
    const own = code.trim() && !examples.some((e) => e.code === code)
    if (own && !confirm(wtxt.exampleReplace)) return
    onChange({
      code: example.code,
      ...(layer?.kind === 'shader' ? { blend: example.blend ?? 'normal' } : {}),
      ...(example.picture && !picture && pictures[0] ? { picture: pictures[0].id } : {}),
    })
  }
  function onKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key !== 'Tab' || e.shiftKey) return // Shift+Tab still leaves the field
    e.preventDefault()
    const { selectionStart: from, selectionEnd: to } = e.currentTarget
    e.currentTarget.setRangeText('  ', from, to, 'end')
    onChange({ code: e.currentTarget.value })
  }

  const options: [string, string][] = [['', wtxt.noPicture], ...pictures.map((l): [string, string] => [l.id, l.name || wtxt.kinds.picture])]
  const broken = new Set(problems?.map((p) => p.line))
  const ms = speed && speed.code === settled ? speed.ms : null
  return (
    <div className="flex flex-col gap-3">
      {layer && <div className="grid grid-cols-2 gap-2">
        <Select label={wtxt.picture1} value={layer.picture} options={options} onChange={(v) => onChange({ picture: v })} />
        <Select label={wtxt.picture2} value={layer.picture2} options={options} onChange={(v) => onChange({ picture2: v })} />
      </div>}
      {layer && <p className="text-neutral-500 text-xs -mt-1">{wtxt.pictureHint}</p>}
      <Select label={wtxt.examples} value={examples.find((e) => e.code === code)?.name ?? ''} options={[['', '–'], ...examples.map((e): [string, string] => [e.name, e.name])]} onChange={useExample} />
      <div>
        <p className="text-xs text-neutral-400 mb-1">{wtxt.code}</p>
        <div className="flex rounded-lg bg-neutral-950 border border-neutral-800 focus-within:border-violet-500 font-mono text-xs leading-5 overflow-hidden">
          <div ref={numbers} aria-hidden="true" className="h-80 overflow-hidden py-2 pl-2 pr-2 text-right text-neutral-600 select-none">
            {code.split('\n').map((_, i) => <div key={i} className={broken.has(i + 1) ? 'text-red-400 font-bold' : ''}>{i + 1}</div>)}
            <div className="h-10" />
          </div>
          <textarea
            aria-label={wtxt.code} value={code} maxLength={CODE_MAX} spellCheck={false} wrap="off" autoCapitalize="off" autoComplete="off"
            onChange={(e) => onChange({ code: e.target.value })}
            onKeyDown={onKeyDown}
            onScroll={(e) => { if (numbers.current) numbers.current.scrollTop = e.currentTarget.scrollTop }}
            className="flex-1 min-w-0 h-80 resize-none bg-transparent py-2 pr-2 text-neutral-200 outline-none scheme-dark"
          />
        </div>
      </div>
      <div className="text-xs" role="status">
        {problems === null ? <p className="text-amber-300">{wtxt.cantCheck}</p>
          : problems.length > 0 ? (
            <div className="text-red-400 flex flex-col gap-1">
              <p className="font-semibold">{wtxt.problems(problems.length)}</p>
              {problems.slice(0, 6).map((p, i) => <p key={i} className="font-mono">{wtxt.problem(p)}</p>)}
            </div>
          ) : works && (
            <p className={ms !== null && ms > HEAVY ? 'text-amber-300' : 'text-emerald-400'}>
              {wtxt.works} {ms !== null && wtxt.speed(ms.toLocaleString('lt-LT', { maximumFractionDigits: 1 }))} {ms !== null && ms > HEAVY && wtxt.heavy}
            </p>
          )}
        {refused !== '' && refused === wanted && <p className="text-amber-300 mt-1">{wtxt.pictureRefused}</p>}
      </div>
      <details className="text-xs text-neutral-400">
        <summary className="cursor-pointer hover:text-white">{wtxt.help}</summary>
        <dl className={`${inputCls} mt-2 flex flex-col gap-1.5 text-xs`}>
          {(isEffect ? EFFECT_HELP : SHADER_HELP).map(([name, meaning]) => (
            <div key={name}><dt className="inline font-mono text-violet-300">{name}</dt><dd className="inline text-neutral-300">: {meaning}</dd></div>
          ))}
        </dl>
      </details>
    </div>
  )
}
