import { Link } from 'react-router-dom'
import { useProfile } from '../../shared/userProfiles'
import { useSignNames, type CardLevel } from './data'
import { txt } from './text'

// Somebody from the LTCL, called as it shows them. The link goes to their profile; those who
// aren't members of the site have only their LTCL page.
function Person({ name, member }: { name: string; member: string | undefined }) {
  const profile = useProfile(member ?? name)
  return (
    <Link
      to={profile ? `/u/${encodeURIComponent(profile.username)}` : `/ltcl/leaderboard/${encodeURIComponent(name.trim().toLowerCase())}`}
      className="text-neutral-100 hover:text-violet-400 hover:underline"
    >
      {(!member && profile?.displayName) || name}
    </Link>
  )
}

// Who made a level and who verified it, each with a link.
export default function Credits({ level }: { level: CardLevel }) {
  // Members the LTCL knows by another name (functions/src/cards/names.ts).
  const linked = Object.values(useSignNames())
  const memberOf = (name: string) => linked.find((l) => l.names.some((n) => n.toLowerCase() === name.trim().toLowerCase()))?.username
  const creators = [...new Set(level.creators.filter((n) => n.trim()))]
  const rows: [label: string, names: string[]][] = [
    creators.length ? [txt.creators, creators] : [txt.publisher, [level.publisher]],
    [txt.verifier, [level.verifier]],
  ]
  return rows.map(([label, names]) => names.some((n) => n.trim()) && (
    <p key={label} className="text-neutral-400">
      {label}{' '}
      {names.map((n, i) => <span key={n}>{i > 0 && ', '}<Person name={n} member={memberOf(n)} /></span>)}
    </p>
  ))
}
