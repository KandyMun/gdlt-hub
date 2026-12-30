import { useState } from 'react'
import { arrayRemove, arrayUnion, doc, getDoc, increment, updateDoc } from 'firebase/firestore'
import { db } from '../../shared/firebase'
import { useAuth } from '../../shared/AuthContext'
import { type Post } from './types'

// Saves the user's reaction. The count moves by what is stored now, not by what
// this page loaded earlier: Firestore rules refuse a count that doesn't follow
// the list of likes.
async function saveReaction(postId: string, uid: string, reaction: 'like' | 'dislike' | null) {
  const ref = doc(db, 'posts', postId)
  const stored = (await getDoc(ref)).data() as Post | undefined
  const before = stored?.likedBy?.includes(uid) ? 1 : 0
  const after = reaction === 'like' ? 1 : 0
  await updateDoc(ref, {
    likedBy: after ? arrayUnion(uid) : arrayRemove(uid),
    dislikedBy: reaction === 'dislike' ? arrayUnion(uid) : arrayRemove(uid),
    likeCount: increment(after - before),
  })
}

interface Props {
  post: Post
  frozen?: boolean
  size?: 'sm' | 'lg'
}

export default function LikeBar({ post, frozen, size = 'sm' }: Props) {
  const { user } = useAuth()
  const [liked, setLiked] = useState(user ? (post.likedBy?.includes(user.uid) ?? false) : false)
  const [disliked, setDisliked] = useState(user ? (post.dislikedBy?.includes(user.uid) ?? false) : false)
  const [likeCount, setLikeCount] = useState(post.likedBy?.length ?? 0)
  const [dislikeCount, setDislikeCount] = useState(post.dislikedBy?.length ?? 0)

  async function handleLike(e: React.MouseEvent) {
    e.stopPropagation()
    if (!user || frozen) return
    if (liked) {
      setLiked(false)
      setLikeCount((c) => c - 1)
      await saveReaction(post.id, user.uid, null)
    } else {
      setLiked(true)
      setLikeCount((c) => c + 1)
      if (disliked) { setDisliked(false); setDislikeCount((c) => c - 1) }
      await saveReaction(post.id, user.uid, 'like')
    }
  }

  async function handleDislike(e: React.MouseEvent) {
    e.stopPropagation()
    if (!user || frozen) return
    if (disliked) {
      setDisliked(false)
      setDislikeCount((c) => c - 1)
      await saveReaction(post.id, user.uid, null)
    } else {
      setDisliked(true)
      setDislikeCount((c) => c + 1)
      if (liked) { setLiked(false); setLikeCount((c) => c - 1); }
      await saveReaction(post.id, user.uid, 'dislike')
    }
  }

  const base = size === 'lg'
    ? 'flex items-center gap-2 text-lg px-3 py-1.5 rounded-lg transition-colors cursor-pointer'
    : 'flex items-center gap-1 text-sm transition-colors cursor-pointer'

  return (
    <div className="flex items-center gap-3">
      <button
        onClick={handleLike}
        className={`${base} ${liked ? 'text-violet-400' : 'text-neutral-500 hover:text-neutral-300'}`}
      >
        <span>▲</span>
        <span>{likeCount}</span>
      </button>
      <button
        onClick={handleDislike}
        className={`${base} ${disliked ? 'text-red-400' : 'text-neutral-500 hover:text-neutral-300'}`}
      >
        <span>▼</span>
        <span>{dislikeCount}</span>
      </button>
    </div>
  )
}
