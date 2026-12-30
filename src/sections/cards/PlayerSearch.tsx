import Avatar from '../../shared/Avatar'
import type { CardPlayer } from './data'
import { txt } from './text'
import SearchField from './SearchField'

// Choosing a player by their name, those whose name begins with what was typed first.
export default function PlayerSearch({ label, players, chosen, onChoose }: {
  label: string
  players: CardPlayer[]
  chosen: CardPlayer | undefined
  onChoose: (player: CardPlayer | undefined) => void
}) {
  function find(typed: string) {
    const q = typed.replace(/^@/, '')
    const place = (p: CardPlayer) => p.username.toLowerCase().indexOf(q)
    return !q ? [] : players
      .filter((p) => place(p) >= 0)
      .sort((a, b) => Number(place(a) > 0) - Number(place(b) > 0) || a.username.localeCompare(b.username))
  }
  return (
    <SearchField
      label={label} placeholder={txt.typePlayer} none={txt.noPlayer} change={txt.changePlayer}
      chosen={chosen} onChoose={onChoose} find={find} idOf={(p) => p.uid}
    >
      {(p) => (
        <>
          <Avatar username={p.username} size={20} />
          <span className="min-w-0 truncate">{p.username}</span>
        </>
      )}
    </SearchField>
  )
}
