import { useEffect, useState } from 'react'
import { doc, getDoc, serverTimestamp, type Timestamp, type WriteBatch } from 'firebase/firestore'
import { db } from '../../shared/firebase'
import { useAuth } from '../../shared/AuthContext'

// How long a member waits between two posts or two comments. firestore.rules hold them to it
// (`cooldowns`), so keep these seconds the same as there.
const SECONDS = { post: 90, comment: 10 } as const
type Kind = keyof typeof SECONDS

// Has to go in the same batch as the new post or comment: the rules let in only the one
// that is named here. A comment is named by its post too: `postId/commentId`.
export function stamp(batch: WriteBatch, uid: string, kind: Kind, id: string) {
  batch.set(doc(db, 'cooldowns', uid), { [kind]: { id, at: serverTimestamp() } }, { merge: true })
}

// Seconds left to wait, counting down, and what to call after posting.
export function useCooldown(kind: Kind): [left: number, restart: () => void] {
  const { user } = useAuth()
  const uid = user?.uid
  const [left, setLeft] = useState(0)

  useEffect(() => {
    if (!uid) return
    let active = true
    getDoc(doc(db, 'cooldowns', uid)).then((snap) => {
      const at = (snap.data()?.[kind]?.at as Timestamp | undefined)?.toMillis() ?? 0
      const wait = Math.ceil(SECONDS[kind] - (Date.now() - at) / 1000)
      if (active) setLeft(Math.min(Math.max(wait, 0), SECONDS[kind]))
    }).catch(() => {}) // the rules still hold
    return () => { active = false }
  }, [uid, kind])

  useEffect(() => {
    if (left <= 0) return
    const timer = setTimeout(() => setLeft((s) => s - 1), 1000)
    return () => clearTimeout(timer)
  }, [left])

  return [left, () => setLeft(SECONDS[kind])]
}
