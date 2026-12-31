import { AuthorLink, AuthorName } from '../../shared/AuthorLink'
import CardView from './CardView'
import { day, type Signable } from './data'
import { txt } from './text'
import { Dialog } from './ui'

// One autograph up close: the card it is on and who drew each of its cards. Opened from the strip
// of signed cards. Traded and sold cards stay with those who drew them.
export default function SignedWindow({ level, autograph, left, onClose }: Signable & { onClose: () => void }) {
  const { mark, type, run, by, given } = autograph
  const got = Object.entries(autograph.got ?? {}).map(([n, who]) => ({ n: Number(n), ...who })).sort((a, b) => a.n - b.n)
  const unknown = given - got.length
  return (
    <Dialog title={level.name} onClose={onClose} wide>
      <div className="flex flex-col sm:flex-row items-center sm:items-start gap-6 sm:gap-8">
        <div className="w-52 sm:w-72 shrink-0">
          <CardView card={{ levelId: level.levelId, rarity: level.rarity ?? '', types: [type] }} level={level} mark={mark} playing />
        </div>
        <div className="w-full min-w-0 text-sm text-neutral-400">
          <p>{txt.signedBy} <span className="text-neutral-100"><AuthorName handle={by} /></span></p>
          <p className="text-amber-300 font-semibold mt-1">{txt.signedStripOf(left, run)}</p>
          <h3 className="text-white font-semibold text-base mt-5 mb-1">{txt.signedWho}</h3>
          {given === 0 && <p>{txt.signedNobody}</p>}
          <ul>
            {got.map(({ n, username, at }) => (
              <li key={n} className="flex items-center gap-3 py-2 border-t border-neutral-800">
                <span className="w-14 shrink-0 text-amber-300 font-semibold tabular-nums">{n}/{run}</span>
                <AuthorLink handle={username} className="flex items-center gap-2 min-w-0 text-neutral-100 hover:text-violet-400" />
                <span className="ml-auto whitespace-nowrap tabular-nums">{day(at)}</span>
              </li>
            ))}
          </ul>
          {unknown > 0 && <p className="pt-2 border-t border-neutral-800">{txt.signedUnknown(unknown)}</p>}
        </div>
      </div>
    </Dialog>
  )
}
