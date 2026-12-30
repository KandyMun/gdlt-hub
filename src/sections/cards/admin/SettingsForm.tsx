import { useState } from 'react'
import Money from '../../../shared/currency/Money'
import NumberField from '../../../shared/NumberField'
import { CARD_TYPES, DEFAULT_SETTINGS, RARITIES, packSellValue, rarityOdds, readSettings, type CardSettings } from '../rules'
import { poolOf, saveSettings, type CardLevel } from '../data'
import { errorText, txt } from '../text'
import { Button, panelCls } from '../ui'
import { percent } from '../packs/odds'

// Prices, odds and multipliers. The refill of the currency is set in the site's own
// administration (sections/admin/CurrencySection.tsx). The fields come from RARITIES and CARD_TYPES,
// so a new rarity or type shows up here by itself.
export default function SettingsForm({ saved, levels, justSaved, onSaved }: {
  saved: CardSettings
  levels: Map<number, CardLevel>
  justSaved: boolean
  onSaved: (v: boolean) => void
}) {
  const [draft, setDraft] = useState(saved)
  const [version, setVersion] = useState(0) // remounts the fields after a reset
  const [state, setState] = useState<{ busy?: boolean; error?: string }>({})

  const change = (patch: Partial<CardSettings>) => { setDraft((d) => ({ ...d, ...patch })); setState({}); onSaved(false) }
  const changeRarity = (id: string, patch: Partial<CardSettings['rarities'][string]>) =>
    change({ rarities: { ...draft.rarities, [id]: { ...draft.rarities[id], ...patch } } })
  const changeType = (id: string, patch: Partial<CardSettings['types'][string]>) =>
    change({ types: { ...draft.types, [id]: { ...draft.types[id], ...patch } } })

  const clean = readSettings(draft)
  const pool = poolOf(levels)
  const odds = rarityOdds(pool, clean)
  const back = packSellValue(pool, clean)

  // Back to the original values, except the currency's, which aren't on this page.
  function reset() {
    const { startBalance, refillAmount, refillSeconds, refillCap } = saved
    change({ ...DEFAULT_SETTINGS, startBalance, refillAmount, refillSeconds, refillCap })
    setVersion((v) => v + 1)
  }

  async function save() {
    setState({ busy: true })
    try {
      await saveSettings({ settings: clean })
      setState({})
      onSaved(true)
    } catch (e) {
      setState({ error: errorText(e) })
    }
  }

  const general: [keyof CardSettings, string, number?][] = [
    ['packPrice', txt.sPrice], ['packSize', txt.sSize, 1],
  ]
  const head = 'text-left text-xs font-normal text-neutral-500 pb-1 pr-2'
  return (
    <div key={version} className="flex flex-col gap-4">
      <section className={panelCls}>
        <h2 className="text-white font-semibold mb-3">{txt.sPacks}</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 items-end">
          {general.map(([key, label, min]) => (
            <div key={key} className="text-xs text-neutral-400 flex flex-col gap-1">
              {label}
              <NumberField label={label} min={min} value={draft[key] as number} onChange={(v) => change({ [key]: v })} />
            </div>
          ))}
        </div>
      </section>

      <section className={panelCls}>
        <h2 className="text-white font-semibold mb-3">{txt.sRarities}</h2>
        <table className="w-full text-sm">
          <thead><tr>
            <th className={head} /><th className={head}>{txt.sWeight}</th><th className={`${head} hidden sm:table-cell`}>{txt.sChance}</th>
            <th className={head}>{txt.sSell}</th><th className={head}>{txt.sPoints}</th>
          </tr></thead>
          <tbody>
            {RARITIES.map((r) => (
              <tr key={r.id}>
                <td className="pr-3 font-medium" style={{ color: r.color }}>
                  {r.name}
                  {/* On phones the chance has no column of its own. */}
                  <span className="block sm:hidden text-xs font-normal text-neutral-400 tabular-nums whitespace-nowrap">{percent(odds[r.id])}</span>
                </td>
                <td className="py-1 pr-2"><NumberField label={`${r.name}: ${txt.sWeight}`} step={0.1} value={draft.rarities[r.id].weight} onChange={(weight) => changeRarity(r.id, { weight })} /></td>
                <td className="hidden sm:table-cell pr-3 text-neutral-400 tabular-nums whitespace-nowrap">{percent(odds[r.id])}</td>
                <td className="pr-2"><NumberField label={`${r.name}: ${txt.sSell}`} value={draft.rarities[r.id].sell} onChange={(sell) => changeRarity(r.id, { sell })} /></td>
                <td><NumberField label={`${r.name}: ${txt.sPoints}`} value={draft.rarities[r.id].points} onChange={(points) => changeRarity(r.id, { points })} /></td>
              </tr>
            ))}
          </tbody>
        </table>
        {pool.length > 0 && (
          <p className="text-neutral-400 text-sm mt-3">
            {txt.sPackValue} <Money n={Math.round(back)} />. {txt.sPackPrice} <Money n={clean.packPrice} />.
          </p>
        )}
        {pool.length > 0 && back >= clean.packPrice && <p className="text-amber-400 text-sm mt-1">{txt.sPackLoop}</p>}
      </section>

      <section className={panelCls}>
        <h2 className="text-white font-semibold mb-3">{txt.sTypes}</h2>
        <table className="w-full text-sm">
          <thead><tr><th className={head} /><th className={head}>{txt.sTypeChance}</th><th className={head}>{txt.sMultiplier}</th><th className={head}>{txt.sSellMultiplier}</th></tr></thead>
          <tbody>
            {CARD_TYPES.map((t) => (
              <tr key={t.id}>
                <td className="pr-3 text-neutral-200">{t.name}</td>
                <td className="py-1 pr-2"><NumberField label={`${t.name}: ${txt.sTypeChance}`} step={0.1} value={draft.types[t.id].chance} onChange={(chance) => changeType(t.id, { chance })} /></td>
                <td className="pr-2"><NumberField label={`${t.name}: ${txt.sMultiplier}`} min={1} step={0.1} value={draft.types[t.id].multiplier} onChange={(multiplier) => changeType(t.id, { multiplier })} /></td>
                <td><NumberField label={`${t.name}: ${txt.sSellMultiplier}`} min={1} step={0.1} value={draft.types[t.id].sellMultiplier} onChange={(sellMultiplier) => changeType(t.id, { sellMultiplier })} /></td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="text-neutral-400 text-sm mt-3">{txt.sTypesHint}</p>
      </section>

      <section className={panelCls}>
        <h2 className="text-white font-semibold mb-3">{txt.sDuplicatesTitle}</h2>
        <div className="text-xs text-neutral-400 flex flex-col gap-1 max-w-72">
          {txt.sDuplicates}
          <NumberField label={txt.sDuplicates} value={draft.duplicateShare} onChange={(duplicateShare) => change({ duplicateShare })} />
        </div>
        <p className="text-neutral-400 text-sm mt-3">
          {txt.sDuplicatesHint([0, 1, 2, 3].map((n) => percent((clean.duplicateShare / 100) ** n)).join(', '))}
        </p>
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <Button look="good" disabled={state.busy} onClick={save}>{state.busy ? txt.saving : txt.save}</Button>
        <Button disabled={state.busy} onClick={reset}>{txt.sReset}</Button>
        {state.error && <p className="text-red-400 text-sm">{state.error}</p>}
        {justSaved && <p className="text-emerald-400 text-sm">{txt.saved}</p>}
      </div>
    </div>
  )
}
