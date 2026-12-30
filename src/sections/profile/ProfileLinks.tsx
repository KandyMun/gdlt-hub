import { useState } from 'react'
import { useI18n } from '../../shared/i18n'
import type { CustomLink } from './socials'
import { SocialLinksRow, SocialLinksEditor } from './SocialLinks'

type Socials = Record<string, string>

// The social links of a profile. The owner opens the editor with the pencil.
export default function ProfileLinks({ profile, isOwner, onSaved }: {
  profile: { uid: string; username: string; socials?: Socials; customLinks?: CustomLink[] }
  isOwner: boolean
  onSaved: (socials: Socials, customLinks: CustomLink[]) => void
}) {
  const { t } = useI18n()
  const [editing, setEditing] = useState(false)
  const any = Object.values(profile.socials ?? {}).some(Boolean) || !!profile.customLinks?.length
  return (
    <section className="profile-links bg-neutral-900 rounded-2xl p-5">
      <div className="flex items-center justify-between gap-3 mb-3">
        <h2 className="text-neutral-300 font-medium">{t.profile_links_title}</h2>
        {isOwner && (
          <button
            onClick={() => setEditing(!editing)}
            aria-expanded={editing}
            className="text-neutral-400 hover:text-violet-400 text-sm transition-colors"
          >
            {editing ? t.profile_links_close : `✎ ${t.profile_links_edit}`}
          </button>
        )}
      </div>
      {editing && isOwner ? (
        <SocialLinksEditor
          uid={profile.uid} username={profile.username}
          initialSocials={profile.socials} initialCustom={profile.customLinks} onSaved={onSaved}
        />
      ) : any
        ? <SocialLinksRow socials={profile.socials} customLinks={profile.customLinks} />
        : <p className="text-neutral-500 text-sm">{t.profile_links_none}</p>}
    </section>
  )
}
