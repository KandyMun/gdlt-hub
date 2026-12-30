import { useState } from 'react'
import { useI18n } from '../../shared/i18n'
import NumberField from '../../shared/NumberField'
import Spinner from '../../shared/Spinner'
import { saveCurrencySettings, useStoredSettings, type CurrencySettings } from '../../shared/currency/settings'

// The site's currency: what a new member starts with and how it refills. What
// things cost is set where they are sold (pack prices: cards administration).
export default function CurrencySection() {
  const { t } = useI18n()
  const stored = useStoredSettings()
  const [draft, setDraft] = useState<Partial<CurrencySettings>>({})
  const [state, setState] = useState<'' | 'saving' | 'saved' | 'failed'>('')
  const [saves, setSaves] = useState(0)

  if (!stored) return <div className="flex justify-center py-10"><Spinner /></div>

  async function save() {
    if (!stored) return
    setState('saving')
    try {
      await saveCurrencySettings(stored, draft)
      setDraft({})
      setSaves((n) => n + 1)
      setState('saved')
    } catch (e) {
      console.error('currency settings:', e)
      setState('failed')
    }
  }

  const fields: [key: keyof CurrencySettings, label: string, min?: number][] = [
    ['startBalance', t.currency_set_start],
    ['refillCap', t.currency_set_cap],
    ['refillAmount', t.currency_set_amount],
    ['refillSeconds', t.currency_set_seconds, 1],
  ]
  return (
    <div className="rounded-2xl bg-neutral-900 p-4 flex flex-col gap-4">
      <p className="text-neutral-400 text-sm">{t.currency_set_desc}</p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {fields.map(([key, label, min]) => (
          <div key={key} className="text-xs text-neutral-400 flex flex-col gap-1">
            {label}
            <NumberField
              key={`${saves} ${stored[key]}`} // starts over with what was really saved
              label={label} min={min} value={draft[key] ?? stored[key]}
              onChange={(v) => { setDraft((d) => ({ ...d, [key]: v })); setState('') }}
            />
          </div>
        ))}
      </div>
      <div className="flex items-center gap-3">
        <button
          onClick={save}
          disabled={state === 'saving'}
          className="bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-sm font-medium px-4 py-2 rounded-lg transition-colors"
        >
          {t.currency_set_save}
        </button>
        {state === 'saved' && <p className="text-emerald-400 text-sm">{t.currency_set_saved}</p>}
        {state === 'failed' && <p className="text-red-400 text-sm">{t.currency_set_failed}</p>}
      </div>
    </div>
  )
}
