import { useEffect, useState } from 'react'
import { useAuth } from '../../../shared/AuthContext'
import { useFileDrop } from '../../../shared/useFileDrop'
import { CARD_TYPES, cleanTypes } from '../rules'
import type { CardLevel } from '../data'
import { errorText } from '../text'
import { Button, panelCls } from '../ui'
import CardView from '../CardView'
import type { Pictures } from './design'
import { saveDesign, type SavedPictures } from './designs'
import { PICTURE_FILES, uploadPicture, VERSIONS, withPictures, type Uploaded, type Version } from './pictures'
import { wtxt } from './text'

// The types that can be looked at: they show on both versions.
const LOOKS = CARD_TYPES.filter((t) => !t.exclusive && !Object.values(VERSIONS).some((v) => v.type === t.id))

// The two versions of a level's card next to each other, as they look with these pictures.
// `children` goes under each.
export function PicturesView({ level, pictures, rarity, children }: {
  level: CardLevel
  pictures: Pictures
  rarity: string
  children?: (version: Version) => React.ReactNode
}) {
  const [types, setTypes] = useState<string[]>([])
  const shown = withPictures(level, pictures)
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-center gap-2 text-sm text-neutral-400">
        {wtxt.lookWith}
        {LOOKS.map((t) => (
          <Button
            key={t.id} className="px-3 py-1.5" look={types.includes(t.id) ? 'main' : 'plain'} aria-pressed={types.includes(t.id)}
            onClick={() => setTypes(types.includes(t.id) ? types.filter((x) => x !== t.id) : [...types, t.id])}
          >
            {t.name}
          </Button>
        ))}
      </div>
      <div className="grid sm:grid-cols-2 gap-6 w-full max-w-4xl mx-auto">
        {(Object.keys(VERSIONS) as Version[]).map((version) => {
          const { type } = VERSIONS[version]
          return (
            <section key={version} className={`${panelCls} flex flex-col gap-3`}>
              <h2 className="text-white font-semibold">{wtxt.versions[version].name}</h2>
              <div className="w-full max-w-80 mx-auto">
                <CardView
                  // The card remembers which pictures failed to load, so a new one starts over.
                  key={`${shown.customImage} ${shown.customFull}`}
                  card={{ levelId: level.levelId, rarity, types: cleanTypes(type ? [...types, type] : types) }}
                  copyId="7K3F-9QXM-2B8D" level={shown}
                />
              </div>
              {children?.(version)}
            </section>
          )
        })}
      </div>
    </div>
  )
}

function Upload({ version, address, onChange }: { version: Version; address: string | null; onChange: (address: string | null) => void }) {
  const { user } = useAuth()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [last, setLast] = useState<Uploaded>()
  async function upload(file: File | undefined) {
    if (!file || !user || busy) return
    setBusy(true)
    setError('')
    try {
      const done = await uploadPicture(file, user.uid, version)
      setLast(done)
      onChange(done.address)
    } catch (e) {
      setError(errorText(e))
    }
    setBusy(false)
  }
  const { dragging, dropProps } = useFileDrop(upload)
  const { width, height } = VERSIONS[version]
  const about = last?.address === address ? last : undefined
  return (
    <div {...dropProps} className={`rounded-lg border border-dashed p-3 flex flex-col gap-2 ${dragging ? 'border-violet-400 bg-violet-900/20' : 'border-neutral-700'}`}>
      <p className="text-neutral-200 text-sm font-semibold">{wtxt.format(width, height)}</p>
      <p className="text-neutral-400 text-xs">{wtxt.versions[version].hint}</p>
      <div className="flex flex-wrap gap-2">
        <label className="bg-violet-600 hover:bg-violet-500 text-white text-sm font-medium px-3 py-1.5 rounded-lg cursor-pointer">
          {busy ? wtxt.uploading : address ? wtxt.replace : wtxt.file}
          <input type="file" accept={PICTURE_FILES} disabled={busy} className="hidden"
            onChange={(e) => { upload(e.target.files?.[0]); e.target.value = '' }} />
        </label>
        {address && <Button className="px-3 py-1.5" onClick={() => onChange(null)}>{wtxt.takeOff}</Button>}
      </div>
      {about?.small && <p className="text-amber-300 text-xs">{wtxt.small}</p>}
      {about?.cut && <p className="text-amber-300 text-xs">{wtxt.cut[about.cut]}</p>}
      {error && <p className="text-red-400 text-sm">{error}</p>}
    </div>
  )
}

// The simple editor: pictures for a level's ordinary cards, nothing else about them changes.
export default function PicturesEditor({ saved, level, rarity }: { saved: SavedPictures; level: CardLevel; rarity: string }) {
  const [pictures, setPictures] = useState(saved.pictures)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const dirty = pictures.image !== saved.pictures.image || pictures.imageFull !== saved.pictures.imageFull
  const empty = !pictures.image && !pictures.imageFull

  useEffect(() => {
    if (!dirty) return
    const ask = (e: BeforeUnloadEvent) => e.preventDefault()
    addEventListener('beforeunload', ask)
    return () => removeEventListener('beforeunload', ask)
  }, [dirty])

  async function save(submit = false) {
    setBusy(true)
    setError('')
    try {
      await saveDesign({ id: saved.id, levelId: saved.levelId, pictures, submit })
    } catch (e) {
      setError(errorText(e))
    }
    setBusy(false)
  }
  return (
    <div className="flex flex-col gap-4">
      <div className={`${panelCls} flex flex-wrap items-center gap-2`}>
        <p className="text-neutral-400 text-sm flex-1 min-w-60">{wtxt.picturesIntro}</p>
        <span className={`text-sm ${dirty ? 'text-amber-300' : 'text-neutral-500'}`}>{dirty ? wtxt.unsaved : wtxt.saved}</span>
        <Button look="good" disabled={busy || !dirty} onClick={() => save()}>{busy ? wtxt.saving : wtxt.save}</Button>
        <Button look="main" disabled={busy || empty || (!dirty && (saved.status === 'submitted' || saved.status === 'approved'))} onClick={() => save(true)}>{wtxt.submit}</Button>
        {error && <p className="w-full text-red-400 text-sm">{error}</p>}
      </div>
      <p className="text-neutral-500 text-xs text-center"><span className="block text-neutral-200 text-sm font-medium">{wtxt.cardSize}</span>{wtxt.cardSizePictures}</p>
      <PicturesView level={level} pictures={pictures} rarity={rarity}>
        {(version) => <Upload version={version} address={pictures[version]} onChange={(address) => setPictures((p) => ({ ...p, [version]: address }))} />}
      </PicturesView>
    </div>
  )
}
