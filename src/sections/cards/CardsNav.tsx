import { NavLink } from 'react-router-dom'
import { useAuth } from '../../shared/AuthContext'
import { useCan } from '../../shared/permissions'
import { usePendingTrades } from './data'
import { txt } from './text'

// The middle-of-bar navigation shown while inside the cards section.
export default function CardsNav() {
  const { user } = useAuth()
  const canManage = useCan('manage_cards')
  const { trades } = usePendingTrades(user?.uid)
  const waiting = trades.filter((t) => t.toUid === user?.uid).length

  const navClass = ({ isActive }: { isActive: boolean }) =>
    `text-sm font-medium whitespace-nowrap px-3 lg:px-1.5 xl:px-3 py-1.5 rounded-lg transition-colors ${
      isActive ? 'bg-violet-600 text-white' : 'text-neutral-400 hover:text-white hover:bg-neutral-800/60'
    }`

  return (
    <>
      <NavLink to="/packs" end className={navClass}>{txt.navPacks}</NavLink>
      <NavLink to="/packs/collection" className={navClass}>{txt.navCollection}</NavLink>
      <NavLink to="/packs/trades" className={navClass}>
        {txt.navTrades}
        {waiting > 0 && (
          <span className="ml-1.5 bg-violet-500 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full">{waiting}</span>
        )}
      </NavLink>
      <NavLink to="/packs/rarest" className={navClass}>{txt.navRarest}</NavLink>
      <NavLink to="/packs/workshop" className={navClass}>{txt.navWorkshop}</NavLink>
      <NavLink to="/packs/collectors" className={navClass}>{txt.navCollectors}</NavLink>
      {canManage && <NavLink to="/packs/admin" className={navClass}>{txt.navAdmin}</NavLink>}
    </>
  )
}
