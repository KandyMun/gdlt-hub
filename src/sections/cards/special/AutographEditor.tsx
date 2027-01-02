import { useMemo, useRef, useState } from 'react'
import { useAuth } from '../../../shared/AuthContext'
import { useFileDrop } from '../../../shared/useFileDrop'
import { hasSpecialCard } from '../rules'
import { typeNames, type CardLevel } from '../data'
import { errorText } from '../text'
import { Button, Select, panelCls } from '../ui'
import CardView from '../CardView'
import Arrange from './Arrange'
import { Num } from './controls'
import { CARD_H, CARD_W, MARK_MAX, MARK_MIN, newLayer, readMark, RUN_MAX, SIGNED_TYPES, type AutographDraft, type Mark } from './design'
import { saveDesign, useMyDesigns, type SavedAutograph } from './designs'
import { boxOf } from './lines'
import { MARK_FILES, uploadMark } from './pictures'
import SoundField from './SoundField'
import { wtxt } from './text'
import { mergeAutograph, readOwnAutograph, useTogether } from './together'

const FIRST_SIZE = 320 // of the longer side

// The card with the autograph on it, as its owners will see it. `children` lie over it.
export function AutographView({ level, autograph, rarity, children }: {
  level: CardLevel
  autograph: AutographDraft
  rarity: string
  children?: React.ReactNode
}) {
  return (
    <div className="relative mx-auto" style={{ width: 'min(100%, 30rem, calc((100dvh - 16rem) * 660 / 924))', minWidth: 'min(100%, 16rem)' }}>
      <CardView card={{ levelId: level.levelId, rarity, types: [autograph.type] }} copyId="7K3F-9QXM-2B8D" level={level} mark={autograph.mark} playing />
      {children}
    </div>
  )
}

// The same card as small as in the collection, where the autograph has to be readable too.
export function SmallAutograph({ level, autograph, rarity }: { level: CardLevel; autograph: AutographDraft; rarity: string }) {
  return (
    <div className="w-44 shrink-0 mx-auto flex flex-col gap-2 text-center">
      <p className="text-neutral-200 text-sm font-medium">{wtxt.smallCard}</p>
      <CardView card={{ levelId: level.levelId, rarity, types: [autograph.type] }} copyId="7K3F-9QXM-2B8D" level={level} mark={autograph.mark} />
      <p className="text-neutral-500 text-xs">{wtxt.smallCardHint}</p>
    </div>
  )
}

// The same picture in place of another one, or the first one. It takes the same place and size.
function put(picture: Pick<Mark, 'src' | 'video' | 'still' | 'w' | 'h'>, old: Mark | null): Mark {
  const times = (old ? Math.max(old.w, old.h) : FIRST_SIZE) / Math.max(picture.w, picture.h)
  const [w, h] = [picture.w * times, picture.h * times]
  const [cx, cy] = old ? [old.x + old.w / 2, old.y + old.h / 2] : [CARD_W / 2, CARD_H / 2]
  const mark = { ...picture, w, h, x: cx - w / 2, y: cy - h / 2, turn: old?.turn ?? 0 }
  return readMark(mark) ?? mark
}

