import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../../../shared/AuthContext'
import { AuthorName } from '../../../shared/AuthorLink'
import { useCan } from '../../../shared/permissions'
import Spinner from '../../../shared/Spinner'
import { hasSpecialCard } from '../rules'
import { useCardLevels, useSignNames, type CardLevel } from '../data'
import { errorText } from '../text'
import { Button, panelCls } from '../ui'
import CardView from '../CardView'
import SearchField from '../SearchField'
import { maySign } from './design'
import { saveDesign, useDesignsWith, useMyDesigns, type SavedDesign } from './designs'
import { KindTitle } from './KindLabel'
import { KINDS, LOOKS, usedText, type Kind } from './kinds'
import { ShadersOn } from './shader'
import { VERSIONS, withPictures } from './pictures'
import { starter } from './starter'
import { wtxt } from './text'

// How a piece of work looks in a list: the card it is for.
function Made({ d, level }: { d: SavedDesign; level: CardLevel }) {
  const card = { levelId: d.levelId, rarity: level.rarity ?? 'common' }
  if (d.autograph) return <CardView card={{ ...card, types: [d.autograph.type] }} level={level} mark={d.autograph.mark} />
  if (d.design) return <CardView card={{ ...card, types: ['special'] }} level={level} design={d.design} />
  const { type } = VERSIONS[d.pictures.image || !d.pictures.imageFull ? 'image' : 'imageFull']
  return <CardView card={{ ...card, types: type ? [type] : [] }} level={withPictures(level, d.pictures)} />
}

