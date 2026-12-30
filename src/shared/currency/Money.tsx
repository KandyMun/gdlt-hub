import { useI18n } from '../i18n'

// An amount of the site's currency: the number and the currency's picture
// (public/urvas.svg). Its name is `currency` in the texts (i18n).
export default function Money({ n }: { n: number }) {
  const { t } = useI18n()
  return (
    <span className="whitespace-nowrap" title={t.currency(n)}>
      {n.toLocaleString('lt-LT')}{' '}
      <img src={`${import.meta.env.BASE_URL}urvas.svg`} alt={t.currency_name} draggable={false} className="inline-block h-[1.15em] w-auto align-[-0.2em]" />
    </span>
  )
}