// Where a level's creator or verifier puts an autograph on its card.
export default function AutographEditor({ saved, level, rarity }: { saved: SavedAutograph; level: CardLevel; rarity: string }) {
  const { user } = useAuth()
  const [draft, setDraft] = useState(saved.autograph)
  const [arranging, setArranging] = useState(true)
  const [picked, setPicked] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [converts, setConverts] = useState(false)
  const [opaque, setOpaque] = useState('') // address of an uploaded picture that has a background
  const { dirty, busy: saving, error, setError, save } = useTogether({
    saved, theirs: saved.autograph, now: draft, read: readOwnAutograph, merge: mergeAutograph, rebase: setDraft,
    send: (value, submit, base) => saveDesign({ id: saved.id, levelId: saved.levelId, autograph: value, submit, base }),
  })
  const busy = uploading || saving
  const preview = useRef<HTMLDivElement>(null)
  const { mark } = draft

  // The ones this person has used on other cards.
  const works = useMyDesigns(user?.uid)
  const mine = useMemo(() => new Map((works ?? []).flatMap((d) => (d.autograph?.mark ? [[d.autograph.mark.src, { ...d.autograph, mark: d.autograph.mark }] as const] : []))), [works])

  const set = (part: Partial<AutographDraft>) => setDraft((d) => ({ ...d, ...part }))
  const setMark = (to: (mark: Mark) => Partial<Mark>) => setDraft((d) => (d.mark ? { ...d, mark: readMark({ ...d.mark, ...to(d.mark) }) ?? d.mark } : d))
  const longer = mark ? Math.max(mark.w, mark.h) : 0
  const resize = (size: number) => setMark((m) => {
    const times = size / Math.max(m.w, m.h)
    return { w: m.w * times, h: m.h * times, x: m.x + (m.w * (1 - times)) / 2, y: m.y + (m.h * (1 - times)) / 2 }
  })

  async function upload(file: File | undefined) {
    if (!file || !user || uploading) return
    setUploading(true)
    setError('')
    try {
      const done = await uploadMark(file, user.uid, () => setConverts(true))
      setOpaque(done.opaque ? done.src : '')
      setDraft((d) => ({ ...d, mark: put(done, d.mark) }))
      setPicked(true)
    } catch (e) {
      setError(errorText(e))
    }
    setUploading(false)
    setConverts(false)
  }
  const { dragging, dropProps } = useFileDrop(upload)

  const layer = useMemo(() => mark && newLayer('picture', 'mark', mark), [mark])
  const types = SIGNED_TYPES.filter((t) => t !== 'special' || hasSpecialCard(level) || t === draft.type)
  const possible = draft.type !== 'special' || hasSpecialCard(level)
  const tab = (on: boolean) => `px-3 py-1.5 rounded-lg text-sm font-medium ${on ? 'bg-violet-600 text-white' : 'text-neutral-400 hover:text-white'}`
  const heading = 'text-white font-semibold text-sm'
  return (
    <div className="flex flex-col gap-4">
      <div className={`${panelCls} flex flex-wrap items-center gap-2`}>
        <p className="text-neutral-400 text-sm flex-1 min-w-60">{wtxt.autographIntro}</p>
        <span className={`text-sm ${dirty ? 'text-amber-300' : 'text-neutral-500'}`}>{dirty ? wtxt.unsaved : wtxt.saved}</span>
        <Button look="good" disabled={busy || !dirty} onClick={() => save()}>{saving ? wtxt.saving : wtxt.save}</Button>
        <Button look="main" disabled={busy || !mark || !possible || (!dirty && saved.status === 'submitted')} onClick={() => save(true)}>{wtxt.submit}</Button>
        {error && <p className="w-full text-red-400 text-sm">{error}</p>}
      </div>

      <div className="grid gap-4 items-start lg:grid-cols-[minmax(0,1fr)_24rem]">
        <section className="flex flex-col items-center gap-3 lg:sticky lg:top-20 min-w-0">
          <div className="flex gap-1 rounded-xl bg-neutral-900 p-1">
            <button type="button" aria-pressed={arranging} className={tab(arranging)} onClick={() => setArranging(true)}>{wtxt.arrange}</button>
            <button type="button" aria-pressed={!arranging} className={tab(!arranging)} onClick={() => setArranging(false)}>{wtxt.look}</button>
          </div>
          <p className="text-neutral-200 text-sm font-medium">{wtxt.cardSize}</p>
          <div className="w-full flex flex-col xl:flex-row xl:items-start gap-6">
            <div ref={preview} className="w-full min-w-0">
              <AutographView level={level} autograph={draft} rarity={rarity}>
                {arranging && ( // also with nothing on the card yet: it keeps the card from turning
                  <Arrange
                    whole layers={layer ? [layer] : []} picked={(picked && layer) || undefined} boxOf={(l) => boxOf(l, preview.current)}
                    onPick={(id) => setPicked(id !== null)} onPlace={(_, place) => setMark(() => place)}
                  />
                )}
              </AutographView>
            </div>
            <SmallAutograph level={level} autograph={draft} rarity={rarity} />
          </div>
          <p className="text-neutral-500 text-xs text-center max-w-md">{wtxt.cardSizeMark}</p>
          <p className="text-neutral-500 text-xs text-center max-w-md">{!mark ? wtxt.autographFirst : arranging ? wtxt.markHint : wtxt.lookHint}</p>
        </section>

        <section className={`${panelCls} flex flex-col gap-4`}>
          <div className="flex flex-col gap-2">
            <h2 className={heading}>{wtxt.autographFile}</h2>
            <div {...dropProps} className={`rounded-lg border border-dashed p-3 flex flex-col gap-2 ${dragging ? 'border-violet-400 bg-violet-900/20' : 'border-neutral-700'}`}>
              <label className="self-start bg-violet-600 hover:bg-violet-500 text-white text-sm font-medium px-3 py-1.5 rounded-lg cursor-pointer">
                {converts ? wtxt.converting : uploading ? wtxt.uploading : mark ? wtxt.replace : wtxt.file}
                <input type="file" accept={MARK_FILES} disabled={uploading} className="hidden"
                  onChange={(e) => { upload(e.target.files?.[0]); e.target.value = '' }} />
              </label>
              <p className="text-neutral-500 text-xs">{wtxt.autographFileHint}</p>
              {opaque !== '' && opaque === mark?.src && <p className="text-amber-300 text-xs">{wtxt.autographOpaque}</p>}
            </div>
            {mine.size > 0 && (
              <>
                <p className="text-neutral-400 text-xs">{wtxt.autographMine}</p>
                <div className="flex flex-wrap gap-2">
                  {[...mine].map(([src, { mark: m, sound }]) => (
                    <button
                      key={src} type="button" aria-label={wtxt.autographUse} title={wtxt.autographUse} aria-pressed={src === mark?.src}
                      onClick={() => { setDraft((d) => ({ ...d, mark: put(m, d.mark), sound: d.sound ?? sound })); setPicked(true) }}
                      className={`h-14 w-24 p-1.5 rounded-lg border bg-neutral-500 ${src === mark?.src ? 'border-violet-400' : 'border-neutral-700 hover:border-neutral-400'}`}
                    >
                      {m.video ? <video src={`${src}#t=${m.still}`} muted playsInline preload="metadata" className="size-full object-contain" /> : <img src={src} alt="" className="size-full object-contain" />}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>

          <div className="flex flex-col gap-2">
            <h2 className={heading}>{wtxt.autographCard}</h2>
            <Select label={wtxt.autographType} value={draft.type} onChange={(type) => set({ type: type as AutographDraft['type'] })}
              options={types.map((t): [string, string] => [t, typeNames([t])])} />
            {!hasSpecialCard(level) && <p className={`text-xs ${possible ? 'text-neutral-500' : 'text-amber-300'}`}>{wtxt.autographNoSpecial}</p>}
            <Num label={wtxt.autographRun(RUN_MAX)} value={draft.run} min={1} max={RUN_MAX} onChange={(run) => set({ run: Math.round(run) })} />
            <p className="text-neutral-500 text-xs">{wtxt.autographRunHint}</p>
          </div>

          <SoundField sound={draft.sound} hint={wtxt.soundAutograph} onChange={(sound) => set({ sound })} />

          {mark && (
            <div className="flex flex-col gap-3">
              <h2 className={heading}>{wtxt.autographPlace}</h2>
              <Num label={wtxt.autographSize} value={Math.round(longer)} min={MARK_MIN} max={MARK_MAX} slider onChange={resize} />
              <Num label={wtxt.autographTurn} value={mark.turn} min={-180} max={180} slider onChange={(turn) => setMark(() => ({ turn }))} />
              <div className="grid grid-cols-2 gap-2">
                <Num label="X" value={Math.round(mark.x)} min={-CARD_W * 2} max={CARD_W} onChange={(x) => setMark(() => ({ x }))} />
                <Num label="Y" value={Math.round(mark.y)} min={-CARD_H} max={CARD_H} onChange={(y) => setMark(() => ({ y }))} />
              </div>
              <Button className="self-start" onClick={() => setMark((m) => ({ x: (CARD_W - m.w) / 2, y: (CARD_H - m.h) / 2 }))}>{wtxt.centre}</Button>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
