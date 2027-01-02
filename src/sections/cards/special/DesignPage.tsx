import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../../../shared/AuthContext'
import { AuthorLink } from '../../../shared/AuthorLink'
import { useCan } from '../../../shared/permissions'
import Spinner from '../../../shared/Spinner'
import { RARITIES } from '../rules'
import { useCardLevels } from '../data'
import { errorText } from '../text'
import { Button, panelCls, Select } from '../ui'
import CardView from '../CardView'
import Approver from './Approver'
import AutographEditor, { AutographView, SmallAutograph } from './AutographEditor'
import { codesOf } from './design'
import DesignEditor from './DesignEditor'
import { deleteDesign, isUsed, namesOn, namesWait, shownDesign, useDesign, worksOn } from './designs'
import { KindBadge } from './KindLabel'
import { usedText } from './kinds'
import People from './People'
import PicturesEditor, { PicturesView } from './PicturesEditor'
import Review from './Review'
import { ShadersOn } from './shader'
import { filmHasSound } from './clips'
import { PlayShow, ShowFrames } from './ShowField'
import { Listen } from './SoundField'
import { wtxt } from './text'

// One design at its own address. Its maker edits it here, staff review it, and anyone else
// who has the link can look at it.
export default function DesignPage() {
  const { id = '' } = useParams()
  const { user } = useAuth()
  const isStaff = useCan('manage_cards')
  const navigate = useNavigate()
  const saved = useDesign(id)
  const { levels, loaded } = useCardLevels()
  const [look, setLook] = useState('')
  const [note, setNote] = useState('')
  const [ran, setRan] = useState(0) // the version whose shaders the visitor chose to run
  // Work that waits for staff opens to be looked at, and its editor only when asked for. An open
  // editor stays when the work is sent in: somebody else on it may have unsaved changes.
  const [opened, setOpened] = useState<{ id: string; edit: boolean }>()
  if (saved && (opened?.id !== saved.id || (!opened.edit && saved.status !== 'submitted'))) {
    setOpened({ id: saved.id, edit: saved.status !== 'submitted' })
  }

  if (saved === undefined || !loaded) return <div className="flex justify-center py-20"><Spinner /></div>
  const back = <Link to="/packs/workshop" className="text-sm text-neutral-400 hover:text-white">{wtxt.back}</Link>
  const level = saved && levels.get(saved.levelId)
  if (!saved || !level) return <div className="flex flex-col gap-4">{back}<p className="text-neutral-300">{wtxt.notFound}</p></div>

  const own = saved.authorUid === user?.uid
  const mine = worksOn(saved, user?.uid) // also those who were added to it
  const edits = mine && !!opened?.edit
  const used = isUsed(saved, level)
  // Someone else's code that staff haven't approved runs only when asked to.
  const shadersOn = own || saved.status === 'approved' || ran === saved.updatedAt
  const hasShaders = saved.design?.layers.some((l) => !l.hidden && codesOf(l).some(([, code]) => code.trim()))
  const shown = saved.design && shownDesign(saved, saved.design)
  const rarity = look || level.rarity || 'common'
  const signing = !!saved.autograph && edits && !used && saved.status !== 'approved'
  // An editor has it among its settings.
  const sound = signing || (saved.design && edits) ? null : (saved.autograph ?? saved.design)?.sound

  const copyLink = () => navigator.clipboard.writeText(location.href).then(() => setNote(wtxt.copied), () => setNote(wtxt.copyFailed))
  async function remove() {
    if (!confirm(wtxt.delConfirm)) return
    try {
      await deleteDesign({ id })
      navigate('/packs/workshop')
    } catch (e) {
      setNote(errorText(e))
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
        <div className="flex flex-col gap-1 min-w-0">
          {back}
          <h1 className="text-white font-bold text-xl truncate">{level.name}</h1>
          <div className="flex flex-wrap items-center gap-2 text-sm text-neutral-400">
            <KindBadge kind={saved.kind} />
            <span>{wtxt.status[saved.status]}</span>
            {used && <span className="text-emerald-400">· {usedText(saved, level)}</span>}
            <span>· {wtxt.by(saved.people.length > 0)}</span>{namesOn(saved).map((name) => <AuthorLink key={name} handle={name} />)}
            <Approver saved={saved} level={level} />
          </div>
        </div>
        <div className="sm:ml-auto flex flex-wrap items-end gap-2">
          <Select label={wtxt.rarityLook} value={rarity} onChange={setLook} options={RARITIES.map((r): [string, string] => [r.id, r.name])} />
          <Button onClick={copyLink}>{wtxt.copyLink}</Button>
          {(own || isStaff) && !used && <Button onClick={remove}>{wtxt.del}</Button>}
        </div>
      </div>
      {note && <p className="text-neutral-300 text-sm" role="status">{note}</p>}
      {saved.note && saved.status !== 'submitted' && <p className="text-amber-300 text-sm whitespace-pre-wrap">{wtxt.staffNote} {saved.note}</p>}
      {mine && saved.status === 'submitted' && (
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-neutral-400 text-sm">{wtxt.submitted}</p>
          {!edits && <Button onClick={() => setOpened({ id: saved.id, edit: true })}>{wtxt.edit}</Button>}
        </div>
      )}
      {mine && saved.status === 'approved' && <p className="text-neutral-400 text-sm">{saved.autograph ? wtxt.autographApproved : wtxt.approvedNote}</p>}
      {!saved.pictures && (mine || isStaff) && <People saved={saved} own={own} isStaff={isStaff} fixed={!!level.autographs[saved.id]} waits={namesWait(saved, level)} onLeave={() => navigate('/packs/workshop')} />}
      {!level.rarity && !saved.pictures && <p className="text-neutral-500 text-sm">{wtxt.noRarity}</p>}

      {isStaff && <Review key={`${saved.id} ${saved.updatedAt}`} saved={saved} level={level} own={mine} />}
      {sound && (
        <section className={`${panelCls} flex flex-wrap items-center gap-3`}>
          <p className="text-neutral-400 text-sm">{wtxt.sound}: <span className="text-neutral-200">{sound.name}</span></p>
          <Listen key={sound.src} sound={sound} />
        </section>
      )}
      {saved.autograph ? (
        signing ? <AutographEditor key={saved.id} saved={saved} level={level} rarity={rarity} /> : (
          <div className="flex flex-col lg:flex-row lg:items-start lg:justify-center gap-6">
            <div className="w-full max-w-[30rem] mx-auto lg:mx-0"><AutographView level={level} autograph={saved.autograph} rarity={rarity} /></div>
            <SmallAutograph level={level} autograph={saved.autograph} rarity={rarity} />
          </div>
        )
      ) : saved.pictures ? (
        edits ? <PicturesEditor key={saved.id} saved={saved} level={level} rarity={rarity} /> : <PicturesView level={level} pictures={saved.pictures} rarity={rarity} />
      ) : edits || !shown ? <DesignEditor key={saved.id} own={own} saved={saved} level={level} rarity={rarity} /> : (
        <div className="mx-auto w-full" style={{ maxWidth: 'min(34rem, calc(85dvh * 660 / 924))' }}>
          {hasShaders && !shadersOn && (
            <div className="flex flex-wrap items-center gap-3 mb-3">
              <p className="text-amber-300 text-sm flex-1 min-w-60">{wtxt.shadersWait}</p>
              <Button onClick={() => setRan(saved.updatedAt)}>{wtxt.shadersRun}</Button>
            </div>
          )}
          <ShadersOn value={shadersOn}>
            <section className={`${panelCls} flex flex-col gap-3 mb-4`}>
              <h2 className="text-white font-semibold text-sm">{wtxt.film}</h2>
              {shown.show && <ShowFrames show={shown.show} />}
              {saved.design.show && filmHasSound(saved.design.show) && <p className="text-neutral-400 text-sm">{wtxt.heard}: <span className="text-neutral-200">{saved.design.show.heard ? wtxt.heardFilm : wtxt.heardTrack}</span></p>}
              <p className="text-neutral-400 text-sm">{wtxt.aura}: <span className="text-neutral-200">{wtxt.auras[saved.design.aura.kind]}</span></p>
              <p className="text-neutral-400 text-sm">{wtxt.showTitle}: <span className="text-neutral-200">{saved.design.title.text.trim() || wtxt.titleNone}</span></p>
              <PlayShow design={shown} level={level} rarity={rarity} />
            </section>
            <CardView card={{ levelId: level.levelId, rarity, types: ['special'] }} copyId="7K3F-9QXM-2B8D" level={level} design={shown} playing />
          </ShadersOn>
        </div>
      )}
    </div>
  )
}