function Designs({ designs, levels, none, authors }: {
  designs: SavedDesign[] | null
  levels: Map<number, CardLevel>
  none?: string
  authors?: boolean
}) {
  if (!designs) return <Spinner />
  const known = designs.flatMap((d) => { const level = levels.get(d.levelId); return level ? [{ d, level }] : [] })
  if (known.length === 0) return none ? <p className="text-neutral-500 text-sm">{none}</p> : null
  return KINDS.map((kind) => {
    const these = known.filter(({ d }) => d.kind === kind)
    return these.length > 0 && (
      <div key={kind} className={`rounded-2xl border ${LOOKS[kind].panel} p-4 flex flex-col gap-3`}>
        <KindTitle kind={kind}>{wtxt.kindGroups[kind]} ({these.length})</KindTitle>
        <ul className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-4">
          {these.map(({ d, level }) => (
            <li key={d.id}>
              <Link to={`/packs/workshop/${d.id}`} className="flex flex-col gap-2 group">
                {/* Code nobody has approved could freeze the list for staff. */}
                <ShadersOn value={!authors || d.status === 'approved'}><Made d={d} level={level} /></ShadersOn>
                <span className="text-sm text-neutral-200 group-hover:text-white font-medium truncate">{level.name}</span>
                <span className="text-xs text-neutral-400 -mt-1.5 truncate">
                  {authors ? <AuthorName handle={d.authorName} /> : wtxt.status[d.status]}
                  {usedText(d, level) && <span className="text-emerald-400"> · {usedText(d, level)}</span>}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    )
  })
}

// Where special cards, pictures for ordinary ones and autographs are made: a new one, the
// visitor's own ones, and for staff the ones waiting for an answer. The three kinds are kept
// apart everywhere (kinds.tsx).
export default function WorkshopPage() {
  const { user, profile } = useAuth()
  const isStaff = useCan('manage_cards')
  const navigate = useNavigate()
  const { levels, loaded } = useCardLevels()
  const mine = useMyDesigns(user?.uid)
  const waiting = useDesignsWith(isStaff ? 'submitted' : undefined)
  const approved = useDesignsWith(isStaff ? 'approved' : undefined)
  const linked = useSignNames()
  const [level, setLevel] = useState<CardLevel>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  if (!loaded) return <div className="flex justify-center py-20"><Spinner /></div>

  const listed = [...levels.values()].filter((l) => l.onList)
  const find = (q: string) => listed
    .filter((l) => l.name.toLowerCase().includes(q) || String(l.levelId).startsWith(q))
    .sort((a, b) => Number(b.name.toLowerCase().startsWith(q)) - Number(a.name.toLowerCase().startsWith(q)))
  const names = [profile?.username ?? '', ...(linked[user?.uid ?? '']?.names ?? [])]
  const isMine = (l: CardLevel) => maySign(l, names)
  const signable = listed.filter(isMine).sort((a, b) => a.name.localeCompare(b.name))
  async function create(kind: Kind) {
    if (!level) return
    setBusy(true)
    setError('')
    try {
      const made = {
        special: { design: starter() },
        pictures: { pictures: { image: null, imageFull: null } },
        autograph: { autograph: { type: hasSpecialCard(level) ? 'special' as const : 'fullart' as const, run: 10, mark: null, sound: null } },
      }[kind]
      const { id } = await saveDesign({ levelId: level.levelId, ...made })
      navigate(`/packs/workshop/${id}`)
    } catch (e) {
      setError(errorText(e))
      setBusy(false)
    }
  }

  const heading = 'text-white font-semibold'
  return (
    <div className="flex flex-col gap-6 max-w-7xl mx-auto">
      <div>
        <h1 className="text-white font-bold text-xl">{wtxt.title}</h1>
        <p className="text-neutral-400 text-sm mt-1 max-w-3xl">{wtxt.intro}</p>
      </div>
      {!user ? <p className="text-neutral-300">{wtxt.signIn}</p> : (
        <>
          <section className={`${panelCls} flex flex-col gap-3`}>
            <h2 className={heading}>{wtxt.newCard}</h2>
            <div className="flex flex-col gap-3">
              <div className="w-full max-w-xs">
                <SearchField
                  label={wtxt.level} placeholder={wtxt.levelPlaceholder} none={wtxt.levelNone} change={wtxt.change}
                  chosen={level} onChoose={setLevel} find={find} idOf={(l) => l.levelId}
                >
                  {(l) => <><span className="truncate">{l.name}</span><span className="ml-auto text-xs text-neutral-400">{l.placement && `#${l.placement}`}</span></>}
                </SearchField>
              </div>
              <div className="grid md:grid-cols-3 gap-3">
                {([['special', wtxt.createSpecial, wtxt.createSpecialHint], ['pictures', wtxt.createPictures, wtxt.createPicturesHint], ['autograph', wtxt.createAutograph, wtxt.createAutographHint]] as const).map(([kind, label, hint]) => (
                  <div key={kind} className={`rounded-xl border ${LOOKS[kind].panel} p-3 flex flex-col gap-2`}>
                    <KindTitle kind={kind}>{wtxt.kindNames[kind]}</KindTitle>
                    <p className="text-neutral-400 text-xs">{hint}</p>
                    {kind === 'autograph' && (signable.length === 0 ? <p className="text-neutral-500 text-xs">{wtxt.autographNone}</p>
                      : level && !isMine(level) ? <p className="text-amber-300 text-xs">{wtxt.autographNotYours}</p> : null)}
                    {kind === 'autograph' && signable.length > 0 && !(level && isMine(level)) && (
                      <div className="flex flex-wrap items-center gap-1.5 max-h-28 overflow-y-auto scheme-dark text-xs text-neutral-400">
                        {wtxt.autographLevels}
                        {signable.map((l) => (
                          <button key={l.levelId} type="button" onClick={() => setLevel(l)} className="px-2 py-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-200">{l.name}</button>
                        ))}
                      </div>
                    )}
                    <Button className="mt-auto" look="main" disabled={!level || busy || (kind === 'autograph' && !isMine(level))} onClick={() => create(kind)}>{label}</Button>
                  </div>
                ))}
              </div>
            </div>
            {error && <p className="text-red-400 text-sm">{error}</p>}
          </section>
          {isStaff && (
            <section className="flex flex-col gap-3">
              <h2 className={heading}>{wtxt.waiting}{waiting?.length ? ` (${waiting.length})` : ''}</h2>
              <Designs designs={waiting} levels={levels} none={wtxt.waitingNone} authors />
            </section>
          )}
          <section className="flex flex-col gap-3">
            <h2 className={heading}>{wtxt.mine}</h2>
            <Designs designs={mine} levels={levels} none={wtxt.mineNone} />
          </section>
          {isStaff && !!approved?.length && (
            <section className="flex flex-col gap-3">
              <h2 className={heading}>{wtxt.approved}</h2>
              <Designs designs={approved} levels={levels} authors />
            </section>
          )}
        </>
      )}
    </div>
  )
}
