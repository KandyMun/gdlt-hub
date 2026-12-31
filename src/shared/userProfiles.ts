import { useEffect, useState } from 'react'
import { collection, query, where, getDocs } from 'firebase/firestore'
import { db } from './firebase'

export interface PublicProfile {
  uid: string
  username: string
  displayName?: string
  photoURL?: string
  about?: string
  socials?: Record<string, string>
  customLinks?: { label: string; url: string }[]
  ltclBackgroundLevelId?: number | null // chosen LTCL profile background level
}

// Module-level caches so the feed doesn't refetch the same author repeatedly.
// `resolved` holds successful lookups (including genuine "no such user" nulls)
// and lets components render a known avatar synchronously on first paint.
// `inflight` dedupes concurrent requests. Errors are NOT cached, so a transient
// failure on a cold load retries instead of leaving the avatar blank forever.
const resolved = new Map<string, PublicProfile | null>()
const inflight = new Map<string, Promise<PublicProfile | null>>()

const norm = (u: string) => u.toLowerCase().trim()

// Names asked for at the same moment, such as those on a page full of cards, go in one query:
// it is faster, and names that nobody on the site has then cost no reads.
const AT_ONCE = 30 // the most that Firestore takes
let next: { keys: string[]; found: Promise<Map<string, PublicProfile>> } | null = null
function askTogether(key: string): Promise<Map<string, PublicProfile>> {
  if (!next || next.keys.length >= AT_ONCE) {
    const mine: string[] = []
    const found = new Promise((done) => setTimeout(done)).then(async () => {
      if (next?.keys === mine) next = null
      const snap = await getDocs(query(collection(db, 'users'), where('username', 'in', mine)))
      return new Map(snap.docs.map((d) => [d.data().username as string, { uid: d.id, ...d.data() } as PublicProfile]))
    })
    next = { keys: mine, found }
  }
  next.keys.push(key)
  return next.found
}

export function fetchProfileByUsername(username: string): Promise<PublicProfile | null> {
  const key = norm(username)
  if (resolved.has(key)) return Promise.resolve(resolved.get(key)!)
  if (inflight.has(key)) return inflight.get(key)!

  const p = (async () => {
    try {
      const profile = (await askTogether(key)).get(key) ?? null
      resolved.set(key, profile) // cache successful result (incl. genuine null)
      return profile
    } catch {
      return null // don't cache errors → retryable on the next mount
    } finally {
      inflight.delete(key)
    }
  })()

  inflight.set(key, p)
  return p
}

// The name a member chose to be shown by, if it is known already.
export const knownName = (username: string): string | undefined => resolved.get(norm(username))?.displayName || undefined

// What to show for each of these names: what its member chose, or else the name itself.
export function useDisplayNames(usernames: string[]): string[] {
  const all = usernames.join('\n')
  const [, showAgain] = useState(0)
  useEffect(() => {
    const missing = all.split('\n').filter((u) => u.trim() && !resolved.has(norm(u)))
    if (!missing.length) return
    let active = true
    Promise.all(missing.map(fetchProfileByUsername)).then(() => { if (active) showAgain((n) => n + 1) })
    return () => { active = false }
  }, [all])
  return usernames.map((u) => knownName(u) ?? u)
}

// Call after a profile edit so the cached copy reflects the new avatar/about.
export function invalidateProfile(username: string) {
  const key = norm(username)
  resolved.delete(key)
  inflight.delete(key)
}

export function useProfile(username?: string): PublicProfile | null {
  const [profile, setProfile] = useState<PublicProfile | null>(() => {
    const key = username ? norm(username) : undefined
    return key && resolved.has(key) ? resolved.get(key)! : null
  })

  useEffect(() => {
    if (!username) {
      setProfile(null)
      return
    }
    let active = true
    fetchProfileByUsername(username).then((p) => {
      if (active) setProfile(p)
    })
    return () => {
      active = false
    }
  }, [username])

  return profile
}
