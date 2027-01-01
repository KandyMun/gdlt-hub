import { useEffect, useState } from 'react'
import { collection, getDocs } from 'firebase/firestore'
import { useAuth } from '../../../shared/AuthContext'
import { AuthorLink, AuthorName } from '../../../shared/AuthorLink'
import Avatar from '../../../shared/Avatar'
import { db } from '../../../shared/firebase'
import { useDisplayNames, type PublicProfile } from '../../../shared/userProfiles'
import { errorText } from '../text'
import { Button, panelCls } from '../ui'
import SearchField from '../SearchField'
import { shareDesign, type SavedAutograph, type SavedSpecial } from './designs'
import { wtxt } from './text'

type Member = PublicProfile & { banned?: boolean }

// Choosing a member by the name they chose or the one they have on Discord. All members are read
// once, when this opens.
function MemberSearch({ not, onChoose }: { not: string[]; onChoose: (uid: string) => void }) {
  const [members, setMembers] = useState<Member[]>([])
  useEffect(() => {
    let wanted = true
    getDocs(collection(db, 'users')).then((snap) => {
      if (wanted) setMembers(snap.docs.map((d) => ({ ...d.data(), uid: d.id }) as Member))
    }, () => {})
    return () => { wanted = false }
  }, [])
  const find = (typed: string) => {
    const q = typed.replace(/^@/, '')
    const place = (m: Member) => Math.min(...[m.displayName ?? '', m.username].map((n) => n.toLowerCase().indexOf(q)).filter((at) => at >= 0))
    return members.filter((m) => !m.banned && !not.includes(m.uid) && place(m) < Infinity)
      .sort((a, b) => Number(place(a) > 0) - Number(place(b) > 0) || a.username.localeCompare(b.username))
  }
  return (
    <SearchField
      label={wtxt.peopleFind} placeholder={wtxt.peoplePlaceholder} none={wtxt.peopleNone} change={wtxt.change}
      chosen={undefined as Member | undefined} onChoose={(m) => m && onChoose(m.uid)} find={find} idOf={(m) => m.uid}
    >
      {(m) => (
        <>
          <Avatar username={m.username} photoURL={m.photoURL ?? ''} size={20} />
          <span className="min-w-0 truncate">{m.displayName || m.username}</span>
          {m.displayName && m.displayName !== m.username && <span className="min-w-0 truncate text-xs text-neutral-400">@{m.username}</span>}
        </>
      )}
    </SearchField>
  )
}

// Who works on a special card or an autograph. Its maker and staff add and remove people, and those
// who were added can leave.
export default function People({ saved, own, isStaff, fixed, waits, onLeave }: {
  saved: SavedSpecial | SavedAutograph
  own: boolean
  isStaff: boolean
  fixed: boolean // an autograph on cards already, only staff change who made it
  waits: boolean // the card in packs has other names
  onLeave: () => void
}) {
  const { user } = useAuth()
  const [adding, setAdding] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const { people } = saved
  const names = useDisplayNames(people.map((p) => p.username))
  const may = isStaff || (own && !fixed)
  if (!may && people.length === 0) return null

  async function change(to: { add: string } | { remove: string }) {
    setBusy(true)
    setError('')
    try {
      await shareDesign({ id: saved.id, ...to })
      setAdding(false)
      if ('remove' in to && to.remove === user?.uid && !isStaff) onLeave()
    } catch (e) {
      setError(errorText(e))
    }
    setBusy(false)
  }
  const open = saved.status === 'draft' || saved.status === 'returned'
  return (
    <section className={`${panelCls} flex flex-col gap-3`}>
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-white font-semibold text-sm mr-1">{wtxt.people}</h2>
        {people.map((p, i) => {
          const me = p.uid === user?.uid
          const label = me ? wtxt.peopleLeave : wtxt.peopleRemove(names[i])
          return (
            <span key={p.uid} className="flex items-center gap-2 rounded-full bg-neutral-800 pl-1.5 pr-3 py-1 text-sm text-neutral-200">
              <AuthorLink handle={p.username} />
              {(may || (me && !fixed)) && (
                <button
                  type="button" disabled={busy} className="text-neutral-400 hover:text-white"
                  aria-label={label} title={label}
                  onClick={() => confirm(me ? wtxt.peopleLeaveConfirm : wtxt.peopleRemoveConfirm(names[i])) && change({ remove: p.uid })}
                >
                  ✕
                </button>
              )}
            </span>
          )
        })}
        {may && <Button className="px-3 py-1.5" disabled={busy} onClick={() => setAdding(!adding)}>{adding ? wtxt.peopleClose : wtxt.peopleAdd}</Button>}
      </div>
      {adding && <MemberSearch not={[saved.authorUid, ...people.map((p) => p.uid)]} onChoose={(uid) => change({ add: uid })} />}
      {people.length === 0 || adding ? <p className="text-neutral-500 text-xs">{wtxt.peopleHint[saved.kind]}</p> : !fixed && (
        <p className="text-neutral-500 text-xs">
          {open ? wtxt.peopleLive : wtxt.peopleLiveSent}
          {saved.savedBy && <> {wtxt.peopleLast} <AuthorName handle={saved.savedBy} />.</>}
        </p>
      )}
      {waits && <p className="text-amber-300 text-xs">{wtxt.peopleWait}</p>}
      {error && <p className="text-red-400 text-sm">{error}</p>}
    </section>
  )
}
