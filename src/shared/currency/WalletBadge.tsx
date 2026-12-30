import { useState } from 'react'
import { useI18n } from '../i18n'
import Money from './Money'
import { useWallet } from './useWallet'

// "4:09:57", under an hour "9:57", from a day up "2 d. 4:09:57".
function clock(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000))
  const [d, h, m] = [Math.floor(s / 86400), Math.floor(s / 3600) % 24, Math.floor(s / 60) % 60]
  const two = (n: number) => String(n).padStart(2, '0')
  return `${d ? `${d} d. ` : ''}${d || h ? `${h}:${two(m)}` : m}:${two(s % 60)}`
}

// The visitor's currency in the top bar, with the time until the daily part is full. A
// click shows the two kinds of it apart: the daily one with its limit, and the earned one.
export default function WalletBadge() {
  const { t } = useI18n()
  const wallet = useWallet()
  const [open, setOpen] = useState(false)
  if (!wallet) return null
  const refills = Number.isFinite(wallet.fullIn)
  const status = wallet.fullIn === 0 ? t.currency_full : t.currency_full_in(clock(wallet.fullIn))
  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        title={t.currency_parts}
        className="block text-right leading-none cursor-pointer"
      >
        <span className="block text-white text-sm sm:text-base font-bold leading-none"><Money n={wallet.balance} /></span>
        {refills && (
          <span className="block mt-1 text-[10px] text-neutral-500 tabular-nums whitespace-nowrap">{status}</span>
        )}
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <dl className="absolute right-0 mt-3 w-64 bg-neutral-900 border border-neutral-800 rounded-xl shadow-xl p-4 z-50 flex flex-col gap-3 text-sm">
            <div>
              <div className="flex justify-between gap-3">
                <dt className="text-neutral-300">{t.currency_daily}</dt>
                <dd className="text-white font-semibold"><Money n={wallet.daily} /></dd>
              </div>
              <dd className="mt-2 h-1.5 rounded-full bg-neutral-700 overflow-hidden" aria-hidden="true">
                <div className="h-full bg-violet-500" style={{ width: `${Math.min(100, (wallet.daily / Math.max(1, wallet.cap)) * 100)}%` }} />
              </dd>
              <dd className="mt-1.5 text-xs text-neutral-500 tabular-nums">
                {t.currency_cap(wallet.cap)}{refills && wallet.fullIn > 0 && ` ${t.currency_cap_in(clock(wallet.fullIn))}`}
              </dd>
            </div>
            <div className="border-t border-neutral-800 pt-3">
              <div className="flex justify-between gap-3">
                <dt className="text-neutral-300">{t.currency_earned}</dt>
                <dd className="text-white font-semibold"><Money n={wallet.earned} /></dd>
              </div>
              <dd className="mt-1.5 text-xs text-neutral-500">{t.currency_earned_note}</dd>
            </div>
          </dl>
        </>
      )}
    </div>
  )
}
