import { useId, useState } from 'react'
import { CARD_TYPES, RARITIES } from '../rules'
import { TYPE_COLOURS } from '../effects'
import { txt } from '../text'
import { percent, type PackOdds } from './odds'

// Half a ring that shows how the rarities are shared out. The card types lie over its
// left end as a piece of their own, because any card can have one, whatever its rarity.
// The middle tells the chance of a good card, or about what is pointed at. The types
// light up together, and turn see-through when a rarity is pointed at, so that all of
// its share is in sight.

const R = 196 // outer radius, in a picture 400 wide
const THICKNESS = 40
const SMALLEST = 4.5 // degrees every rarity gets at least, so rare ones can be pointed at
const HAIRLINE = 1 // degrees every type gets at least, just enough to be seen

const GOOD = 'epic' // the middle shows the chance of this rarity or a better one
const TYPES = 'types' // what is chosen when any of the types is pointed at

const point = (radius: number, degrees: number) => {
  const a = (degrees * Math.PI) / 180
  return `${(200 - radius * Math.cos(a)).toFixed(2)} ${(200 - radius * Math.sin(a)).toFixed(2)}`
}
// `more`: how much wider than the ring, on both sides
const arc = (from: number, to: number, more = 0) => {
  const out = R + more
  const inner = R - THICKNESS - more
  return `M${point(out, from)}A${out} ${out} 0 0 1 ${point(out, to)}`
    + `L${point(inner, to)}A${inner} ${inner} 0 0 0 ${point(inner, from)}Z`
}

interface Part { id: string; name: string; chance: number; fill: string }

// Lays parts of the given sizes (degrees) one after another from the left.
function lay(parts: Part[], sizeOf: (p: Part) => number) {
  const sizes = parts.map(sizeOf)
  return parts.map((p, i) => {
    const from = sizes.slice(0, i).reduce((sum, s) => sum + s, 0)
    return { ...p, from, to: from + sizes[i] }
  })
}

export default function OddsGauge({ odds, packSize }: { odds: PackOdds; packSize: number }) {
  const [chosen, setChosen] = useState<string>()
  const pattern = useId()

  const types = CARD_TYPES.filter((t) => odds.types[t.id] > 0)
  // 1 % is as long on every type: 1.8 degrees, a hundredth of the ring.
  const typeParts = lay(types.map((t) => (
    { id: t.id, name: t.name, chance: odds.types[t.id], fill: `url(#${pattern}${t.id})` }
  )).reverse(), (p) => Math.max(HAIRLINE, p.chance * 180))
  const drawn = RARITIES.filter((r) => odds.rarities[r.id] > 0)
    .map((r) => ({ id: r.id, name: r.name, chance: odds.rarities[r.id], fill: r.color }))
  const rarities = lay(drawn, (p) => SMALLEST + p.chance * (180 - drawn.length * SMALLEST))
  const rarity = rarities.find((p) => p.id === chosen)
  const goodAt = RARITIES.findIndex((r) => r.id === GOOD)
  const good = RARITIES.slice(goodAt)
  const title = rarity?.name ?? (chosen ? txt.withType : `≥ ${good[0].name}`)
  const shown = percent(rarity?.chance
    ?? (chosen ? odds.anyType : good.reduce((sum, r) => sum + odds.rarities[r.id], 0)))

  const spoken = `${txt.odds}: ${[...rarities, ...typeParts].map((p) => `${p.name} ${percent(p.chance)}`).join(', ')}`

  return (
    <div
      className="relative w-full max-w-80 select-none"
      onPointerLeave={(e) => { if (e.pointerType === 'mouse') setChosen(undefined) }}
    >
      <svg viewBox="0 0 400 204" role="img" aria-label={spoken} className="block w-full drop-shadow-xl">
        <defs>
          {types.map(({ id }) => {
            const colours = TYPE_COLOURS[id] ?? ['#d4d4d8', '#52525b']
            return (
              <pattern
                key={id} id={pattern + id} patternUnits="userSpaceOnUse"
                width={colours.length * 6} height="10" patternTransform="rotate(40)"
              >
                {colours.map((c, i) => <rect key={c} x={i * 6} width="6.5" height="10" fill={c} />)}
              </pattern>
            )
          })}
        </defs>
        <path d="M0 204V200A200 200 0 0 1 400 200V204Z" className="fill-neutral-950" />
        {rarities.map((p) => (
          <path
            key={p.id}
            d={arc(p.from, p.to)}
            fill={p.fill}
            strokeWidth="3"
            className="stroke-neutral-950 transition-opacity cursor-pointer"
            opacity={!chosen ? 0.9 : chosen === p.id ? 1 : 0.35}
            onPointerEnter={() => setChosen(p.id)}
          />
        ))}
        {types.length > 0 && (
          <g className="cursor-pointer" onPointerEnter={() => setChosen(TYPES)}>
            {/* Something to point at, even when all types are rare. */}
            <path d={arc(0, Math.max(2 * SMALLEST, typeParts[typeParts.length - 1].to), 3)} fill="transparent" />
            {typeParts.map((p) => (
              <path
                key={p.id}
                d={arc(p.from, p.to, 3)}
                fill={p.fill}
                strokeWidth="2"
                className="stroke-neutral-950 transition-opacity"
                opacity={!chosen || chosen === TYPES ? 1 : 0.25}
              />
            ))}
          </g>
        )}
      </svg>
      <div className="absolute inset-x-[16%] top-[20%] bottom-0 flex flex-col justify-center text-center pointer-events-none">
        <div className="text-neutral-400 text-[0.65rem] font-bold uppercase tracking-wide">
          {title}
          {!chosen && (
            // As many stars as on a card of this rarity.
            <span aria-hidden="true" className="ml-1.5 tracking-normal" style={{ color: good[0].color }}>{'★'.repeat(goodAt + 1)}</span>
          )}
          {rarity && <span className="inline-block size-2.5 rounded-full ml-2" style={{ background: rarity.fill }} />}
        </div>
        {/* Long numbers are smaller, so that they fit in the ring. */}
        <div className={`text-white font-extrabold tabular-nums whitespace-nowrap flex items-center justify-center h-11 ${
          shown.length > 7 ? 'text-2xl' : chosen ? 'text-4xl' : 'text-[2.6rem]'
        }`}
        >
          {shown}
        </div>
        <div className="text-neutral-400 text-[0.65rem] font-medium leading-snug">
          {rarity && txt.inPack(percent(1 - (1 - rarity.chance) ** packSize))}
          {chosen === TYPES && (
            <ul className="flex flex-wrap justify-center gap-x-2">
              {types.map((t) => (
                <li key={t.id} className="whitespace-nowrap">
                  <svg viewBox="0 0 24 24" aria-hidden="true" className="inline size-2 mr-1 align-baseline">
                    <circle cx="12" cy="12" r="12" fill={`url(#${pattern}${t.id})`} />
                  </svg>
                  {t.name} <span className="text-white">{percent(odds.types[t.id])}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  )
}
