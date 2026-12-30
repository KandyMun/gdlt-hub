// What a promo code is. Used by both the Cloud Functions and the website, so it must stay
// free of imports.

export interface Promo {
  urvai: number // 0: none
  packs: number // packs opened on the spot, 0: none
  badge: string | null // id of a badge
  active: boolean
  expiresAt: number | null // ms; null: never
  maxUses: number | null // by how many people; null: any number
  used: number
  createdAt: number
}

export const PROMO_PACKS_MAX = 20
export const PROMO_URVAI_MAX = 1_000_000

// Codes are letters and digits of any alphabet, "-" and "_". Capitals don't matter.
export function cleanCode(raw: unknown): string | null {
  const code = typeof raw === 'string' ? raw.trim().normalize('NFC').toUpperCase() : ''
  return /^[\p{L}\p{N}_-]{3,32}$/u.test(code) && !/^__.*__$/.test(code) ? code : null
}

const whole = (v: unknown, max: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(0, Math.round(v))) : 0

// Turns whatever is stored into a complete code with sane numbers.
export function readPromo(raw: unknown): Promo {
  const p = (raw ?? {}) as Partial<Promo>
  return {
    urvai: whole(p.urvai, PROMO_URVAI_MAX),
    packs: whole(p.packs, PROMO_PACKS_MAX),
    badge: typeof p.badge === 'string' && p.badge ? p.badge : null,
    active: p.active === true,
    expiresAt: typeof p.expiresAt === 'number' ? p.expiresAt : null,
    maxUses: typeof p.maxUses === 'number' ? p.maxUses : null,
    used: whole(p.used, Number.MAX_SAFE_INTEGER),
    createdAt: whole(p.createdAt, Number.MAX_SAFE_INTEGER),
  }
}
