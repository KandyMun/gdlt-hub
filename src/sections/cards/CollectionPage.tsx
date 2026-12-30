import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useAuth } from '../../shared/AuthContext'
import { useProfile } from '../../shared/userProfiles'
import { useIsAdmin } from '../../shared/useIsAdmin'
import Spinner from '../../shared/Spinner'
import { useCardLevels, useCardSettings, usePlayer, useStacks } from './data'
import { txt } from './text'
import { panelCls } from './ui'
import CardBrowser from './CardBrowser'
import SellDuplicates from './SellDuplicates'
import DeleteAllCards from './admin/DeleteAllCards'

// A collection: the visitor's own at /packs/collection, anyone's at /packs/u/:username.
export default function CollectionPage() {
  const { username } = useParams()
  const { user, profile } = useAuth()
  const other = useProfile(username)
  const isMine = !username || username.toLowerCase() === profile?.username?.toLowerCase()
  const uid = isMine ? user?.uid : other?.uid
  const deleteFrom = useIsAdmin() && !isMine ? uid : undefined // only administrators delete cards

  const { levels, loaded } = useCardLevels()
  const settings = useCardSettings()
  const { player, loaded: playerLoaded } = usePlayer(uid)
  const { stacks, loaded: stacksLoaded } = useStacks(uid)
  const [error, setError] = useState('')

  const { have, all, copies } = useMemo(() => {
    const obtainable = [...levels.values()].filter((l) => l.onList && l.rarity)
    const owned = new Set(stacks.map((s) => s.levelId))
    return {
      all: obtainable.length,
      have: obtainable.filter((l) => owned.has(l.levelId)).length,
      copies: stacks.reduce((n, s) => n + s.count, 0),
    }
  }, [levels, stacks])

  if (!loaded || !playerLoaded || !stacksLoaded || (!isMine && !other)) {
    return <div className="flex justify-center py-20"><Spinner /></div>
  }

  const name = other?.displayName || username || ''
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
              {isMine
                ? <SellDuplicates stacks={stacks} settings={settings} onError={setError} />
                : user && (
                  <Link
                    to={`/packs/trades?with=${encodeURIComponent(username ?? '')}`}
                    className="bg-violet-600 hover:bg-violet-500 text-white text-sm font-medium px-4 py-2 rounded-lg transition-colors"
                  >
                    {txt.offerTrade}
                  </Link>
                )}
              {deleteFrom && <DeleteAllCards uid={deleteFrom} name={name} stacks={stacks} onError={setError} />}
            </div>
          </>
        ) : (
          <p className="text-neutral-400 text-sm">{txt.signIn}</p>
        )}
        {error && <p className="w-full text-red-400 text-sm">{error}</p>}
      </div>
      <CardBrowser levels={levels} stacks={stacks} settings={settings} ownerUid={isMine ? user?.uid : undefined} deleteFrom={deleteFrom} />
    </div>
  )
}
