import { useState } from 'react'
import { useAuth } from '../../../shared/AuthContext'
import { useFileDrop } from '../../../shared/useFileDrop'
import { errorText, txt } from '../text'

// A picture or animation: upload by click or by dropping a file.
export default function Media({ label, hint, url, upload: send, accept, onChange, onError }: {
  label: string
  hint: string
  upload: (file: File, uid: string) => Promise<string>
  accept: string
  url: string | null
  onChange: (url: string | null) => void
  onError: (message: string) => void
}) {
  const { user } = useAuth()
  const [busy, setBusy] = useState(false)
  async function upload(file: File | undefined) {
    if (!file || !user) return
    setBusy(true)
    onError('')
    try {
      onChange(await send(file, user.uid))
    } catch (e) {
      onError(errorText(e))
    }
    setBusy(false)
  }
  const { dragging, dropProps } = useFileDrop(upload)
  return (
    <div {...dropProps} className={`rounded-lg border border-dashed p-3 ${dragging ? 'border-violet-400 bg-violet-900/20' : 'border-neutral-700'}`}>
      <p className="text-neutral-300 text-sm font-medium">{label}</p>
      <p className="text-neutral-500 text-xs mt-0.5 mb-2">{hint}</p>
      <div className="flex items-center gap-3">
        {url && <img src={url} alt="" className="w-14 h-14 object-cover rounded" />}
        <label className="bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-xs px-3 py-2 rounded-lg cursor-pointer">
          {busy ? txt.uploading : txt.upload}
          <input type="file" accept={accept} disabled={busy} className="hidden"
            onChange={(e) => { upload(e.target.files?.[0]); e.target.value = '' }} />
        </label>
        {url && <button type="button" onClick={() => onChange(null)} className="text-xs text-neutral-400 hover:text-red-400">{txt.remove}</button>}
      </div>
    </div>
  )
}
