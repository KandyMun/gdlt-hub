import { useState } from 'react'

const TOGETHER = 800 // ms: changes of the same thing within this time are undone at once
const KEPT = 100

// A value whose changes can be undone. `mark` names what is being changed, so that dragging
// something or typing a word counts as one change.
export function useHistory<T>(first: T) {
  const [all, setAll] = useState<{ past: T[]; now: T; next: T[]; mark: string; at: number }>(
    { past: [], now: first, next: [], mark: '', at: 0 })
  return {
    now: all.now,
    change(to: (now: T) => T, mark = '') {
      const at = Date.now()
      setAll((h) => {
        const same = mark !== '' && mark === h.mark && at - h.at < TOGETHER
        return { past: same ? h.past : [...h.past, h.now].slice(-KEPT), now: to(h.now), next: [], mark, at }
      })
    },
    // Somebody else's change goes into all of it, so that undoing takes back only one's own.
    rebase(to: (state: T) => T) {
      setAll((h) => ({ ...h, past: h.past.map(to), now: to(h.now), next: h.next.map(to) }))
    },
    undo: all.past.length === 0 ? undefined : () => setAll((h) => (
      h.past.length ? { past: h.past.slice(0, -1), now: h.past.at(-1)!, next: [h.now, ...h.next], mark: '', at: 0 } : h)),
    redo: all.next.length === 0 ? undefined : () => setAll((h) => (
      h.next.length ? { past: [...h.past, h.now], now: h.next[0], next: h.next.slice(1), mark: '', at: 0 } : h)),
  }
}
