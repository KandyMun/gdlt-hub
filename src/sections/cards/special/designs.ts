import { useEffect, useState } from 'react'
import { collection, doc, getDoc, onSnapshot, query, where, type DocumentData, type DocumentSnapshot } from 'firebase/firestore'
import { db } from '../../../shared/firebase'
import { action, type CardLevel } from '../data'
import { parseDesign, readAutograph, readPictures, type AutographDraft, type Design, type Pictures } from './design'

// Special cards, pictures and autographs made in the workshop, in the database. Changing them goes through functions/src/cards/designs.ts.

export type DesignStatus = 'draft' | 'submitted' | 'returned' | 'approved'

export type SavedDesign = SavedSpecial | SavedPictures | SavedAutograph
export interface SavedSpecial extends Saved { kind: 'special'; design: Design; pictures?: undefined; autograph?: undefined }
export interface SavedPictures extends Saved { kind: 'pictures'; pictures: Pictures; design?: undefined; autograph?: undefined }
export interface SavedAutograph extends Saved { kind: 'autograph'; autograph: AutographDraft; design?: undefined; pictures?: undefined }
interface Saved {
  id: string
  authorUid: string
  authorName: string
  levelId: number
  status: DesignStatus
  note: string | null // what staff wrote
  updatedAt: number
}

function read(d: DocumentSnapshot<DocumentData>): SavedDesign[] {
  const data = d.data()
  if (!data) return []
  const saved = { ...(data as Saved), id: d.id }
  const rest = { design: undefined, pictures: undefined, autograph: undefined }
  const autograph = readAutograph(data.autograph)
  if (autograph) return [{ ...saved, ...rest, kind: 'autograph', autograph }]
  const pictures = readPictures(data.pictures)
  if (pictures) return [{ ...saved, ...rest, kind: 'pictures', pictures }]
  const design = parseDesign(data.design)
  return design ? [{ ...saved, ...rest, kind: 'special', design }] : []
}

// Whether the cards everyone sees use this design.
export const isUsed = (d: SavedDesign, level: CardLevel) => !!level.autographs[d.id]
  || [level.special, level.pictures?.image, level.pictures?.imageFull].some((used) => used?.designId === d.id)

// The design packs use for a level. Loaded only when such a card is really shown, and once:
// `designId` changes when staff approve another one.
const specials = new Map<string, Promise<Design | null>>()
export async function loadSpecial(level: CardLevel): Promise<Design | null> {
  if (!level.special) return null
  const key = `${level.levelId} ${level.special.designId}`
  let loading = specials.get(key)
  if (!loading) {
    loading = getDoc(doc(db, 'cardSpecials', String(level.levelId))).then((d) => parseDesign(d.data()?.design))
    loading.catch(() => specials.delete(key))
    specials.set(key, loading)
  }
  return loading
}
export function useSpecial(level: CardLevel | null): Design | null {
  const [found, setFound] = useState<{ key: string; design: Design | null }>()
  const key = level?.special ? `${level.levelId} ${level.special.designId}` : ''
  useEffect(() => {
    if (!key || !level) return
    let wanted = true
    loadSpecial(level).then((design) => { if (wanted) setFound({ key, design }) }, () => {})
    return () => { wanted = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the key says all that matters of the level
  }, [key])
  return found?.key === key ? found.design : null
}

// One design by its link; undefined while loading, null when there is none.
export function useDesign(id: string): SavedDesign | null | undefined {
  const [found, setFound] = useState<{ id: string; design: SavedDesign | null }>()
  useEffect(() => onSnapshot(doc(db, 'cardDesigns', id),
    (d) => setFound({ id, design: read(d)[0] ?? null }),
    () => setFound({ id, design: null })), [id])
  return found?.id === id ? found.design : undefined
}

// The designs whose `field` is `value`, the latest first; null while loading.
function useDesigns(field: 'authorUid' | 'status', value: string | undefined): SavedDesign[] | null {
  const [found, setFound] = useState<{ value: string; designs: SavedDesign[] }>()
  useEffect(() => {
    if (!value) return
    return onSnapshot(query(collection(db, 'cardDesigns'), where(field, '==', value)),
      (snap) => setFound({ value, designs: snap.docs.flatMap(read).sort((a, b) => b.updatedAt - a.updatedAt) }),
      () => setFound({ value, designs: [] }))
  }, [field, value])
  return found && found.value === value ? found.designs : null
}
export const useMyDesigns = (uid: string | undefined) => useDesigns('authorUid', uid)
// Only staff may ask for these.
export const useDesignsWith = (status: DesignStatus | undefined) => useDesigns('status', status)

export const saveDesign =
  action<{ id?: string; levelId: number; submit?: boolean } & ({ design: Design } | { pictures: Pictures } | { autograph: AutographDraft }), { id: string; updatedAt: number }>('saveCardDesign')
export const reviewDesign =
  action<{ id: string; updatedAt: number; answer: 'approve' | 'return' | 'withdraw'; note?: string }, { ok: boolean }>('reviewCardDesign')
export const deleteDesign = action<{ id: string }, { ok: boolean }>('deleteCardDesign')
