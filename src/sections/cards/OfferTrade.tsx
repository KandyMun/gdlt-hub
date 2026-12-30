import { Link } from 'react-router-dom'
import { useAuth } from '../../shared/AuthContext'
import { usePlayer } from './data'
import { txt } from './text'

// The button on somebody's profile that begins a trade with them. Shown to other members
// who are signed in, and only when that person collects cards.
export default function OfferTrade({ uid, username }: { uid: string; username: string }) {
  const { user } = useAuth()
  const { player } = usePlayer(uid)
  if (!user || user.uid === uid || !player) return null
  return (
    <Link
      to={`/packs/trades?with=${encodeURIComponent(username)}`}
      className="mt-4 bg-violet-600 hover:bg-violet-500 text-white text-sm font-medium px-4 py-2 rounded-lg transition-colors"
    >
      ⇄ {txt.offerTrade}
    </Link>
  )
}
