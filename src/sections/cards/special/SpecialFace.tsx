import { useRef } from 'react'
import { RARITIES, type CardId } from '../rules'
import { imagesOf, type CardLevel } from '../data'
import { usePicture } from '../usePicture'
import { CARD_H, CARD_W, hexOf, isRarity, LEVEL_PICTURE, RARITY, solidOf, type Coded, type Design, type Layer, type LayerOf } from './design'
import { useSpecial } from './designs'
import { useFont } from './fonts'
import { Alone, type ShaderPicture } from './shader'
import EffectLayer from './EffectLayer'
import ShaderLayer from './ShaderLayer'
import { calm, usePointerOver } from './moving'
import Picture from './Picture'
import Video from './Video'
import { STAR } from './stage'
import { fill, useNamed } from './words'
import './special.css'

const u = (n: number) => `calc(${n} * var(--u))`
const cssColour = (c: string) => (c === RARITY ? 'var(--rarity)'
  : isRarity(c) ? `color-mix(in srgb, var(--rarity) ${(solidOf(c) / 2.55).toFixed(1)}%, transparent)` : c)

function LevelPicture({ level, className, style }: { level: CardLevel; className: string; style?: React.CSSProperties }) {
  const { picture, events, ready } = usePicture(imagesOf(level))
  return picture
    ? <img src={picture} alt="" draggable={false} className={className} {...events} style={{ ...style, visibility: ready ? undefined : 'hidden' }} />
    : null
}

// The colours of a frame and what moves on them. Starts again from the `still` second whenever
// it stops or begins to move.
function Band({ layer, running, still }: { layer: LayerOf<'frame'>; running: boolean; still: number }) {
  const { effect } = layer
  const vars = {
    '--colour': cssColour(layer.colour), '--colour2': cssColour(layer.colour2), '--angle': `${layer.angle}deg`,
    animationDuration: `${layer.speed}s`, animationDelay: `${-still}s`, animationPlayState: running ? 'running' : 'paused',
  } as React.CSSProperties
  return (
    <div key={String(running)} className="sp-fill sp-band" data-effect={effect} style={vars}>
      {(effect === 'flow' || effect === 'light' || effect === 'rainbow') && <div className="sp-round" style={vars} />}
    </div>
  )
}

function Words({ layer, text }: { layer: LayerOf<'text'>; text: string }) {
  const { font } = useFont(layer)
  return (
    <div
      className="sp-text"
      style={{
        fontFamily: font, fontSize: u(layer.size), fontWeight: layer.weight, lineHeight: layer.line,
        fontStyle: layer.italic ? 'italic' : undefined, letterSpacing: u(layer.spacing), textAlign: layer.align, color: cssColour(layer.colour),
        // Twice as wide, because the inner half is covered by the letters.
        WebkitTextStroke: layer.outline ? `${u(layer.outline * 2)} ${cssColour(layer.outlineColour)}` : undefined,
        paintOrder: 'stroke fill',
        textShadow: layer.glow ? `0 0 ${u(layer.glow)} ${cssColour(layer.glowColour)}` : undefined,
      }}
    >
      {text}
    </div>
  )
}

const pictureOf = (l: LayerOf<'picture'>, level: CardLevel): ShaderPicture =>
  ({ addresses: l.src === LEVEL_PICTURE ? imagesOf(level) : [l.src], video: l.video })

