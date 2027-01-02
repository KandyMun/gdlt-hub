import { useState } from 'react'
import BadgePill from '../../shared/BadgePill'
import Money from '../../shared/currency/Money'
import NumberField from '../../shared/NumberField'
import Spinner from '../../shared/Spinner'
import { useBadges, type Badge } from '../../shared/badges'
import { Button, Dialog, Select, inputCls } from '../cards/ui'
import { readOffer, type Offer } from '../cards/rules'
import { useCardLevels, useCardPacks, useCardSettings, usePackNames } from '../cards/data'
import { BoostText } from '../cards/packs/Boosts'
import BoostFields from '../cards/admin/BoostFields'
import { PROMO_URVAI_MAX, cleanCode, createCode, isEmpty, deleteCode, setCodeActive, usePromoCodes, type PromoCode } from './data'
import { errorText, txt } from './text'

const NO_BOOST: Offer = { discount: 0, times: {}, packs: [], hours: 24 }
const EMPTY = { code: '', urvai: 0, boost: NO_BOOST, badge: '', maxUses: '', expires: '' }
const LETTERS = 'ABCDEFGHJKMNPQRSTVWXYZ23456789' // without the ones that look alike
const randomCode = () => Array.from(crypto.getRandomValues(new Uint32Array(8)), (n) => LETTERS[n % LETTERS.length]).join('')
const dateTime = (ms: number) => new Date(ms).toLocaleString('lt-LT', { dateStyle: 'short', timeStyle: 'short' })

// Administration of the promo codes: a form for a new one and the list of all.
export default function PromoAdmin() {
  const state = usePromoCodes()
  const { badges } = useBadges()
  const [form, setForm] = useState(EMPTY)
  const [saves, setSaves] = useState(0) // starts the number fields over
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [now] = useState(Date.now)
  const { levels, loaded } = useCardLevels()
  const sets = useCardPacks(levels)
  const settings = useCardSettings()

  const set = (patch: Partial<typeof EMPTY>) => { setForm((f) => ({ ...f, ...patch })); setError('') }

  async function create(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const code = cleanCode(form.code)
      if (!code) throw new Error('promo-code')
      const gives = { urvai: Math.min(PROMO_URVAI_MAX, Math.round(form.urvai)), boost: readOffer(form.boost), badge: form.badge || null }
      if (isEmpty(gives)) throw new Error('promo-empty')
      await createCode(code, {
        ...gives,
        maxUses: form.maxUses ? Math.max(1, Math.round(Number(form.maxUses))) : null,
        expiresAt: form.expires ? new Date(form.expires).getTime() : null,
      })
      setForm(EMPTY)
      setSaves((n) => n + 1)
    } catch (err) {
      setError(errorText(err))
    }
    setBusy(false)
  }

  if (!state) return <div className="flex justify-center py-10"><Spinner /></div>
  const field = 'text-xs text-neutral-400 flex flex-col gap-1'
  return (
    <div className="flex flex-col gap-4">
      <form onSubmit={create} className="rounded-2xl bg-neutral-900 p-4 flex flex-col gap-4">
        <p className="text-neutral-400 text-sm">{txt.about}</p>
        <div>
          <label className={field}>
            {txt.code}
            <span className="flex gap-2">
              <input value={form.code} maxLength={32} spellCheck={false} autoComplete="off" onChange={(e) => set({ code: e.target.value })} className={`${inputCls} flex-1 min-w-0 uppercase`} />
              <Button onClick={() => set({ code: randomCode() })}>{txt.random}</Button>
            </span>
          </label>
          <p className="text-neutral-500 text-xs mt-1">{txt.codeHint}</p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className={field}>{txt.urvai}<NumberField key={`u${saves}`} label={txt.urvai} value={form.urvai} onChange={(urvai) => set({ urvai })} /></div>
          <Select label={txt.badge} value={form.badge} onChange={(badge) => set({ badge })}
            options={[['', txt.noBadge], ...badges.map((b): [string, string] => [b.id, b.name])]} />
          <label className={field}>
            {txt.maxUses}
            <input type="number" min={1} step={1} placeholder={txt.unlimited} value={form.maxUses} onChange={(e) => set({ maxUses: e.target.value })} className={inputCls} />
          </label>
          <label className={field}>
            {txt.expires}
            <input type="datetime-local" value={form.expires} onChange={(e) => set({ expires: e.target.value })} className={`${inputCls} scheme-dark`} />
          </label>
        </div>
        <section>
          <h2 className="text-white font-semibold">{txt.boost}</h2>
          <p className="text-neutral-500 text-xs mb-3">{txt.boostHint}</p>
          {loaded && sets.loaded && <BoostFields key={saves} offer={form.boost} onChange={(boost) => set({ boost })} packs={sets.packs} events={sets.events} settings={settings} now={now} />}
        </section>
        <div className="flex items-center gap-3">
          <Button type="submit" look="good" disabled={busy}>{txt.create}</Button>
          {error && <p role="alert" className="text-red-400 text-sm">{error}</p>}
        </div>
      </form>

      <div className="rounded-2xl bg-neutral-900 p-4">
        {state.codes.length === 0 && <p className="text-neutral-500 text-sm">{state.refused ? txt.refused : txt.none}</p>}
        {state.codes.map((c) => <Row key={c.code} promo={c} badge={badges.find((b) => b.id === c.badge)} now={now} />)}
      </div>
    </div>
  )
}

function Row({ promo, badge, now }: { promo: PromoCode; badge: Badge | undefined; now: number }) {
  const [asking, setAsking] = useState(false)
  const names = usePackNames(promo.boost?.packs ?? [])
  const [error, setError] = useState('')
  const run = (work: Promise<void>) => work.then(() => setError(''), (e) => setError(errorText(e)))
  const expired = promo.expiresAt !== null && promo.expiresAt <= now
  return (
    <div className="border-t border-neutral-800 first:border-0 py-3 flex flex-wrap items-center gap-x-4 gap-y-2">
      <div className="min-w-0 grow">
        <p className={`font-mono font-semibold break-all ${promo.active && !expired ? 'text-white' : 'text-neutral-500'}`}>{promo.code}</p>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-neutral-300">
          {promo.urvai > 0 && <Money n={promo.urvai} />}
          {promo.boost && <span><BoostText effect={promo.boost} /> ({names || txt.allPacks}, {txt.hours(promo.boost.hours)})</span>}
          {isEmpty(promo) && <span className="text-amber-400">{txt.givesNothing}</span>}
          {badge && <BadgePill badge={badge} />}
        </div>
        <p className="text-xs text-neutral-500">
          {[txt.used(promo.used, promo.maxUses), expired ? txt.expired : promo.expiresAt !== null && txt.until(dateTime(promo.expiresAt)), !promo.active && txt.off]
            .filter(Boolean).join(' · ')}
        </p>
        {error && <p className="text-red-400 text-sm">{error}</p>}
      </div>
      <div className="flex gap-2">
        <Button onClick={() => run(setCodeActive(promo.code, !promo.active))}>{promo.active ? txt.turnOff : txt.turnOn}</Button>
        <Button onClick={() => setAsking(true)}>{txt.remove}</Button>
      </div>
      {asking && (
        <Dialog title={txt.remove} onClose={() => setAsking(false)}>
          <p className="text-neutral-300 text-sm mb-5">{txt.removeConfirm(promo.code)}</p>
          <div className="flex justify-end"><Button look="bad" onClick={() => { setAsking(false); void run(deleteCode(promo.code)) }}>{txt.remove}</Button></div>
        </Dialog>
      )}
    </div>
  )
}
