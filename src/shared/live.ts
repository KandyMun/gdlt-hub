import { useSyncExternalStore } from 'react'
import { collection, doc, onSnapshot, type DocumentData, type DocumentReference, type DocumentSnapshot, type Query, type QuerySnapshot } from 'firebase/firestore'
import { db } from './firebase'

// Live data that several pages show. The database counts every document it sends, so going to another
// page and back shouldn't ask for all of them again: each list is asked for once, whoever shows it
// shares it, and it is kept for a while after nobody does. Only what changes is sent meanwhile.

const KEPT = 10 * 60 * 1000 // ms after the last one that shows it is gone

export interface Live<T> {
  subscribe: (onChange: () => void) => () => void
  get: () => T | undefined // undefined while loading
}

function make<T>(listen: (set: (value: T) => void, failed: (e: Error) => void) => () => void): Live<T> {
  const shown = new Set<() => void>()
  let value: T | undefined
  let stop: (() => void) | undefined
  let late: ReturnType<typeof setTimeout> | undefined
  const end = () => {
    stop?.()
    stop = value = undefined
  }
  return {
    get: () => value,
    subscribe(onChange) {
      clearTimeout(late)
      shown.add(onChange)
      stop ??= listen(
        (v) => { value = v; shown.forEach((f) => f()) },
        // The database has stopped sending it. What is there stays, and the next page asks again.
        (e) => { console.error(e); stop = undefined },
      )
      return () => {
        shown.delete(onChange)
        if (!shown.size) late = setTimeout(end, KEPT)
      }
    },
  }
}

// One for each text that `nameOf` gives, such as the id of whose data it is.
function kept<A extends unknown[], T>(nameOf: (...of: A) => string, listen: (...of: A) => Parameters<typeof make<T>>[0]) {
  const all = new Map<string, Live<T>>()
  return (...of: A): Live<T> => {
    const name = nameOf(...of)
    let found = all.get(name)
    if (!found) all.set(name, found = make(listen(...of)))
    return found
  }
}

// `query` and `read` may get something to tell several of them apart, such as whose data it is.
export const liveList = <A extends string[], T>(query: (...of: A) => Query, read: (snap: QuerySnapshot, ...of: A) => T) =>
  kept<A, T>((...of) => of.join(' '), (...of) => (set, failed) => onSnapshot(query(...of), (snap) => set(read(snap, ...of)), failed))
export const liveDoc = <A extends string[], T>(ref: (...of: A) => DocumentReference, read: (snap: DocumentSnapshot, ...of: A) => T) =>
  kept<A, T>((...of) => of.join(' '), (...of) => (set, failed) => onSnapshot(ref(...of), (snap) => set(read(snap, ...of)), failed))

// A whole collection that the server also keeps in one document (functions/src/joint.ts), which counts
// as one. It is a second or so behind: what staff edit is read from the collection itself.
export function liveJoint<T>(name: 'levels' | 'cards', read: (all: [id: string, data: DocumentData][]) => T) {
  const itself = liveList(() => collection(db, name), (snap) => read(snap.docs.map((d) => [d.id, d.data()])))
  const joint = make<T>((set, failed) => {
    let other: (() => void) | undefined // while there is no such document, or the database doesn't show it
    const instead = () => {
      other ??= itself().subscribe(() => { const now = itself().get(); if (now !== undefined) set(now) })
      const now = itself().get()
      if (now !== undefined) set(now)
    }
    const stop = onSnapshot(doc(db, 'joint', name), (snap) => {
      const list = snap.data()?.list
      if (!list) return instead()
      other?.()
      other = undefined
      set(read(Object.entries(JSON.parse(list))))
    }, (e) => { if (e.code === 'permission-denied') instead(); else failed(e) })
    return () => { stop(); other?.() }
  })
  return (now: boolean): Live<T> => (now ? itself() : joint)
}

const NOTHING: Live<never> = { subscribe: () => () => {}, get: () => undefined }

// Undefined while it is loading, and when there is nothing to ask for.
export function useLive<T>(live: Live<T> | null): T | undefined {
  const { subscribe, get } = live ?? (NOTHING as Live<T>)
  return useSyncExternalStore(subscribe, get)
}
