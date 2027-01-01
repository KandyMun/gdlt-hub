import { useState } from 'react'
import { AuthorName } from '../../../shared/AuthorLink'
import { useSignNames, type CardLevel } from '../data'
import { errorText } from '../text'
import { Button, inputCls, panelCls } from '../ui'
import { isUsed, reviewDesign, type SavedDesign } from './designs'
import { KindBadge } from './KindLabel'
import { usedText } from './kinds'
import { wtxt } from './text'

// Staff let a design into packs, give it back to its maker, or take it out of packs. Their
// `own` ones wait for somebody else of the staff.
export default function Review({ saved, level, own }: { saved: SavedDesign; level: CardLevel; own: boolean }) {
  const [note, setNote] = useState('')
  const linked = useSignNames()[saved.authorUid]?.names
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  // Cards that have an autograph already keep it, so it can only be stopped, and once.
  const given = level.autographs[saved.id]
  const used = given ? given.open && given.given < given.run : isUsed(saved, level)
  const kind = saved.kind
  const others = saved.autograph ? Object.entries(level.autographs).filter(([id, a]) => id !== saved.id && a.type === saved.autograph.type) : []
  const covers = Object.values(level.autographs).some((a) => a.given > 0 && (kind === 'special' ? a.type === 'special' : kind === 'pictures' && a.type === 'fullart'))
  if (saved.status !== 'submitted' && !used) return null
  if (own && !used) return <p className="text-amber-300 text-sm">{wtxt.approveOwn}</p>

  async function answer(what: 'approve' | 'return' | 'withdraw') {
    if (what === 'withdraw' && !confirm({ special: wtxt.withdrawConfirm, pictures: wtxt.withdrawPicturesConfirm, autograph: wtxt.withdrawAutographConfirm }[kind])) return
    setBusy(true)
    setError('')
    try {
      await reviewDesign({ id: saved.id, updatedAt: saved.updatedAt, answer: what, note })
      setNote('')
    } catch (e) {
      setError(errorText(e))
    }
    setBusy(false)
  }
  return (
    <section className={`${panelCls} flex flex-col gap-3`}>
      <h2 className="text-white font-semibold flex flex-wrap items-center gap-2">{wtxt.review} <KindBadge kind={kind} /></h2>
      {kind === 'autograph' && (
        <div className="text-sm text-neutral-400 flex flex-col gap-1">
          <p>{wtxt.credits} <span className="text-neutral-200">{[...new Set([...level.creators, level.verifier].map((n) => n.trim()))].filter(Boolean).join(', ')}</span></p>
          <p>{wtxt.by(false)} <span className="text-neutral-200"><AuthorName handle={saved.authorName} /> (@{saved.authorName})</span></p>
          {linked && <p>{wtxt.linkedNames} <span className="text-neutral-200">{linked.join(', ')}</span></p>}
          {saved.people.length > 0 && <p>{wtxt.helpers} <span className="text-neutral-200">{saved.people.map((p, i) => <span key={p.uid}>{i > 0 && ', '}<AuthorName handle={p.username} /> (@{p.username})</span>)}</span></p>}
          {others.length > 0 && <p>{wtxt.otherAutographs} <span className="text-neutral-200">{others.map(([, a]) => `${[a.by, ...(a.others ?? [])].join(' + ')} ${a.given}/${a.run}`).join(', ')}</span></p>}
        </div>
      )}
      <input aria-label={wtxt.reviewNote} placeholder={wtxt.reviewNote} value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} className={inputCls} />
      {saved.status === 'submitted' && own && <p className="text-amber-300 text-sm">{wtxt.approveOwn}</p>}
      {saved.status === 'submitted' && !own && (
        <>
          <p className="text-neutral-400 text-sm">{saved.autograph ? wtxt.approveAutograph(saved.autograph.run) : saved.pictures ? wtxt.approvePictures : level.special ? wtxt.approveReplace : wtxt.approveNote}</p>
          {covers && <p className="text-amber-300 text-sm">{wtxt.approveSigned}</p>}
          <div className="flex flex-wrap gap-2">
            <Button look="good" disabled={busy} onClick={() => answer('approve')}>{wtxt.approve}</Button>
            <Button disabled={busy} onClick={() => answer('return')}>{wtxt.giveBack}</Button>
          </div>
        </>
      )}
      {used && <Button look="bad" className="self-start" disabled={busy} onClick={() => answer('withdraw')}>{{ special: wtxt.withdraw, pictures: wtxt.withdrawPictures, autograph: wtxt.withdrawAutograph }[kind]}</Button>}
      {given && <p className="text-neutral-400 text-sm">{usedText(saved, level)}</p>}
      {error && <p className="text-red-400 text-sm">{error}</p>}
    </section>
  )
}
