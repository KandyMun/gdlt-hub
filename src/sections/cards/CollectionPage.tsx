import { useParams } from 'react-router-dom'
import { useAuth } from '../../shared/AuthContext'
import { useProfile } from '../../shared/userProfiles'
import Spinner from '../../shared/Spinner'
import Collection from './Collection'

// A collection on a page of its own: the visitor's at /packs/collection, anyone's at
// /packs/u/:username. The profile (/u/:username) shows the same one.
export default function CollectionPage() {
  const { username } = useParams()
  const { user, profile } = useAuth()
  const other = useProfile(username)
  const isMine = !username || username.toLowerCase() === profile?.username?.toLowerCase()
  if (!isMine && !other) return <div className="flex justify-center py-20"><Spinner /></div>

  const uid = isMine ? user?.uid : other?.uid
  return <Collection key={uid} uid={uid} username={username ?? ''} name={other?.displayName || username || ''} isMine={isMine} />
}
