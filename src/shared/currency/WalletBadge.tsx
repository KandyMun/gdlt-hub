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

// The visitor's currency in the top bar, with the time until it is full.
export default function WalletBadge() {
  const { t } = useI18n()
  const wallet = useWallet()
  if (!wallet) return null
  const full = wallet.fullIn === 0
  return (
    <div className="text-right leading-none">
      <div className="text-white text-sm sm:text-base font-bold leading-none"><Money n={wallet.balance} /></div>
      {Number.isFinite(wallet.fullIn) && (
        <div className="mt-1 text-[10px] text-neutral-500 tabular-nums whitespace-nowrap" title={full ? t.currency_full_long : t.currency_full_in_long(wallet.cap)}>
          {full ? t.currency_full : t.currency_full_in(clock(wallet.fullIn))}
        </div>
      )}
    </div>
  )
}
