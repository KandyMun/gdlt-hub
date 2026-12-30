import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../shared/AuthContext'
import { useIsAdmin } from '../../shared/useIsAdmin'
import Spinner from '../../shared/Spinner'
import { useCardLevels, useCardSettings, usePlayer, useStacks } from './data'
import { txt } from './text'
import type { CopyRef } from './rules'
import { Button, panelCls } from './ui'
import CardBrowser from './CardBrowser'
import SellDuplicates from './SellDuplicates'
import DeleteAllCards from './admin/DeleteAllCards'

const linkCls = 'bg-violet-600 hover:bg-violet-500 text-white text-sm font-medium px-4 py-2 rounded-lg transition-colors'

// Somebody's whole collection: how much is collected, the buttons and the cards themselves.
// Used by the collection page and by the profile, where the cards can only be looked at.
export default function Collection({ uid, username, name, isMine, viewOnly = false }: {
  uid: string | undefined // nobody: a visitor who isn't signed in looks at "their own" one
  username: string
  name: string
  isMine: boolean
  viewOnly?: boolean // no buttons that change anything, one that leads to the collection page instead
}) {
  const { user } = useAuth()
  const deleteFrom = useIsAdmin() && !isMine && !viewOnly ? uid : undefined

  const { levels, loaded } = useCardLevels()
  const settings = useCardSettings()
  const { player, loaded: playerLoaded } = usePlayer(uid)
  const { stacks, loaded: stacksLoaded } = useStacks(uid)
  const [error, setError] = useState('')
  const [picked, setPicked] = useState<CopyRef[] | null>(null) // for selling; null when not picking

  const { have, all, copies } = useMemo(() => {
    const obtainable = [...levels.values()].filter((l) => l.onList && l.rarity)
    const owned = new Set(stacks.map((s) => s.levelId))
    return {
      all: obtainable.length,
      have: obtainable.filter((l) => owned.has(l.levelId)).length,
      copies: stacks.reduce((n, s) => n + s.count, 0),
    }
  }, [levels, stacks])

  if (!loaded || !playerLoaded || !stacksLoaded) {
    return <div className="flex justify-center py-20"><Spinner /></div>
  }

  return (
    <div className="flex flex-col gap-4">
      <div className={`${panelCls} flex flex-wrap items-center gap-x-8 gap-y-3`}>
        <div>
          <h1 className="text-white text-xl font-bold">{isMine ? txt.myCollection : txt.collectionOf(name)}</h1>
          {uid && (
            <p className="text-neutral-400 text-sm">
              {txt.collected(have, all)}, {txt.copies(copies)}
            </p>
          )}
        </div>
        {uid ? (
          <>
            <div className="text-sm text-neutral-400">
              {txt.points}: <span className="text-white text-lg font-bold">{(player?.score ?? 0).toLocaleString('lt-LT')}</span>
            </div>
            <div className="sm:ml-auto flex flex-wrap gap-2">
              {viewOnly
                ? <Link to={isMine ? '/packs/collection' : `/packs/u/${encodeURIComponent(username)}`} className={linkCls}>{txt.openInPacks}</Link>
                : isMine
                  ? (
                    <>
                      {stacks.length > 0 && (
                        <Button look={picked ? 'main' : 'plain'} aria-pressed={!!picked} onClick={() => setPicked(picked ? null : [])}>{txt.pickToSell}</Button>
                      )}
                      <SellDuplicates stacks={stacks} levels={levels} settings={settings} />
                    </>
                  )
                  : user && <Link to={`/packs/trades?with=${encodeURIComponent(username)}`} className={linkCls}>{txt.offerTrade}</Link>}
              {deleteFrom && <DeleteAllCards uid={deleteFrom} name={name} stacks={stacks} onError={setError} />}
            </div>
          </>
        ) : (
          <p className="text-neutral-400 text-sm">{txt.signIn}</p>
        )}
        {error && <p className="w-full text-red-400 text-sm">{error}</p>}
      </div>
      <CardBrowser
        levels={levels} stacks={stacks} settings={settings} deleteFrom={deleteFrom}
        ownerUid={isMine && !viewOnly ? user?.uid : undefined}
        picked={picked} onPick={setPicked}
      />
    </div>
  )
}
