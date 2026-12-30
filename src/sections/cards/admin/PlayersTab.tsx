import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../../shared/AuthContext'
import Spinner from '../../../shared/Spinner'
import { usePlayers, useStacks } from '../data'
import PlayerSearch from '../PlayerSearch'
import { txt } from '../text'
import { Button, panelCls } from '../ui'
import DeleteAllCards from './DeleteAllCards'

// For site administrators: choose any player, themselves too, and delete all of their
// cards. The Cloud Function checks the role again.
export default function PlayersTab() {
  const { user } = useAuth()
  const { players, loaded: playersLoaded } = usePlayers()
  const [uid, setUid] = useState<string>()
  const chosen = players.find((p) => p.uid === uid)
  const { stacks, loaded } = useStacks(chosen?.uid)
  const [error, setError] = useState('')
  const choose = (to: string | undefined) => { setUid(to); setError('') }

  if (!playersLoaded) return <div className="flex justify-center py-10"><Spinner /></div>
  return (
    <section className={panelCls}>
      <h2 className="text-white font-semibold mb-3">{txt.deleteAll}</h2>
      <div className="flex flex-wrap items-end gap-2">
        <div className="flex-1 max-w-xs">
          <PlayerSearch label={txt.player} players={players} chosen={chosen} onChoose={(p) => choose(p?.uid)} />
        </div>
        {!chosen && players.some((p) => p.uid === user?.uid) && <Button onClick={() => choose(user?.uid)}>{txt.chooseMe}</Button>}
      </div>
      {chosen && (loaded ? (
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-3 text-sm text-neutral-400">
          <span>{txt.copies(stacks.reduce((n, s) => n + s.count, 0))}</span>
          <Link to={`/packs/u/${encodeURIComponent(chosen.username)}`} className="text-violet-400 hover:text-violet-300">{txt.seeCollection}</Link>
          <DeleteAllCards key={chosen.uid} uid={chosen.uid} name={chosen.username} stacks={stacks} onError={setError} />
        </div>
      ) : <div className="mt-4 flex"><Spinner /></div>)}
      {error && <p className="text-red-400 text-sm mt-3">{error}</p>}
    </section>
  )
}
