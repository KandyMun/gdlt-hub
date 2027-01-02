import { useState } from 'react'
import { Navigate } from 'react-router-dom'
import { useCan } from '../../../shared/permissions'
import { useIsAdmin } from '../../../shared/useIsAdmin'
import Spinner from '../../../shared/Spinner'
import { useCardLevels, useCardSettings } from '../data'
import { txt } from '../text'
import CardsList from './CardsList'
import NamesTab from './NamesTab'
import OpeningPreview from './OpeningPreview'
import PlayersTab from './PlayersTab'
import SettingsForm from './SettingsForm'

// Card staff tools. LTCL moderators and administrators set rarities and card
// contents; prices, odds and deleting players' cards are for site administrators. The Cloud Functions
// check the same thing again.
export default function CardsAdminPage() {
  const canManage = useCan('manage_cards')
  const isAdmin = useIsAdmin()
  const { levels, loaded } = useCardLevels(true)
  const settings = useCardSettings()
  const [tab, setTab] = useState<'cards' | 'settings' | 'preview' | 'names' | 'players'>('cards')
  // Kept here because the form starts over whenever the saved settings change.
  const [justSaved, setJustSaved] = useState(false)

  if (!canManage) return <Navigate to="/packs" replace />
  if (!loaded) return <div className="flex justify-center py-20"><Spinner /></div>

  return (
    <div className="flex flex-col gap-4 max-w-4xl mx-auto">
      <h1 className="text-white font-bold text-xl">{txt.adminTitle}</h1>
      <div className="flex flex-wrap sm:gap-2 border-b border-neutral-800">
        {([['cards', txt.adminCards], ['settings', txt.adminSettings], ['preview', txt.adminPreview], ['names', txt.adminNames], ['players', txt.adminPlayers]] as const).filter(([id]) => id !== 'players' || isAdmin).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => { setTab(id); setJustSaved(false) }}
            className={`text-sm font-medium px-2.5 sm:px-3 py-2 -mb-px border-b-2 transition-colors ${
              tab === id ? 'border-violet-500 text-white' : 'border-transparent text-neutral-400 hover:text-neutral-200'
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      {tab === 'cards' && <CardsList levels={levels} settings={settings} />}
      {tab === 'preview' && <OpeningPreview levels={levels} settings={settings} />}
      {tab === 'names' && <NamesTab levels={levels} />}
      {tab === 'players' && isAdmin && <PlayersTab />}
      {tab === 'settings' && (isAdmin
        ? (
          <SettingsForm
            key={JSON.stringify(settings)}
            saved={settings}
            levels={levels}
            justSaved={justSaved}
            onSaved={setJustSaved}
          />
        )
        : <p className="text-neutral-500 text-sm">{txt.settingsOnlyAdmin}</p>)}
    </div>
  )
}
