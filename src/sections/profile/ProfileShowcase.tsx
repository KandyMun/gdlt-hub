import { useState } from 'react'
import { useI18n } from '../../shared/i18n'
import Spinner from '../../shared/Spinner'
import Collection from '../cards/Collection'
import { usePlayer } from '../cards/data'
import { txt as cardsTxt } from '../cards/text'
import ProfilePosts from '../freepost/ProfilePosts'

type Tab = 'cards' | 'posts'

// The big block at the bottom of a profile: the card collection or the freepost posts,
// whichever is chosen. Begins with the cards, or with the posts of somebody who has none.
export default function ProfileShowcase({ uid, username, name, isOwner }: {
  uid: string
  username: string
  name: string
  isOwner: boolean
}) {
  const { t } = useI18n()
  const { player, loaded } = usePlayer(uid)
  const [chosen, setChosen] = useState<Tab>()
  const tab = chosen ?? (player ? 'cards' : 'posts')
  const tabs: [Tab, string][] = [['cards', cardsTxt.profileTitle], ['posts', t.profile_posts_title]]
  return (
    <section className="profile-showcase">
      <div role="tablist" className="flex gap-1 rounded-xl bg-neutral-900 p-1 mb-4 sm:w-fit">
        {tabs.map(([id, label]) => (
          <button
            key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setChosen(id)}
            className={`flex-1 sm:flex-none px-5 py-2 rounded-lg text-sm font-medium transition-colors ${
              tab === id ? 'bg-violet-600 text-white' : 'text-neutral-400 hover:text-white hover:bg-neutral-800'
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      {!loaded && !chosen ? <div className="flex justify-center py-10"><Spinner /></div>
        : tab === 'cards' ? <Collection uid={uid} username={username} name={name} isMine={isOwner} viewOnly />
          : <ProfilePosts uid={uid} />}
    </section>
  )
}
