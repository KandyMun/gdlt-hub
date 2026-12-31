import { useMemo, useState, type ComponentProps } from 'react'
import { cardPoints } from './rules'
import { asShown, poolOf, shownCopy, useCardLevels, useCardSettings, useStacks, type Stack } from './data'
import { txt } from './text'
import CardView from './CardView'
import CardDialog from './CardDialog'

// A favorite up close. Its window shows which versions of the level are owned, so the whole
// collection is needed; until it loads, only the card itself counts.
function OpenedCard({ uid, card, ...rest }: { uid: string; card: Stack } & Pick<ComponentProps<typeof CardDialog>, 'mine' | 'level' | 'pool' | 'settings' | 'onClose'>) {
  const { stacks, loaded } = useStacks(uid)
  return (
    <CardDialog
      first={card} stacks={loaded ? stacks.filter((s) => s.levelId === card.levelId) : [card]}
      ownerUid={undefined} deleteFrom={undefined} {...rest}
    />
  )
}

// The favorite cards on somebody's profile, the most valuable first. A visitor sees
// nothing when there are none; the owner is told how to choose them.
export default function FavoriteCards({ uid, isOwner }: { uid: string; isOwner: boolean }) {
  const { stacks, loaded: stacksLoaded } = useStacks(uid, true)
  const { levels, loaded } = useCardLevels()
  const settings = useCardSettings()
  const [open, setOpen] = useState('')
  const best = useMemo(
    () => stacks.filter((s) => levels.has(s.levelId)).sort((a, b) => cardPoints(settings, asShown(b)) - cardPoints(settings, asShown(a))),
    [stacks, levels, settings],
  )
  const pool = useMemo(() => poolOf(levels), [levels])
  if (!loaded || !stacksLoaded || (best.length === 0 && !isOwner)) return null

  const opened = best.find((s) => s.key === open)
  return (
    <section className="bg-neutral-900 rounded-2xl p-5">
      <h2 className="text-neutral-300 font-medium mb-3">{txt.favoriteCards}</h2>
      {best.length === 0 && <p className="text-neutral-500 text-sm">{txt.noFavorites}</p>}
      {/* A row to swipe on phones, a grid of at most a few rows elsewhere. */}
      <div className="flex sm:grid grid-cols-[repeat(auto-fill,minmax(11.5rem,1fr))] gap-3 sm:gap-4 max-sm:overflow-x-auto max-sm:-mx-5 max-sm:px-5 max-sm:py-3 sm:max-h-[38rem] sm:overflow-y-auto sm:overflow-x-hidden scheme-dark sm:p-2 sm:-m-2">
        {best.map((s) => (
          <button
            key={s.key} type="button" onClick={() => setOpen(s.key)}
            className="block w-44 shrink-0 sm:w-auto rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
          >
            <CardView card={s} copyId={shownCopy(s).id} signed={shownCopy(s).signed} level={levels.get(s.levelId)!} />
          </button>
        ))}
      </div>
      {opened && (
        <OpenedCard uid={uid} card={opened} mine={isOwner} level={levels.get(opened.levelId)!} pool={pool} settings={settings} onClose={() => setOpen('')} />
      )}
    </section>
  )
}
