import { useState, useRef } from 'react'
import { collection, doc, writeBatch } from 'firebase/firestore'
import { db } from '../../shared/firebase'
import { isPicture, uploadDaily } from '../../shared/dailyUpload'
import { useAuth } from '../../shared/AuthContext'
import { useI18n } from '../../shared/i18n'
import { stamp, useCooldown } from './cooldown'

interface Props {
  onClose: () => void
  onPosted: () => void
}

const MAX_SIZE = 15 * 1024 * 1024

export default function NewPostModal({ onClose, onPosted }: Props) {
  const { user, profile } = useAuth()
  const { t } = useI18n()
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [isVideo, setIsVideo] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [dragging, setDragging] = useState(false)
  const [cooldownLeft] = useCooldown('post')
  const fileRef = useRef<HTMLInputElement>(null)

  function processFile(f: File) {
    if (f.size > MAX_SIZE) {
      setError(t.new_post_err_size)
      return
    }
    if (!isPicture(f.type) && !f.type.startsWith('video/')) {
      setError(t.new_post_err_type)
      return
    }
    const url = URL.createObjectURL(f)
    if (f.type.startsWith('video/')) {
      setError('')
      setFile(f)
      setPreview(url)
      setIsVideo(true)
      return
    }
    const img = new Image()
    img.onload = () => {
      if (img.width > 5000 || img.height > 5000) {
        setError(t.new_post_err_dimensions)
        URL.revokeObjectURL(url)
        return
      }
      setError('')
      setFile(f)
      setPreview(url)
      setIsVideo(false)
    }
    img.src = url
  }

  function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]
    if (f) processFile(f)
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault()
    setDragging(false)
    const f = e.dataTransfer.files?.[0]
    if (f) processFile(f)
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!file || !user) return
    if (cooldownLeft > 0) return
    setError('')
    setLoading(true)
    try {
      const { url: imageUrl, path: storagePath } = await uploadDaily('posts', user.uid, file, file.type)
      const post = doc(collection(db, 'posts'))
      const batch = writeBatch(db)
      batch.set(post, {
        title,
        description,
        imageUrl,
        storagePath,
        isVideo,
        commentCount: 0,
        likeCount: 0,
        authorId: user.uid,
        authorUsername: profile?.username ?? user.email?.split('@')[0] ?? '',
        createdAt: Date.now(),
      })
      stamp(batch, user.uid, 'post', post.id)
      await batch.commit()
      onPosted()
      onClose()
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : t.new_post_err_upload
      setError(message === 'too-many-files' ? t.new_post_err_many : message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
      <div className="bg-neutral-900 rounded-2xl w-full max-w-lg shadow-2xl">
        <div className="flex items-center justify-between p-6 border-b border-neutral-800">
          <h2 className="text-lg font-semibold text-white">{t.new_post_title}</h2>
          <button onClick={onClose} className="text-neutral-400 hover:text-white text-xl leading-none">✕</button>
        </div>
        <form onSubmit={handleSubmit} className="p-6 flex flex-col gap-4">
          <div
            onClick={() => fileRef.current?.click()}
            onDrop={handleDrop}
            onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
            onDragLeave={() => setDragging(false)}
            className={`border-2 border-dashed rounded-xl cursor-pointer flex items-center justify-center h-48 overflow-hidden transition-colors ${dragging ? 'border-violet-400 bg-violet-950/30' : 'border-neutral-700 hover:border-violet-500'}`}
          >
            {preview ? (
              isVideo ? (
                <video src={preview} className="h-full w-full object-cover rounded-xl" muted />
              ) : (
                <img src={preview} alt="preview" className="h-full w-full object-cover rounded-xl" />
              )
            ) : (
              <span className="text-neutral-500 text-sm">{t.new_post_drop_hint}</span>
            )}
          </div>
          <input ref={fileRef} type="file" accept="image/*,video/*" onChange={handleFile} className="hidden" />
          <input
            type="text"
            placeholder={t.new_post_title_placeholder}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={200}
            required
            className="bg-neutral-800 text-white rounded-lg px-4 py-2.5 outline-none focus:ring-2 focus:ring-violet-500 placeholder:text-neutral-500"
          />
          <textarea
            placeholder={t.new_post_desc_placeholder}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={5000}
            rows={3}
            className="bg-neutral-800 text-white rounded-lg px-4 py-2.5 outline-none focus:ring-2 focus:ring-violet-500 placeholder:text-neutral-500 resize-none"
          />
          {error && <p className="text-red-400 text-sm">{error}</p>}
          <button
            type="submit"
            disabled={loading || !file || !title || cooldownLeft > 0}
            className="bg-violet-600 hover:bg-violet-500 disabled:opacity-40 text-white font-medium rounded-lg py-2.5 transition-colors"
          >
            {loading ? t.new_post_uploading : cooldownLeft > 0 ? t.new_post_cooldown(cooldownLeft) : t.new_post_submit}
          </button>
        </form>
      </div>
    </div>
  )
}
