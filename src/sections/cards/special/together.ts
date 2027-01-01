import { useEffect, useMemo, useState } from 'react'
import { codeOf, errorText } from '../text'
import { newLayer, readAutograph, readDesign, type AutographDraft, type Design, type Layer } from './design'
import type { SavedDesign } from './designs'

// Several people working on one design at the same time. Each has the design in their own editor;
// what the others save comes in by itself, and only what they have changed is taken from it.

// ─── Putting changes together ────────────────────────────────────────────────

type Values = Record<string, unknown>
const isValues = (v: unknown): v is Values => typeof v === 'object' && v !== null && !Array.isArray(v)
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

// What is known about a file, which belongs to that file only.
const OF_FILE = ['src', 'name', 'video', 'gif', 'sound', 'still']

// What others changed from `from` to `theirs`, put into what I have; where I changed the same thing,
// mine stays. `read` is mine as the server reads it, which rounds and trims, so that this doesn't
// look like a change.
function mergeValues<T extends object>(from: T, theirs: T, mine: T, read: T): T {
  const [f, t, r] = [from, theirs, read] as Values[]
  const out = { ...mine } as Values
  const myFile = typeof f.src === 'string' && f.src !== r.src
  for (const k of Object.keys(t)) {
    if (same(f[k], t[k]) || (myFile && OF_FILE.includes(k))) continue
    if (same(f[k], r[k])) out[k] = t[k]
    else if (isValues(f[k]) && isValues(t[k]) && isValues(r[k])) out[k] = mergeValues(f[k], t[k], out[k] as Values, r[k])
  }
  return out as T
}

// `first` in its order, and what only `second` has after the one it follows there.
function weave(first: string[], second: string[]): string[] {
  const all = [...first]
  second.forEach((id, i) => {
    if (!all.includes(id)) all.splice(i === 0 ? 0 : all.indexOf(second[i - 1]) + 1, 0, id)
  })
  return all
}

// Layers go one by one. A layer that either of us removed is gone, and the order is theirs unless
// I have changed it.
function mergeLayers(from: Layer[], theirs: Layer[], mine: Layer[]): Layer[] {
  const [f, t, m] = [from, theirs, mine].map((all) => new Map(all.map((l) => [l.id, l])))
  const ids = (all: Layer[], other: Map<string, Layer>) => all.map((l) => l.id).filter((id) => other.has(id))
  const mineIds = mine.map((l) => l.id).filter((id) => t.has(id) || !f.has(id))
  const theirIds = theirs.map((l) => l.id).filter((id) => m.has(id) || !f.has(id))
  const reordered = !same(ids(mine, f), ids(from, m))
  return (reordered ? weave(mineIds, theirIds) : weave(theirIds, mineIds)).map((id) => {
    const [old, their, my] = [f.get(id), t.get(id), m.get(id)]
    if (!my || !their || !old) return (my ?? their)!
    return same(old, their) ? my : mergeValues(old, their, my, newLayer(my.kind, id, my) as Layer)
  })
}

export const readOwnDesign = (d: Design) => readDesign(d) ?? d
export function mergeDesign(from: Design, theirs: Design, mine: Design): Design {
  const rest = (d: Design) => ({ ...d, layers: [] })
  return {
    ...mergeValues(rest(from), rest(theirs), rest(mine), readOwnDesign(rest(mine))),
    layers: same(from.layers, theirs.layers) ? mine.layers : mergeLayers(from.layers, theirs.layers, mine.layers),
  }
}

export const readOwnAutograph = (a: AutographDraft) => readAutograph(a) ?? a
export const mergeAutograph = (from: AutographDraft, theirs: AutographDraft, mine: AutographDraft) =>
  mergeValues(from, theirs, mine, readOwnAutograph(mine))

// ─── Saving ──────────────────────────────────────────────────────────────────

const QUIET = 2000 // ms without a change, then shared work is saved by itself
const SOON = 300 // the same after somebody else has saved, so that the one who saves more often doesn't keep the other waiting

// What both editors do with their work: it is saved by a button, and by itself when several people
// work on it. `now` is what the editor shows, `theirs` what is saved, and `rebase` changes
// every state the editor remembers.
export function useTogether<T extends object>({ saved, theirs, now, read, merge, rebase, send, hold = false }: {
  saved: SavedDesign
  theirs: T
  now: T
  read: (value: T) => T // as the server reads it
  merge: (from: T, theirs: T, mine: T) => T
  rebase: (to: (mine: T) => T) => void
  send: (value: T, submit: boolean, base: number) => Promise<{ updatedAt: number }>
  hold?: boolean // nothing is saved by itself for now
}) {
  const [base, setBase] = useState({ at: saved.updatedAt, value: theirs }) // what `now` was made from
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [failed, setFailed] = useState<T>() // couldn't be saved, so not tried again by itself
  const [again, setAgain] = useState<{ submit: boolean; at: number }>() // once the newer version is here
  const [late, setLate] = useState(false) // somebody else's version has come before mine was saved
  const [sent, setSent] = useState<{ at: number; text: string }>() // what was saved last
  const text = (value: T) => JSON.stringify(read(value))
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `read` is always the same function
  const dirty = useMemo(() => text(now) !== text(base.value), [now, base.value])
  const shared = saved.people.length > 0
  const open = saved.status === 'draft' || saved.status === 'returned'

  // Somebody else has saved. While my own is on its way, it isn't known yet whose version this is.
  if (!busy && saved.updatedAt > base.at) {
    rebase((mine) => merge(base.value, theirs, mine))
    setBase({ at: saved.updatedAt, value: theirs })
    setLate(dirty)
  }

  async function save(submit = false, byItself = false) {
    setBusy(true)
    setError('')
    setAgain(undefined)
    setLate(false)
    try {
      const { updatedAt } = await send(now, submit, base.at)
      setBase({ at: updatedAt, value: read(now) })
      setSent({ at: updatedAt, text: text(now) })
    } catch (e) {
      if (codeOf(e) !== 'design-changed') {
        setFailed(now)
        setError(errorText(e))
      } else if (!byItself) setAgain({ submit, at: base.at })
    }
    setBusy(false)
  }

  // Work that was sent in or approved is taken back by saving it, so that is left to the button.
  const byItself = shared && open && dirty && !hold && now !== failed
  const wait = busy ? null : again ? (base.at > again.at ? 0 : null) : byItself ? (late ? SOON : QUIET) : null
  useEffect(() => {
    if (wait === null) return
    const timer = setTimeout(() => save(again?.submit, !again), wait)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- counted again from every change
  }, [wait, now, base.at])

  useEffect(() => {
    if (!dirty) return
    const ask = (e: BeforeUnloadEvent) => e.preventDefault()
    addEventListener('beforeunload', ask)
    return () => removeEventListener('beforeunload', ask)
  }, [dirty])

  return {
    base, dirty, error, setError, save,
    busy: busy || !!again,
    // The server is older than the site and doesn't know some of the settings.
    dropped: sent?.at === saved.updatedAt && sent.text !== text(theirs),
  }
}
