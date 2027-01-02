import { useState } from 'react'
import { RARITIES } from '../rules'
import { deleteCustomLevel, saveCards, toCardLevel, type CardLevel, type CustomLevel } from '../data'
import { errorText, txt } from '../text'
import { Button, Dialog, Select, inputCls } from '../ui'
import CardView from '../CardView'
import { PICTURE_FILES, uploadOnCard, uploadPicture, type Version } from '../special/pictures'
import Media from './Media'

const fieldCls = 'flex flex-col gap-1 text-xs text-neutral-400'
const fitted = (version: Version) => async (file: File, uid: string) => (await uploadPicture(file, uid, version)).address

// Everything staff can change on one level's cards, with a live preview. A level that isn't on the
// LTCL is described here too; without `level` it is a new one.
export default function CardEditor({ level: before, category, onClose }: {
  level?: CardLevel
  category?: { id: string; name: string } // where a new one goes
  onClose: () => void
}) {
  const level = before ?? toCardLevel(0, undefined, undefined)
  const custom = !before || before.custom
  const [id, setId] = useState(before ? String(before.levelId) : '')
  const [info, setInfo] = useState<Omit<CustomLevel, 'creators'> & { creators: string }>({
    name: before?.name ?? '', publisher: level.publisher, verifier: level.verifier, creators: level.creators.join(', '), isNong: level.isNong,
  })
  const [rarity, setRarity] = useState(level.rarity ?? '')
  const [image, setImage] = useState(level.customImage)
  const [imageFull, setImageFull] = useState(level.customFull)
  const [animation, setAnimation] = useState(level.animation)
  const [songName, setSongName] = useState(level.songName ?? '')
  const [releaseDate, setReleaseDate] = useState(level.releaseDate ?? '')
  const [description, setDescription] = useState(level.description ?? '')
  const [look, setLook] = useState('')
  const [busy, setBusy] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState('')

  const levelId = Number(id)
  const described: CustomLevel = { ...info, creators: info.creators.split(',').map((n) => n.trim()).filter(Boolean) }
  const shown = custom ? toCardLevel(levelId, undefined, { levelId, custom: { ...described, name: info.name || txt.newLevel } }) : level
  const preview: CardLevel = {
    ...level, ...(custom && { levelId, name: shown.name, publisher: info.publisher, creators: described.creators, verifier: info.verifier, isNong: info.isNong, custom, levelImages: shown.levelImages }),
    rarity: rarity || null, animation, songName, releaseDate, description, customImage: image, customFull: imageFull,
  }
  const ready = !custom || (/^[1-9]\d{0,11}$/.test(id) && !!info.name.trim())

  async function run(work: () => Promise<unknown>) {
    setBusy(true)
    setError('')
    try {
      await work()
      onClose()
    } catch (e) {
      setError(errorText(e))
      setBusy(false)
    }
  }
  const save = () => run(() => saveCards({
    cards: [{
      levelId, rarity: rarity || null, animation,
      // Only when changed: pictures from the workshop stay marked as made there.
      ...(image === level.customImage ? {} : { image }),
      ...(imageFull === level.customFull ? {} : { imageFull }),
      ...(custom && { custom: described }),
      songName: songName.trim() || null, releaseDate: releaseDate || null, description: description.trim() || null,
    }],
    ...(!before && { added: { category: category?.id ?? null } }),
  }))

  const word = (key: 'name' | 'publisher' | 'verifier' | 'creators', label: string) => (
    <label className={fieldCls}>
      {label}
      <input value={info[key]} maxLength={key === 'creators' ? 600 : 60} onChange={(e) => setInfo({ ...info, [key]: e.target.value })} className={inputCls} />
    </label>
  )
  return (
    <Dialog title={before?.name ?? (category ? `${txt.newLevel} · ${category.name}` : txt.newLevel)} onClose={onClose} wide>
      <div className="grid md:grid-cols-[minmax(0,18rem)_minmax(0,1fr)] gap-6 items-start">
        <div className="w-full max-w-[18rem] mx-auto flex flex-col gap-3">
          <CardView
            key={`${image}|${imageFull}|${animation}`}
            card={{ levelId: preview.levelId, rarity: rarity || 'common', types: look ? [look] : [] }}
            level={preview}
          />
          <p className="text-neutral-300 text-sm text-center">{txt.cardSize}</p>
          <Select label={txt.preview} value={look} onChange={setLook}
            options={[['', txt.noType], ['fullart', 'Pilna'], ...(animation ? [['special', 'Speciali'] as [string, string]] : [])]} />
        </div>
        <div className="flex flex-col gap-4">
          {custom && (
            <div className="grid sm:grid-cols-2 gap-4">
              <label className={fieldCls}>
                {txt.levelId}
                <input value={id} inputMode="numeric" disabled={!!before} maxLength={12} onChange={(e) => setId(e.target.value.replace(/\D/g, ''))} className={`${inputCls} disabled:opacity-60`} />
              </label>
              {word('name', txt.levelName)}
              {word('publisher', txt.levelPublisher)}
              {word('verifier', txt.levelVerifier)}
              <div className="sm:col-span-2">{word('creators', txt.levelCreators)}</div>
              <label className="flex items-center gap-2 text-sm text-neutral-300 sm:col-span-2">
                <input type="checkbox" checked={info.isNong} onChange={(e) => setInfo({ ...info, isNong: e.target.checked })} />
                {txt.levelNong}
              </label>
            </div>
          )}
          <Select label={txt.rarity} value={rarity} onChange={setRarity}
            options={[['', txt.noRarity], ...RARITIES.map((r): [string, string] => [r.id, r.name])]} />
          <Media label={txt.image} hint={custom ? txt.imageHintOwn : txt.imageHint} accept={PICTURE_FILES} upload={fitted('image')} url={image} onChange={setImage} onError={setError} />
          <Media label={txt.imageFull} hint={txt.imageFullHint} accept={PICTURE_FILES} upload={fitted('imageFull')} url={imageFull} onChange={setImageFull} onError={setError} />
          <Media label={txt.animation} hint={txt.animationHint} accept="image/*" upload={uploadOnCard} url={animation} onChange={setAnimation} onError={setError} />
          <label className={fieldCls}>
            {txt.songName}
            <input value={songName} maxLength={120} onChange={(e) => setSongName(e.target.value)} className={inputCls} />
          </label>
          <label className={fieldCls}>
            {txt.releaseDate}
            <input type="date" value={releaseDate} onChange={(e) => setReleaseDate(e.target.value)} className={inputCls} />
          </label>
          <label className={fieldCls}>
            {txt.description}
            <textarea value={description} maxLength={300} rows={3} onChange={(e) => setDescription(e.target.value)} className={inputCls} />
          </label>
          {error && <p className="text-red-400 text-sm">{error}</p>}
          {deleting ? (
            <div className="flex flex-wrap items-center justify-end gap-2">
              <p className="text-neutral-300 text-sm mr-auto">{txt.levelDeleteConfirm}</p>
              <Button onClick={() => setDeleting(false)}>{txt.cancel}</Button>
              <Button look="bad" disabled={busy} onClick={() => run(() => deleteCustomLevel({ levelId }))}>{txt.yesDelete}</Button>
            </div>
          ) : (
            <div className="flex justify-end gap-2">
              {before?.custom && <Button className="mr-auto" onClick={() => setDeleting(true)}>{txt.levelDelete}</Button>}
              <Button onClick={onClose}>{txt.cancel}</Button>
              <Button look="good" disabled={busy || !ready} onClick={save}>{busy ? txt.saving : txt.save}</Button>
            </div>
          )}
        </div>
      </div>
    </Dialog>
  )
}
