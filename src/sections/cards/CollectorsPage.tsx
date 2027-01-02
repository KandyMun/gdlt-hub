import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import Avatar from '../../shared/Avatar'
import { AuthorName } from '../../shared/AuthorLink'
import Spinner from '../../shared/Spinner'
import { idsIn, useCardLevels, usePlayers, usePools } from './data'
import { txt } from './text'
import { panelCls } from './ui'

// Everyone who collects, most points first. Leads to their profiles, which show the
// favorite cards and have a link to the whole collection.
export default function CollectorsPage() {
  const { players, loaded } = usePlayers()
  const { levels, loaded: levelsLoaded } = useCardLevels()
  const pools = usePools(levels)
  const obtainable = useMemo(() => [...idsIn(pools)], [pools])
  if (!loaded || !levelsLoaded) return <div className="flex justify-center py-20"><Spinner /></div>

  return (
    <div className={`${panelCls} max-w-3xl mx-auto`}>
      <h1 className="text-white text-xl font-bold mb-3">{txt.collectorsTitle}</h1>
      {players.length === 0 ? (
        <p className="text-neutral-500 text-sm">{txt.collectorsEmpty}</p>
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="text-neutral-500 text-left">
              <th className="w-10 font-normal pb-2">#</th>
              <th className="font-normal pb-2" />
              <th className="font-normal pb-2 text-right">{txt.collectorsLevels}</th>
              <th className="font-normal pb-2 text-right hidden sm:table-cell">{txt.collectorsPacks}</th>
              <th className="font-normal pb-2 text-right">{txt.collectorsPoints}</th>
            </tr>
          </thead>
          <tbody>
            {players.map((p, i) => (
              <tr key={p.uid} className="border-t border-neutral-800 text-neutral-300">
                <td className="py-2 text-neutral-500">{i + 1}</td>
                <td className="py-2">
                  <Link to={`/u/${p.username}`} className="flex items-center gap-2 hover:text-violet-400">
                    <Avatar username={p.username} size={26} />
                    <AuthorName handle={p.username} />
                  </Link>
                </td>
                <td className="py-2 text-right tabular-nums">
                  {obtainable.filter((id) => p.levels[id]).length}/{obtainable.length}
                </td>
                <td className="py-2 text-right tabular-nums hidden sm:table-cell">{p.packsOpened}</td>
                <td className="py-2 text-right tabular-nums text-white font-semibold">{p.score.toLocaleString('lt-LT')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}
