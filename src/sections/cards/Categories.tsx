import { packPicture, type CategoryView } from './data'
import { txt } from './text'

// A picture with a ring around it that fills up as more is collected.
export function ProgressRing({ picture, have, all, size }: { picture: string | null; have: number; all: number; size: number }) {
  const done = all > 0 && have === all
  return (
    <span className="relative shrink-0 grid place-items-center" style={{ width: size, height: size }}>
      <svg viewBox="0 0 40 40" className="absolute inset-0 -rotate-90" fill="none" strokeWidth="3.5" aria-hidden="true">
        <circle cx="20" cy="20" r="18" className="stroke-neutral-700" />
        {have > 0 && (
          <circle
            cx="20" cy="20" r="18" pathLength="100" strokeDasharray={`${(have / all) * 100} 100`}
            className={`transition-[stroke-dasharray] duration-500 ${done ? 'stroke-emerald-500' : 'stroke-violet-500'}`}
          />
        )}
      </svg>
      <img src={packPicture(picture)} alt="" draggable={false} className="size-[62%] object-contain" />
    </span>
  )
}

// A row of buttons, one for each category and one for all of them together.
export function CategoryChips({ categories, chosen, onChoose, owned }: {
  categories: CategoryView[]
  chosen: string // '' for all
  onChoose: (id: string) => void
  owned?: Set<number> // levels the player has, to show how much of each is collected
}) {
  const cls = (on: boolean) => `flex items-center gap-2 min-w-0 max-w-full h-11 rounded-full border text-sm font-semibold transition-colors ${
    on ? 'border-violet-500 bg-violet-600/25 text-white' : 'border-neutral-800 bg-neutral-900 text-neutral-200 hover:bg-neutral-800'}`
  return (
    <div role="group" aria-label={txt.category} className="flex flex-wrap gap-2">
      <button type="button" aria-pressed={!chosen} onClick={() => onChoose('')} className={`${cls(!chosen)} px-4`}>{txt.allOfThem}</button>
      {categories.map(({ id, name, picture, levelIds }) => {
        const have = owned ? levelIds.filter((levelId) => owned.has(levelId)).length : 0
        return (
          <button
            key={id} type="button" aria-pressed={chosen === id} onClick={() => onChoose(id)}
            title={owned && txt.collected(have, levelIds.length)} className={`${cls(chosen === id)} pl-1.5 pr-4`}
          >
            {owned
              ? <ProgressRing picture={picture} have={have} all={levelIds.length} size={32} />
              : <img src={packPicture(picture)} alt="" draggable={false} className="size-7 shrink-0 object-contain" />}
            <span className="truncate">{name}</span>
          </button>
        )
      })}
    </div>
  )
}
