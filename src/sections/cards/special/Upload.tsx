import { useState } from 'react'
import { useAuth } from '../../../shared/AuthContext'
import { useFileDrop } from '../../../shared/useFileDrop'
import { errorText } from '../text'
import { wtxt } from './text'

// A button for a file, which can also be dropped on it.
export default function Upload({ label, accept, hint, onFile, children }: {
  label: string
  accept: string
  hint: string
  onFile: (file: File, uid: string, onConvert: () => void) => Promise<void> // `onConvert`: the server is changing the file
  children?: React.ReactNode // next to the button
}) {
  const { user } = useAuth()
  const [busy, setBusy] = useState(false)
  const [converts, setConverts] = useState(false)
  const [error, setError] = useState('')
  async function upload(file: File | undefined) {
    if (!file || !user || busy) return
    setBusy(true)
    setError('')
    try {
      await onFile(file, user.uid, () => setConverts(true))
    } catch (e) {
      setError(errorText(e))
    }
    setBusy(false)
    setConverts(false)
  }
  const { dragging, dropProps } = useFileDrop(upload)
  return (
    <div {...dropProps} className={`rounded-lg border border-dashed p-3 flex flex-col gap-2 ${dragging ? 'border-violet-400 bg-violet-900/20' : 'border-neutral-700'}`}>
      <div className="flex flex-wrap gap-2">
        <label className="bg-violet-600 hover:bg-violet-500 text-white text-sm font-medium px-3 py-1.5 rounded-lg cursor-pointer">
          {converts ? wtxt.converting : busy ? wtxt.uploading : label}
          <input type="file" accept={accept} disabled={busy} className="hidden"
            onChange={(e) => { upload(e.target.files?.[0]); e.target.value = '' }} />
        </label>
        {children}
      </div>
      <p className="text-neutral-500 text-xs">{hint}</p>
      {error && <p className="text-red-400 text-sm">{error}</p>}
    </div>
  )
}
