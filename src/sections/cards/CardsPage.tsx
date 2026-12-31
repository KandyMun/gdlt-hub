import { lazy, Suspense } from 'react'
import { Navigate, Routes, Route } from 'react-router-dom'
import Spinner from '../../shared/Spinner'
import CollectionPage from './CollectionPage'
import PacksPage from './PacksPage'
import TradesPage from './TradesPage'
import CollectorsPage from './CollectorsPage'
import RarestPage from './RarestPage'
import CardsAdminPage from './admin/CardsAdminPage'
import { useCardsRefused } from './data'
import { txt } from './text'
import { panelCls } from './ui'

// Loaded only when opened: most visitors never make a card.
const WorkshopPage = lazy(() => import('./special/WorkshopPage'))
const DesignPage = lazy(() => import('./special/DesignPage'))
const wait = <div className="flex justify-center py-20"><Spinner /></div>

// The LTCL card collection, mounted at /packs/* under the shared Layout. The
// tabs live in the top bar via CardsNav.
export default function CardsPage() {
  if (useCardsRefused()) return <NotSetUp />
  return (
    <main className="w-full max-w-[100rem] mx-auto p-4">
      <Routes>
        <Route path="" element={<div className="max-w-7xl mx-auto"><PacksPage /></div>} />
        <Route path="collection" element={<CollectionPage />} />
        <Route path="u/:username" element={<CollectionPage />} />
        <Route path="trades" element={<TradesPage />} />
        <Route path="rarest" element={<RarestPage />} />
        <Route path="collectors" element={<CollectorsPage />} />
        <Route path="workshop" element={<Suspense fallback={wait}><WorkshopPage /></Suspense>} />
        <Route path="workshop/:id" element={<Suspense fallback={wait}><DesignPage /></Suspense>} />
        <Route path="admin" element={<CardsAdminPage />} />
        <Route path="*" element={<Navigate to="/packs" replace />} />
      </Routes>
    </main>
  )
}

// Shown instead of an endless spinner while the server part isn't deployed. The
// commands are only for whoever runs the site on their own computer.
function NotSetUp() {
  return (
    <main className="w-full max-w-xl mx-auto p-4 pt-12">
      <div className={panelCls}>
        <h1 className="text-white text-xl font-bold">{txt.notSetUp}</h1>
        <p className="text-neutral-400 text-sm mt-2">{txt.notSetUpDesc}</p>
        {import.meta.env.DEV && (
          <>
            <p className="text-neutral-400 text-sm mt-4">{txt.notSetUpDev}</p>
            <pre className="mt-2 rounded-lg bg-neutral-950 p-3 text-xs text-neutral-200 overflow-x-auto">
              {'npm --prefix functions install\nnpm run emulators\nnpm run emulators:seed\nnpm run dev:emulator'}
            </pre>
          </>
        )}
      </div>
    </main>
  )
}
