import { useEffect, useState } from 'react'
import { collection, doc, getDoc, onSnapshot, query, where, type DocumentData, type DocumentSnapshot } from 'firebase/firestore'
import { db } from '../../../shared/firebase'
import { action, type CardLevel } from '../data'
import { lightened, parseDesign, readAutograph, readPictures, type AutographDraft, type Design, type Light, type Pictures } from './design'
import { isSlow } from './connection'

// Special cards, pictures and autographs made in the workshop, in the database. Changing them goes through functions/src/cards/designs.ts.

export type DesignStatus = 'draft' | 'submitted' | 'returned' | 'approved'

export type SavedDesign = SavedSpecial | SavedPictures | SavedAutograph
export interface SavedSpecial extends Saved { kind: 'special'; design: Design; light?: Light[]; pictures?: undefined; autograph?: undefined }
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
  people: { uid: string; username: string }[] // who else works on it
  savedBy?: string // the last one who saved it
  approvedBy?: { uid: string; username: string } | null // who let it into packs the last time
  reviewedBy?: string // uid of the last of staff who answered it
}

// A design as it is shown: with the lighter versions of its videos, as far as the server has made
// them. Which ones, for a fast or a slow connection, stays the same while the page is open.
const slow = new Map<string, boolean>()
export function shownDesign({ id, light = [] }: SavedSpecial, design: Design): Design {
  if (!slow.has(id)) slow.set(id, isSlow())
  return lightened(design, light, slow.get(id)!)
}

export const worksOn = (d: SavedDesign, uid: string | undefined) => d.authorUid === uid || d.people.some((p) => p.uid === uid)
export const namesOn = (d: SavedDesign) => [d.authorName, ...d.people.map((p) => p.username)]

function read(d: DocumentSnapshot<DocumentData>): SavedDesign[] {
  const data = d.data()
  if (!data) return []
  const saved = { ...(data as Saved), people: (data as Partial<Saved>).people ?? [], id: d.id }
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

// The username of the one who let it into packs; '' when nobody has, or it isn't known. For those
// approved before the name was kept there is only the uid of the last answer, and of a stopped
// autograph that is of the one who stopped it.
const handles = new Map<string, Promise<string>>()
export function useApprover(d: SavedDesign, level: CardLevel): string {
  const [found, setFound] = useState<{ uid: string; name: string }>()
  const a = level.autographs[d.id]
  const shown = d.status === 'approved' || isUsed(d, level)
  const uid = shown && !d.approvedBy && d.status === 'approved' && (!a || a.open) ? d.reviewedBy ?? '' : ''
  useEffect(() => {
    if (!uid) return
    let wanted = true
    let loading = handles.get(uid)
    if (!loading) {
      loading = getDoc(doc(db, 'users', uid)).then((u) => String(u.data()?.username ?? ''))
      loading.catch(() => handles.delete(uid))
      handles.set(uid, loading)
    }
    loading.then((name) => { if (wanted) setFound({ uid, name }) }, () => {})
    return () => { wanted = false }
  }, [uid])
  return !shown ? '' : d.approvedBy?.username ?? (uid && found?.uid === uid ? found.name : '')
}

// Whether the card in packs names other people than those who work on it now.
export const namesWait = (d: SavedDesign, level: CardLevel) =>
  level.special?.designId === d.id && (level.special.others ?? []).join('\n') !== d.people.map((p) => p.username).join('\n')

// The design packs use for a level. Loaded only when such a card is really shown, and once:
// `designId` changes when staff approve another one.
const specials = new Map<string, Promise<Design | null>>()
export async function loadSpecial(level: CardLevel): Promise<Design | null> {
  if (!level.special) return null
  const key = `${level.levelId} ${level.special.designId}`
  let loading = specials.get(key)
  if (!loading) {
    loading = getDoc(doc(db, 'cardSpecials', String(level.levelId))).then((d) => {
      const design = parseDesign(d.data()?.design)
      return design && lightened(design, (d.data()?.light as Light[] | undefined) ?? [], isSlow())
    })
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

// The designs whose `field` is (or has) `value`, the latest first; null while loading.
function useDesigns(field: 'authorUid' | 'peopleUids' | 'status', value: string | undefined): SavedDesign[] | null {
  const [found, setFound] = useState<{ value: string; designs: SavedDesign[] }>()
  useEffect(() => {
    if (!value) return
    return onSnapshot(query(collection(db, 'cardDesigns'), where(field, field === 'peopleUids' ? 'array-contains' : '==', value)),
      (snap) => setFound({ value, designs: snap.docs.flatMap(read).sort((a, b) => b.updatedAt - a.updatedAt) }),
      () => setFound({ value, designs: [] }))
  }, [field, value])
  return found && found.value === value ? found.designs : null
}
export const useMyDesigns = (uid: string | undefined) => useDesigns('authorUid', uid)
export const useSharedDesigns = (uid: string | undefined) => useDesigns('peopleUids', uid)
// Only staff may ask for these.
export const useDesignsWith = (status: DesignStatus | undefined) => useDesigns('status', status)

export const saveDesign =
  action<{ id?: string; levelId: number; submit?: boolean; base?: number } & ({ design: Design } | { pictures: Pictures } | { autograph: AutographDraft }), { id: string; updatedAt: number }>('saveCardDesign')
export const reviewDesign =
  action<{ id: string; updatedAt: number; answer: 'approve' | 'return' | 'withdraw'; note?: string }, { ok: boolean }>('reviewCardDesign')
export const shareDesign = action<{ id: string; add: string } | { id: string; remove: string }, { ok: boolean }>('shareCardDesign')
export const deleteDesign = action<{ id: string }, { ok: boolean }>('deleteCardDesign')
