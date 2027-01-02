import { onDocumentWritten } from 'firebase-functions/v2/firestore'
import { db } from '../firebase'
import { CARDS_REGION } from '../cards/rules'

// What follows from a comment under a freepost: the number of comments on the post, and the
// notifications. Members can't write either of them (firestore.rules), so nobody can send
// notifications without a comment, and those wait for the cooldown.

const MENTIONS = 5 // people one comment can notify by @username

export const onComment = onDocumentWritten(
  { region: CARDS_REGION, document: 'posts/{postId}/comments/{commentId}' },
  async (event) => {
    const [before, after] = [event.data?.before, event.data?.after]
    if (before?.exists === after?.exists) return // only edited
    const { postId, commentId } = event.params
    const postRef = db.collection('posts').doc(postId)

    // Counted anew every time, so that it can't drift from what is there.
    const post = await db.runTransaction(async (tx) => {
      const snap = await tx.get(postRef)
      if (!snap.exists) return null // the post was deleted
      const count = (await tx.get(postRef.collection('comments').count())).data().count
      if (count !== snap.data()!.commentCount) tx.update(postRef, { commentCount: count })
      return snap.data()!
    })
    const comment = after?.data()
    if (!post || !comment) return

    const { authorId, authorUsername } = comment
    const text = String(comment.text)
    const notify = (type: 'comment' | 'mention', userId: string) =>
      // Named after the comment, so that a repeated run doesn't notify twice.
      db.collection('notifications').doc(`${type}-${commentId}-${userId}`).set({
        type, userId, postId, postTitle: post.title, commenterUsername: authorUsername,
        commentPreview: text.trim().slice(0, 80), createdAt: Date.now(), read: false,
      })

    if (post.authorId && post.authorId !== authorId) await notify('comment', post.authorId)
    const names = [...new Set([...text.matchAll(/@([a-zA-Z0-9_]+)/g)].map((m) => m[1].toLowerCase()))]
    for (const name of names.filter((n) => n !== authorUsername).slice(0, MENTIONS)) {
      const found = (await db.collection('users').where('username', '==', name).limit(1).get()).docs[0]
      if (found && found.id !== authorId) await notify('mention', found.id)
    }
  },
)
