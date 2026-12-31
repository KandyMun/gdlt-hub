import { useId, useState } from 'react'
import { AuthorName } from '../../../shared/AuthorLink'
import { setCardName, useSignNames, type CardLevel } from '../data'
import { maySign } from '../special/design'
import { errorText, txt } from '../text'
import { Button, inputCls, panelCls } from '../ui'

// For card staff: which members the LTCL knows under another name, so that they can sign the
// cards of their levels.
export default function NamesTab({ levels }: { levels: Map<number, CardLevel> }) {
  const linked = useSignNames()
  const id = useId()
  const [username, setUsername] = useState('')
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const all = [...levels.values()]
  const known = [...new Set(all.flatMap((l) => [...l.creators, l.verifier]).map((n) => n.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b))
  const people = Object.entries(linked).sort(([, a], [, b]) => a.username.localeCompare(b.username))

  async function send(what: Parameters<typeof setCardName>[0]) {
    setBusy(true)
    setError('')
    try {
      await setCardName(what)
      if (!('remove' in what)) { setUsername(''); setName('') }
    } catch (e) {
      setError(errorText(e))
    }
    setBusy(false)
  }
  const field = 'flex flex-col gap-1 text-xs text-neutral-400 flex-1 min-w-44'
  return (
    <section className={`${panelCls} flex flex-col gap-4`}>
      <div>
        <h2 className="text-white font-semibold">{txt.namesTitle}</h2>
        <p className="text-neutral-400 text-sm mt-1">{txt.namesHint}</p>
      </div>
      <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); send({ username, name }) }}>
        <label className={field}>
          {txt.namesUser}
          <input value={username} maxLength={60} placeholder="@vardas" autoComplete="off" onChange={(e) => setUsername(e.target.value)} className={inputCls} />
        </label>
        <label className={field}>
          {txt.namesName}
          <input value={name} maxLength={60} list={id} autoComplete="off" onChange={(e) => setName(e.target.value)} className={inputCls} />
          <datalist id={id}>{known.map((n) => <option key={n} value={n} />)}</datalist>
        </label>
        <Button type="submit" look="good" disabled={busy || !username.trim() || !name.trim()}>{txt.namesAdd}</Button>
      </form>
      {error && <p className="text-red-400 text-sm">{error}</p>}
      {people.length === 0 ? <p className="text-neutral-500 text-sm">{txt.namesNone}</p> : (
        <ul className="flex flex-col gap-2">
          {people.flatMap(([uid, { username: handle, names }]) => names.map((n) => (
            <li key={`${uid} ${n}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 rounded-lg text-sm bg-neutral-800/50 text-neutral-200">
              <span><AuthorName handle={handle} /> <span className="text-neutral-400">(@{handle})</span></span>
              <b>{n}</b>
              <span className="text-neutral-400 text-xs">{txt.namesLevels(all.filter((l) => maySign(l, [n])).length)}</span>
              <button type="button" disabled={busy} title={txt.namesRemove(n, handle)} aria-label={txt.namesRemove(n, handle)}
                onClick={() => send({ uid, name: n, remove: true })} className="ml-auto px-2 text-neutral-400 hover:text-white">✕</button>
            </li>
          )))}
        </ul>
      )}
    </section>
  )
}
