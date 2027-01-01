import { AuthorLink, AuthorName } from '../../../shared/AuthorLink'
import type { CardLevel } from '../data'
import { useApprover, type SavedDesign } from './designs'
import { wtxt } from './text'

// Who of the staff let a design into packs, if anyone has. Plain when it is inside another link.
export default function Approver({ saved, level, plain = false }: { saved: SavedDesign; level: CardLevel; plain?: boolean }) {
  const handle = useApprover(saved, level)
  if (!handle) return null
  return plain
    ? <span className="text-xs text-neutral-400 -mt-1.5 truncate">{wtxt.approvedBy} <AuthorName handle={handle} /></span>
    : <><span>· {wtxt.approvedBy}</span><AuthorLink handle={handle} /></>
}