function Contents({ layer, design, level, stars, copyId, seed, rarity, running }: {
  layer: Layer
  design: Design
  level: CardLevel
  stars: number
  copyId: string | undefined
  seed: number
  rarity: string
  running: boolean
}) {
  switch (layer.kind) {
    case 'picture': {
      const style = { objectFit: layer.fit, borderRadius: u(layer.round) }
      if (layer.src === LEVEL_PICTURE) return <LevelPicture level={level} className="sp-fill" style={style} />
      return layer.video
        ? <Video src={layer.src} running={running} still={design.still} style={style} poster={design.posters?.[layer.src]} instead={layer.w * layer.h > (CARD_W * CARD_H) / 2 && <LevelPicture level={level} className="sp-fill" style={style} />} />
        : <Picture src={layer.src} running={running} className="sp-fill" style={style} />
    }
    case 'text': return <Words layer={layer} text={fill(layer.text, level, copyId)} />
    case 'shape':
      return (
        <div
          className="sp-fill"
          style={{
            background: `linear-gradient(${layer.angle}deg, ${cssColour(layer.colour)}, ${cssColour(layer.colour2)})`,
            borderRadius: u(layer.round),
            border: layer.border ? `${u(layer.border)} solid ${cssColour(layer.borderColour)}` : undefined,
            backgroundOrigin: 'border-box',
          }}
        />
      )
    case 'stars':
      return (
        <div className="sp-stars" style={{ flexDirection: layer.across ? 'row' : 'column', gap: u(layer.gap), color: cssColour(layer.colour) }}>
          {Array.from({ length: stars }, (_, i) => (
            <svg key={i} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d={STAR} />
            </svg>
          ))}
        </div>
      )
    case 'frame': {
      const band = <Band layer={layer} running={running} still={design.still} />
      return (
        <div className="sp-fill" style={{ filter: layer.glow ? `drop-shadow(0 0 ${u(layer.glow)} ${cssColour(layer.glowColour)})` : undefined }}>
          <div className="sp-fill sp-ring" style={{ padding: u(layer.thick), borderRadius: u(layer.round) }}>
            {(layer.under || !layer.code.trim()) && band}
            {layer.code.trim() !== '' && shader(layer, !layer.under && band, {
              colours: [layer.colour, layer.colour2].map((c) => hexOf(c, rarity)) as [string, string],
              frame: [layer.thick / layer.w, layer.round / layer.w],
            })}
          </div>
        </div>
      )
    }
    case 'shader': {
      // Without its shader the card would be empty if the picture is only shown through it.
      const hidden = design.layers.find((l) => l.id === layer.picture && l.kind === 'picture' && l.hidden)
      return shader(layer, hidden && <Contents {...{ design, level, stars, copyId, seed, rarity, running }} layer={hidden} />)
    }
  }

  function shader(layer: Coded, fallback: React.ReactNode, frame?: Pick<React.ComponentProps<typeof ShaderLayer>, 'colours' | 'frame'>) {
    const pictures = [layer.picture, layer.picture2].map((id): ShaderPicture | null => {
      const found = design.layers.find((l) => l.id === id)
      if (found?.kind !== 'picture') return null
      return pictureOf(found, level)
    })
    return (
      <ShaderLayer
        key={JSON.stringify(pictures)} code={layer.code} pictures={pictures} running={running} still={design.still} seed={seed} rarity={rarity} place={[layer.w, layer.h]}
        fallback={fallback} {...frame}
      />
    )
  }
}

// The front of a special card: the layers its maker put together, from the bottom to the
// top. It moves while the pointer is on the card, or always when it is `playing`.
export default function SpecialFace({ card, copyId, level, design: given, playing, still }: {
  card: CardId
  copyId: string | undefined
  level: CardLevel
  design?: Design // not the saved one: in the workshop
  playing?: boolean
  still?: boolean
}) {
  const saved = useSpecial(given ? null : level)
  const design = given ?? saved
  const named = useNamed(level, design?.layers.map((l) => (l.kind === 'text' ? l.text : '')) ?? [])
  const ref = useRef<HTMLDivElement>(null)
  const over = usePointerOver(ref)
  const running = !still && !calm.matches && !!(playing || over)
  const rank = RARITIES.findIndex((r) => r.id === card.rarity)
  const rarity = RARITIES[rank]?.color ?? '#ffffff'
  const seed = level.levelId % 1000
  const contents = (l: Layer) => design && <Contents layer={l} {...{ design, level: named, copyId, seed, rarity, running }} stars={rank + 1} />

  return (
    <Alone value={!!playing}><div ref={ref} className="sp" data-bare={design && !design.frame ? '' : undefined} style={{ background: design ? cssColour(design.background) : undefined }}>
      {!design && <LevelPicture level={level} className="sp-fill" style={{ objectFit: 'cover' }} />}
      {design?.layers.map((l) => !l.hidden && (
        <div
          key={l.id}
          data-layer={l.id} // the editor finds it by this
          className="sp-layer"
          style={{
            left: u(l.x), top: u(l.y), width: u(l.w), height: u(l.h), opacity: l.opacity,
            mixBlendMode: l.blend === 'normal' ? undefined : l.blend,
            transform: [
              l.depth && `translate(calc((0.5 - var(--x)) * ${l.depth} * var(--u)), calc((0.5 - var(--y)) * ${l.depth} * var(--u)))`,
              l.turn && `rotate(${l.turn}deg)`,
            ].filter(Boolean).join(' ') || undefined,
          }}
        >
          {l.effects.length === 0 ? contents(l) : (
            <EffectLayer
              layer={l} text={l.kind === 'text' ? fill(l.text, named, copyId) : ''} picture={l.kind === 'picture' ? pictureOf(l, level) : null}
              stars={rank + 1} running={running} still={design.still} seed={seed} rarity={rarity}
            >
              {contents(l)}
            </EffectLayer>
          )}
        </div>
      ))}
    </div></Alone>
  )
}
