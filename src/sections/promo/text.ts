import { errorText as cardsErrorText, plural } from '../cards/text'

// Every text of the promo codes.
export const txt = {
  menu: 'Promo kodas',
  enter: 'Įvesk kodą',
  use: 'Panaudoti',
  using: 'Tikrinama…',
  another: 'Įvesti kitą kodą',
  got: 'Kodas panaudotas. Gavai:',
  gotPacks: 'Kortos iš pakelių (jau tavo kolekcijoje)',
  gotBadge: 'Ženkliukas profiliui',

  // Administrators
  tab: 'Promo kodai',
  about: 'Kodą kiekvienas narys gali panaudoti vieną kartą: paspaudęs savo profilio nuotrauką ir pasirinkęs „Promo kodas“. Urvai pridedami prie papildomų, pakeliai atidaromi iš karto.',
  code: 'Kodas',
  codeHint: 'Nuo 3 iki 32 raidžių, skaičių, - arba _. Didžiosios ir mažosios raidės nesiskiria.',
  random: 'Sugalvoti',
  urvai: 'Urvai',
  packs: 'Nemokami pakeliai',
  badge: 'Ženkliukas',
  noBadge: 'Be ženkliuko',
  maxUses: 'Kiek žmonių gali panaudoti',
  unlimited: 'Neribotai',
  expires: 'Galioja iki',
  create: 'Sukurti kodą',
  none: 'Kodų dar nėra.',
  used: (n: number, max: number | null) => `Panaudojo ${n}${max === null ? '' : ` iš ${max}`}`,
  until: (when: string) => `iki ${when}`,
  expired: 'Nebegalioja',
  off: 'Išjungtas',
  turnOff: 'Išjungti',
  turnOn: 'Įjungti',
  remove: 'Ištrinti',
  removeConfirm: (code: string) => `Ištrinti kodą ${code}? Jau gauti dalykai žmonėms liks. Sukūrus tokį patį kodą iš naujo, visi galės jį panaudoti dar kartą.`,
  refused: 'Kodų perskaityti nepavyko. Gali būti, kad duomenų bazės taisyklės dar neįdiegtos.',
  packsN: (n: number) => plural(n, 'pakelis', 'pakeliai', 'pakelių'),
}

const errors: Record<string, string> = {
  'promo-unknown': 'Tokio kodo nėra.',
  'promo-expired': 'Šis kodas nebegalioja.',
  'promo-used': 'Šį kodą jau panaudojai.',
  'promo-finished': 'Šį kodą jau panaudojo didžiausias leistinas žmonių skaičius.',
  'promo-exists': 'Toks kodas jau yra.',
  'promo-empty': 'Pasirink, ką kodas duoda.',
  'promo-code': 'Netinkamas kodas.',
}

// Refusals shared with the cards (not signed in, banned and so on) are worded there.
export function errorText(e: unknown): string {
  const code = e instanceof Error ? e.message.replace(/ \[\d+\]$/, '') : ''
  return errors[code] ?? cardsErrorText(e)
}
