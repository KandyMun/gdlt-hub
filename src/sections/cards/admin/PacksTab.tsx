import { useState } from 'react'
import { useAuth } from '../../../shared/AuthContext'
import { useIsAdmin } from '../../../shared/useIsAdmin'
import Money from '../../../shared/currency/Money'
import { ltclPack, packSellValue, type CardSettings } from '../rules'
import { saveCardPack, type CardLevel, type useCardPacks } from '../data'
import { cardsN, errorText, txt } from '../text'
import { Button } from '../ui'
import Pack from '../packs/Pack'
import EventsPanel from './EventsPanel'
import PackEditor from './PackEditor'

// Events for everybody, and the packs there are, in the order they stand on the packs page. Moderators
// make packs and change their own; the rest is for administrators.
export default function PacksTab({ levels, sets, settings }: {
  levels: Map<number, CardLevel>
  sets: ReturnType<typeof useCardPacks>
  settings: CardSettings
}) {
  const [editing, setEditing] = useState<string | null>(null) // the id of a pack; '' for a new one
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const { packs } = sets
  const isAdmin = useIsAdmin()
  const uid = useAuth().user?.uid
  const edited = packs.find((p) => p.id === editing)

  async function move(i: number, by: number) {
    const order = packs.map((p) => p.id)
    ;[order[i], order[i + by]] = [order[i + by], order[i]]
    setBusy(true)
    setError('')
    await saveCardPack({ order }).catch((e) => setError(errorText(e)))
    setBusy(false)
  }

  return (
    <div className="flex flex-col gap-3">
      {isAdmin && <EventsPanel sets={sets} settings={settings} />}
      <p className="text-neutral-400 text-sm">{txt.packsHint}{!isAdmin && ` ${txt.packsOwn}`}</p>
      <div><Button look="main" onClick={() => setEditing('')}>{txt.newPack}</Button></div>
      {error && <p className="text-red-400 text-sm">{error}</p>}
      {packs.map((p, i) => {
        const back = packSellValue(p.pool, settings)
        return (
          <div key={p.id} className="flex flex-wrap items-center gap-4 p-3 rounded-lg bg-neutral-800/50 text-sm text-neutral-300">
            <div className="w-16 shrink-0"><Pack pack={p} size={settings.packSize} /></div>
            <div className="flex-1 min-w-48 flex flex-col gap-1">
              <p className="text-white font-semibold">{p.name}{!p.shown && <span className="text-amber-400 text-xs font-normal ml-2">{txt.packHidden}</span>}</p>
              <p>{cardsN(p.pool.length)} · {txt.sPackPrice.toLowerCase()} <Money n={p.price} /></p>
              {p.pool.length > 0
                ? <p className={back >= p.price ? 'text-amber-400' : 'text-neutral-400'}>{txt.packBack} <Money n={Math.round(back)} /></p>
                : <p className="text-amber-400">{txt.packEmpty}</p>}
            </div>
            <div className="flex gap-2">
              {isAdmin && (
                <>
                  <Button aria-label={`${txt.packEarlier}: ${p.name}`} title={txt.packEarlier} disabled={busy || i === 0} onClick={() => move(i, -1)}>↑</Button>
                  <Button aria-label={`${txt.packLater}: ${p.name}`} title={txt.packLater} disabled={busy || i === packs.length - 1} onClick={() => move(i, 1)}>↓</Button>
                </>
              )}
              {(isAdmin || p.by === uid) && <Button onClick={() => setEditing(p.id)}>{txt.edit}</Button>}
            </div>
          </div>
        )
      })}
      {(edited || editing === '') && (
        <PackEditor
          before={edited ? { id: edited.id, name: edited.name, about: edited.about, picture: edited.picture, colour: edited.colour, price: edited.price, shown: edited.shown, categories: edited.categories, cards: edited.cards }
            // A new one starts hidden, with the price of the first.
            : { ...ltclPack(packs[0].price), id: undefined, name: '', about: '', shown: false, categories: [] }}
          levels={levels} sets={sets} settings={settings} canDelete={isAdmin} onClose={() => setEditing(null)}
        />
      )}
    </div>
  )
}
