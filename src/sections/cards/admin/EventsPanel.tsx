import { useState } from 'react'
import Money from '../../../shared/currency/Money'
import NumberField from '../../../shared/NumberField'
import { BOOST_NAME_MAX, GIFT_URVAI_MAX, HOURS_MAX, hasEffect, readEvent, type CardSettings, type Offer, type SiteEvent } from '../rules'
import { saveEvent, useEventsAhead, type useCardPacks } from '../data'
import { errorText, txt } from '../text'
import { Button, Dialog, Select, inputCls, panelCls } from '../ui'
import { BoostText, TimeLeft } from '../packs/Boosts'
import BoostFields from './BoostFields'

const DAY = 24 * 60 * 60 * 1000
// The form that fields of date and time use, in the visitor's time zone.
const forField = (ms: number) => new Date(ms - new Date(ms).getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
const dateTime = (ms: number) => new Date(ms).toLocaleString('lt-LT', { dateStyle: 'short', timeStyle: 'short' })

interface Draft {
  name: string
  from: string // empty for at once
  until: string
  urvai: number
  offer: Offer // its hours count only when it is for those who come
  forComing: boolean
  at: number // when the form was opened
}
const empty = (now: number): Draft =>
  ({ name: '', from: '', until: forField(now + DAY), urvai: 0, offer: { discount: 0, times: {}, packs: [], hours: 24 }, forComing: false, at: now })

// Null while it would give nothing, or its times make no sense.
function eventOf({ name, from, until, urvai, offer, forComing }: Draft, now: number): SiteEvent | null {
  return readEvent({ ...offer, id: '', name, urvai, hours: forComing ? offer.hours : 0, from: from ? new Date(from).getTime() : now, until: new Date(until).getTime() })
}

// Events for everybody: those that are on or planned, and making a new one.
export default function EventsPanel({ sets, settings }: { sets: ReturnType<typeof useCardPacks>; settings: CardSettings }) {
  const { events, now } = useEventsAhead(sets.events)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function run(change: Parameters<typeof saveEvent>[0]) {
    setBusy(true)
    setError('')
    try {
      await saveEvent(change)
      setDraft(null)
    } catch (e) {
      setError(errorText(e))
    }
    setBusy(false)
  }
  const message = error && <p role="alert" className="text-red-400 text-sm">{error}</p>
  const set = (patch: Partial<Draft>) => setDraft((d) => d && { ...d, ...patch })
  const made = draft && eventOf(draft, draft.at)
  const field = 'flex flex-col gap-1 text-xs text-neutral-400'

  return (
    <section className={`${panelCls} flex flex-col gap-3`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex-1 min-w-60">
          <h2 className="text-white font-semibold">{txt.eventsTitle}</h2>
          <p className="text-neutral-400 text-sm">{events.length ? txt.eventsHint : txt.eventsNone}</p>
        </div>
        <Button look="main" onClick={() => { setError(''); setDraft(empty(Date.now())) }}>{txt.eventNew}</Button>
      </div>
      {events.map((e) => (
        <div key={e.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-neutral-300 rounded-lg bg-neutral-800/50 px-3 py-2">
          <div className="grow min-w-0">
            <p className="text-white font-semibold">{e.name || txt.boostAll}</p>
            {e.urvai > 0 && <p><Money n={e.urvai} /> {txt.eventComing}</p>}
            {hasEffect(e) && (
              <p>
                <BoostText effect={e} /> ({e.packs.length ? sets.packs.filter((p) => e.packs.includes(p.id)).map((p) => p.name).join(', ') : txt.boostEvery}
                {e.hours > 0 && `, ${txt.eventComingFor(e.hours)}`})
              </p>
            )}
            <p className="text-neutral-500 text-xs">
              {e.from > now ? `${dateTime(e.from)} – ${dateTime(e.until)}` : <>{txt.boostLeft} <TimeLeft until={e.until} /></>}
            </p>
          </div>
          <Button disabled={busy} onClick={() => run({ remove: e.id })}>{e.from > now ? txt.eventCancel : txt.eventEnd}</Button>
        </div>
      ))}
      {!draft && message}
      {draft && (
        <Dialog title={txt.eventNew} onClose={() => setDraft(null)} wide>
          <div className="flex flex-col gap-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className={`${field} sm:col-span-2`}>
                {txt.boostName}
                <input value={draft.name} maxLength={BOOST_NAME_MAX} onChange={(e) => set({ name: e.target.value })} className={inputCls} />
              </label>
              <label className={field}>
                {txt.eventFrom}
                <input type="datetime-local" value={draft.from} onChange={(e) => set({ from: e.target.value })} className={inputCls} />
              </label>
              <label className={field}>
                {txt.eventUntil}
                <input type="datetime-local" value={draft.until} onChange={(e) => set({ until: e.target.value })} className={inputCls} />
              </label>
            </div>
            <div className="sm:w-1/2">
              <div className={field}>{txt.eventUrvai}<NumberField label={txt.eventUrvai} value={draft.urvai} onChange={(v) => set({ urvai: Math.min(GIFT_URVAI_MAX, v) })} /></div>
              <p className="text-neutral-500 text-xs mt-1">{txt.eventUrvaiHint}</p>
            </div>
            <section className="flex flex-col gap-3">
              <h3 className="text-white font-semibold">{txt.eventBoost}</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Select label={txt.eventWho} value={draft.forComing ? 'coming' : 'all'} onChange={(v) => set({ forComing: v === 'coming' })}
                  options={[['all', txt.eventForAll], ['coming', txt.eventForComing]]} />
                {draft.forComing && (
                  <div className={field}>{txt.eventHours}<NumberField label={txt.eventHours} min={1} value={draft.offer.hours} onChange={(v) => set({ offer: { ...draft.offer, hours: Math.min(HOURS_MAX, v) } })} /></div>
                )}
              </div>
              <BoostFields offer={draft.offer} onChange={(offer) => set({ offer })} packs={sets.packs} events={sets.events} settings={settings} now={made?.from ?? draft.at} noHours />
            </section>
            {message}
            <div className="flex justify-end gap-2">
              <Button onClick={() => setDraft(null)}>{txt.cancel}</Button>
              <Button look="good" disabled={busy || !made}
                onClick={() => { const event = eventOf(draft, Date.now()); if (event) void run({ event }); else setError(errorText(new Error('bad-boost'))) }}>
                {busy ? txt.saving : draft.from ? txt.eventPlan : txt.boostStart}
              </Button>
            </div>
          </div>
        </Dialog>
      )}
    </section>
  )
}
