import { useMemo, useState } from 'react'
import { RARITIES, parseCardKey } from '../rules'
import { typeNames, usePlayer, useStacks, type CardLevel } from '../data'
import { SignedTag } from '../Marks'
import { txt } from '../text'

const SHOWN = 5

const rank = (rarity: string) => RARITIES.findIndex((r) => r.id === rarity)

// The last cards this player drew from packs, each with a dot in the colour of its
// rarity. While `paused` the list stays as it was, so that it doesn't give away the
// cards of a pack that is being opened.
export default function RecentPulls({ uid, levels, paused }: {
  uid: string
  levels: Map<number, CardLevel>
  paused: boolean
}) {
  const { player, loaded: known } = usePlayer(uid)
  const recent = player?.recent
  // Missing until the player's next pack: then they are found among all the player's cards.
  const { stacks, loaded } = useStacks(player && !recent ? uid : undefined)
  const latest = useMemo(
    () => recent ? recent.flatMap(({ key, id, signed }) => {
      const card = parseCardKey(key)
      return card ? [{ id, signed, card }] : []
    }) : stacks
      // A card received in a trade came to this player later than it was drawn.
      .flatMap((s) => s.copies.filter((c) => c.at === c.drawnAt).map((c) => ({ ...c, card: s })))
      .sort((a, b) => b.drawnAt - a.drawnAt || rank(b.card.rarity) - rank(a.card.rarity))
      .slice(0, SHOWN),
    [recent, stacks],
  )
  const [shown, setShown] = useState(latest)
  if (!paused && shown !== latest) setShown(latest)

  return (
    <section className="w-full rounded-2xl border border-neutral-800 px-4 pt-4 pb-2">
      <h2 className="text-neutral-400 text-xs font-bold uppercase tracking-wider">{txt.recent}</h2>
      {known && loaded && shown.length === 0 && <p className="text-neutral-500 text-sm mt-2">{txt.recentNone}</p>}
      <ul className="mt-2 flex flex-col">
        {shown.map(({ id, card, signed }) => {
          const level = levels.get(card.levelId)
          const rarity = RARITIES.find((r) => r.id === card.rarity)
          return (
            <li key={id} className="flex items-center gap-3 py-2 border-t border-neutral-800/70 text-sm">
              <span
                role="img"
                aria-label={rarity?.name}
                title={rarity?.name}
                className="size-3 shrink-0 rounded-full"
                style={{ background: rarity?.color }}
              />
              <span className="text-white font-medium truncate">{level?.name ?? card.levelId}</span>
              {level && <SignedTag signed={signed} level={level} className="text-xs" />}
              <span className="ml-auto text-neutral-400 text-xs text-right">{typeNames(card.types)}</span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
