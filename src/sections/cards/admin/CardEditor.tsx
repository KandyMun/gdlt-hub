import { useState } from 'react'
import { useAuth } from '../../../shared/AuthContext'
import { useFileDrop } from '../../../shared/useFileDrop'
import { RARITIES } from '../rules'
import { saveCards, uploadCardMedia, type CardLevel } from '../data'
import { errorText, txt } from '../text'
import { Button, Dialog, Select, inputCls } from '../ui'
import CardView from '../CardView'
import { PICTURE_FILES, uploadPicture, type Version } from '../special/pictures'

// A picture or animation: upload by click or by dropping a file.
function Media({ label, hint, url, version, onChange, onError }: {
  label: string
  hint: string
  version?: Version // a picture for these cards, fitted to them; otherwise uploaded as it is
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
      onChange(version ? (await uploadPicture(file, user.uid, version)).address : await uploadCardMedia(file, user.uid))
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
          <input type="file" accept={version ? PICTURE_FILES : 'image/*'} disabled={busy} className="hidden"
            onChange={(e) => { upload(e.target.files?.[0]); e.target.value = '' }} />
        </label>
        {url && <button type="button" onClick={() => onChange(null)} className="text-xs text-neutral-400 hover:text-red-400">{txt.remove}</button>}
      </div>
    </div>
  )
}

// Everything staff can change on one level's cards, with a live preview.
export default function CardEditor({ level, onClose }: { level: CardLevel; onClose: () => void }) {
  const [rarity, setRarity] = useState(level.rarity ?? '')
  const [image, setImage] = useState(level.customImage)
  const [imageFull, setImageFull] = useState(level.customFull)
  const [animation, setAnimation] = useState(level.animation)
  const [songName, setSongName] = useState(level.songName ?? '')
  const [releaseDate, setReleaseDate] = useState(level.releaseDate ?? '')
  const [description, setDescription] = useState(level.description ?? '')
  const [look, setLook] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const preview: CardLevel = {
    ...level, rarity: rarity || null, animation, songName, releaseDate, description,
    customImage: image, customFull: imageFull,
  }

  async function save() {
    setBusy(true)
    setError('')
    try {
      await saveCards({
        cards: [{
          levelId: level.levelId, rarity: rarity || null, animation,
          // Only when changed: pictures from the workshop stay marked as made there.
          ...(image === level.customImage ? {} : { image }),
          ...(imageFull === level.customFull ? {} : { imageFull }),
          songName: songName.trim() || null, releaseDate: releaseDate || null, description: description.trim() || null,
        }],
      })
      onClose()
    } catch (e) {
      setError(errorText(e))
      setBusy(false)
    }
  }

  const field = 'flex flex-col gap-1 text-xs text-neutral-400'
  return (
    <Dialog title={level.name} onClose={onClose} wide>
      <div className="grid md:grid-cols-[minmax(0,18rem)_minmax(0,1fr)] gap-6 items-start">
        <div className="w-full max-w-[18rem] mx-auto flex flex-col gap-3">
          <CardView
            key={`${image}|${imageFull}|${animation}`}
            card={{ levelId: level.levelId, rarity: rarity || 'common', types: look ? [look] : [] }}
            level={preview}
          />
          <p className="text-neutral-300 text-sm text-center">{txt.cardSize}</p>
          <Select label={txt.preview} value={look} onChange={setLook}
            options={[['', txt.noType], ['fullart', 'Pilna'], ...(animation ? [['special', 'Speciali'] as [string, string]] : [])]} />
        </div>
        <div className="flex flex-col gap-4">
          <Select label={txt.rarity} value={rarity} onChange={setRarity}
            options={[['', txt.noRarity], ...RARITIES.map((r): [string, string] => [r.id, r.name])]} />
          <Media label={txt.image} hint={txt.imageHint} version="image" url={image} onChange={setImage} onError={setError} />
          <Media label={txt.imageFull} hint={txt.imageFullHint} version="imageFull" url={imageFull} onChange={setImageFull} onError={setError} />
          <Media label={txt.animation} hint={txt.animationHint} url={animation} onChange={setAnimation} onError={setError} />
          <label className={field}>
            {txt.songName}
            <input value={songName} maxLength={120} onChange={(e) => setSongName(e.target.value)} className={inputCls} />
          </label>
          <label className={field}>
            {txt.releaseDate}
            <input type="date" value={releaseDate} onChange={(e) => setReleaseDate(e.target.value)} className={inputCls} />
          </label>
          <label className={field}>
            {txt.description}
            <textarea value={description} maxLength={300} rows={3} onChange={(e) => setDescription(e.target.value)} className={inputCls} />
          </label>
          {error && <p className="text-red-400 text-sm">{error}</p>}
          <div className="flex justify-end gap-2">
            <Button onClick={onClose}>{txt.cancel}</Button>
            <Button look="good" disabled={busy} onClick={save}>{busy ? txt.saving : txt.save}</Button>
          </div>
        </div>
      </div>
    </Dialog>
  )
}
