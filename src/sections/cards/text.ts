// Every text of the cards section, kept inside the section so it can be edited
// (or removed together with it) without touching the rest of the site.

// "1 korta, 2 kortos, 10 kortų"
export function plural(n: number, one: string, few: string, many: string): string {
  const m10 = n % 10
  const m100 = n % 100
  if (m10 === 1 && m100 !== 11) return `${n} ${one}`
  if (m10 >= 2 && m10 <= 9 && (m100 < 11 || m100 > 19)) return `${n} ${few}`
  return `${n} ${many}`
}

export const cardsN = (n: number) => plural(n, 'korta', 'kortos', 'kortų')
export const packsAcc = (n: number) => plural(n, 'pakelį', 'pakelius', 'pakelių')
export const cardsAcc = (n: number) => plural(n, 'kortą', 'kortas', 'kortų')

const NUMBER = new Intl.NumberFormat('lt-LT')
// "+1 250 taškų", "−1 taškas"
export function changeText(n: number): string {
  const sign = n > 0 ? '+' : n < 0 ? '−' : ''
  return sign + plural(Math.abs(n), 'taškas', 'taškai', 'taškų').replace(/^\d+/, NUMBER.format(Math.abs(n)))
}
export const numberText = (n: number) => NUMBER.format(n)

export const txt = {
  // The server part isn't deployed
  notSetUp: 'Pakeliai dar neįjungti',
  notSetUpDesc: 'Kortų serverio dalis šioje svetainėje dar neįdiegta, todėl nėra ko rodyti. Kai ji bus įdiegta, perkrauk puslapį.',
  notSetUpDev: 'Išbandyti savo kompiuteryje su bandomaisiais duomenimis (emulators palik veikti, kitas komandas leisk naujame terminale):',

  // Navigation
  navCollection: 'Kolekcija',
  navPacks: 'Pakeliai',
  navTrades: 'Mainai',
  navRarest: 'Kortų paieška',
  navCollectors: 'Kolekcionieriai',
  navAdmin: 'Administravimas',
  signIn: 'Prisijunk, kad galėtum rinkti kortas.',

  points: 'Kolekcijos taškai',

  // Collection
  myCollection: 'Mano kolekcija',
  collectionOf: (name: string) => `${name} kolekcija`,
  collected: (n: number, all: number) => `Surinkta ${n} iš ${all}`,
  copies: (n: number) => `iš viso ${cardsN(n)}`,
  search: 'Lygis arba kūrėjas',
  searchCards: 'Lygis, kūrėjas arba kortos ID',
  showAll: 'Visos kortos',
  showOwned: 'Turimos',
  showMissing: 'Trūkstamos',
  showDuplicates: 'Turinčios dublikatų',
  showFavorites: 'Mėgstamiausios',
  rarityAndType: 'Retumas ir tipas',
  clear: 'Išvalyti',
  noType: 'Be tipo',
  vintageOnly: 'Vintažinės',
  sortPlacement: 'Pagal vietą LTCL',
  sortNewest: 'Naujausiai gautos',
  sortOldest: 'Seniausiai gautos',
  sortRarity: 'Pagal retumą',
  sortType: 'Pagal tipą',
  sortHardest: 'Sunkiausia ištraukti',
  sortPoints: 'Pagal vertę taškais',
  sortSell: 'Pagal vertę urvais',
  sortDuplicates: 'Pagal dublikatų kiekį',
  groupLevels: 'Po vieną lygiui',
  groupVersions: 'Visos versijos',
  filterLabel: 'Rodyti',
  rarityLabel: 'Retumas',
  typeLabel: 'Tipas',
  sortLabel: 'Rikiuoti',
  groupLabel: 'Išdėstymas',
  nothing: 'Pagal šiuos filtrus kortų nėra.',
  noCards: 'Kol kas nėra nė vienos kortos. Administratorius arba LTCL moderatorius turi priskirti lygiams retumus.',
  notOwned: 'Neturima',
  moreVersions: (n: number) => `+${plural(n, 'versija', 'versijos', 'versijų')}`,
  sellDuplicates: 'Parduoti dublikatus',
  sellManyConfirm: (n: number) => `Parduoti ${cardsAcc(n)} už`, // …the amount and a question mark
  pickToSell: 'Pasirinkti kortas pardavimui',
  pickHint: 'Paspausk kortas, kurias nori parduoti.',
  picked: (n: number) => `Pasirinkta: ${cardsN(n)}`,
  sellPicked: 'Parduoti pasirinktas',
  pickedGone: (n: number) => `Kolekcijoje nebeliks ${plural(n, 'kortos', 'kortų', 'kortų')}, nes parduodamos visos turimos kopijos.`,
  pickedFavorites: 'Tarp pasirinktų yra žvaigždute pažymėtų kortų.',
  pickedVintage: 'Tarp pasirinktų yra vintažinių kortų. Jų su tokiu retumu iš pakelių nebeištrauksi.',
  sellDuplicatesNotes: [
    ['Parduodamos', 'pasikartojančios tos pačios versijos kortos.'],
    ['Paliekamos', 'po vieną seniausiai gautą kiekvienos versijos kortą, visos pažymėtos žvaigždute ir visos vintažinės.'],
  ],

  // Card details
  close: 'Uždaryti',
  removed: 'Nebėra LTCL sąraše',
  rarity: 'Retumas',
  valueOf: (points: number) => plural(points, 'taškas', 'taškai', 'taškų'),
  drawn: 'Ištraukta iš pakelio',
  gotInTrade: 'gauta mainais',
  chanceTitle: 'Tikimybė ištraukti būtent tokią kortą',
  chance: (oneIn: string, percent: string) => `1 iš ${oneIn} (${percent})`,
  chanceNone: 'Tokia korta iš pakelių nebeiškrenta.',
  copiesOwned: (n: number) => plural(n, 'kopija', 'kopijos', 'kopijų'),
  toLevel: 'Atidaryti lygį LTCL',
  favorite: 'Pažymėti mėgstamiausia',
  unfavorite: 'Mėgstamiausia',
  sell: 'Parduoti',
  sellThis: 'Šią kopiją',
  sellNewest: 'Naujausią kopiją',
  sellOthers: (n: number) => `Kitas kopijas (${n})`,
  sellExtra: (n: number) => `Visus dublikatus (${n})`,
  sellConfirm: (what: string) => `Tikrai parduoti ${what} už`, // …the amount and a question mark
  yes: 'Taip, parduoti',
  deleteCards: 'Ištrinti (administratoriams)',
  deleteConfirm: (what: string) => `Tikrai ištrinti ${what} iš šio žaidėjo kolekcijos`, // …and a question mark
  deleteNote: 'Atkurti nebus galima, žaidėjas urvų už tai negaus.',
  yesDelete: 'Taip, ištrinti',
  deleting: 'Trinama…',
  deleteAll: 'Ištrinti visas kortas',
  deleteAllConfirm: (name: string, n: number) => `Iš žaidėjo ${name} kolekcijos bus ištrinta viskas: ${cardsN(n)}.`,
  versionsOwned: (n: number, all: number) => `Turimos versijos: ${n} iš ${all}`,
  vintage: 'Vintažinė',
  vintageNote: 'Vintažinė korta: gauta, kai lygio retumas buvo kitoks.',

  // Packs
  open: 'Atidaryti',
  openAgain: 'Atidaryti dar vieną',
  openMany: 'Atidaryti daug',
  openMax: 'Atidaryti maksimumą',
  openLimit: (max: number) => `Vienu kartu galima atidaryti iki ${max} pakelių.`,
  howMany: 'Kiek pakelių atidaryti',
  fewer: 'Mažiau',
  more: 'Daugiau',
  skip: 'Praleisti',
  skipAll: 'Praleisti visas',
  packOf: (n: number, of: number) => `Pakelis ${n} / ${of}`,
  skipPack: 'Praleisti pakelį',
  skipPacks: 'Praleisti visus',
  turnFirst: 'Atversti kortą',
  turnHint: 'Paspausk kortą, kad ją atverstum.',
  nextCard: 'Kita korta',
  toAll: 'Rodyti visas',
  previousPack: 'Ankstesnis pakelis',
  nextPack: 'Kitas pakelis',
  isNew: 'Nauja',
  rarest: 'Rečiausia',
  spread: 'Išdėstyti krūvelę',
  seeAll: (n: number) => `Peržiūrėti visas ${cardsAcc(n)}`,
  recent: 'Paskutinės ištrauktos kortos',
  recentNone: 'Dar neatidarei nė vieno pakelio.',
  odds: 'Tikimybės',
  withType: 'Su tipu',
  inPack: (chance: string) => `Bent viena pakelyje: ${chance}`,
  sellPulled: 'Parduoti visas',
  sellPulledConfirm: (n: number) => `Tikrai parduoti ${n === 1 ? '' : 'visas '}${cardsAcc(n)} už`, // …the amount and a question mark
  sellPulledNew: (n: number) => `Tarp jų ${plural(n, 'nauja', 'naujos', 'naujų')}.`,
  selling: 'Parduodama…',
  soldFor: 'Parduota už', // …the amount
  notEnough: 'Šiam pakeliui dar trūksta urvų.',

  // Trades
  newTrade: 'Naujas mainų pasiūlymas',
  tradeWith: 'Žaidėjas',
  typePlayer: 'Įrašyk žaidėjo vardą',
  noPlayer: 'Tokio žaidėjo tarp renkančių kortas nėra.',
  changePlayer: 'Pasirinkti kitą žaidėją',
  youGive: 'Atiduodi',
  youGet: 'Gauni',
  you: 'Tu',
  tradeBoth: 'Naudingi abiem',
  tradeOnlyYou: 'Naudingi tik tau',
  tradeOnlyThem: 'Naudingi tik kitam žaidėjui',
  tradeNobody: 'Nenaudingi nė vienam',
  tradeNothing: 'Taškai nesikeičia',
  tradeCompare: (n: number) => (n === 0 ? 'Abiejų žaidėjų taškai pasikeis vienodai.'
    : `Tavo pokytis ${plural(Math.abs(n), 'tašku', 'taškais', 'taškų').replace(/^\d+/, NUMBER.format(Math.abs(n)))} ${n > 0 ? 'geresnis' : 'prastesnis'} nei kito žaidėjo.`),
  tradeGone: 'Dalies šių kortų žaidėjai nebeturi, todėl mainai neįvyks.',
  yourCards: 'Tavo kortos',
  cardsOf: (name: string) => `${name} kortos`,
  otherLacks: 'Kurių kitas neturi',
  youLack: 'Kurių tu neturi',
  anyRarity: 'Visi retumai',
  orderRarityUp: 'Retumas didėjančiai',
  orderRarityDown: 'Retumas mažėjančiai',
  orderTypeUp: 'Tipai nuo dažniausių',
  orderTypeDown: 'Tipai nuo rečiausių',
  valueTitle: 'Tiek taškų duoda pirma tokia korta kolekcijoje. Dublikatas duoda mažiau.',
  markLast: 'Paskutinė kopija',
  markNone: 'Neliks nė vienos',
  markLeft: (n: number) => `Tau liks ${n}`,
  markHave: (n: number) => `Turėsi ${n}`,
  tradeEmptySide: 'Nieko',
  tradeHint: 'Vieną pusę galima palikti tuščią, tada tai dovana arba prašymas. Lyginami visos kolekcijos taškai prieš mainus ir po jų: atidavus dublikatą netenki tik tiek, kiek jis pridėjo.',
  send: 'Siųsti pasiūlymą',
  sending: 'Siunčiama…',
  sent: 'Pasiūlymas išsiųstas.',
  incoming: 'Gauti pasiūlymai',
  outgoing: 'Išsiųsti pasiūlymai',
  history: 'Istorija',
  noTrades: 'Kol kas nieko nėra.',
  accept: 'Priimti',
  decline: 'Atmesti',
  cancel: 'Atšaukti',
  status: { pending: 'Laukiama', accepted: 'Įvyko', declined: 'Atmesta', cancelled: 'Atšaukta' } as Record<string, string>,
  offerTrade: 'Siūlyti mainus',
  theyHaveNone: 'Šis žaidėjas kortų neturi.',
  youHaveNone: 'Kortų dar neturi.',
  tradeFull: (n: number) => `Vienoje mainų pusėje gali būti iki ${cardsN(n)}.`,

  // The rarest cards and who has them
  rarestTitle: 'Rečiausios kortos',
  rarestNote: 'Žaidėjų turimos kortos, kurias sunkiausia ištraukti. Naujos kortos čia atsiranda maždaug po minutės.',
  rarestNone: 'Dar niekas neturi nė vienos kortos.',
  rarestFailed: 'Kortų užkrauti nepavyko. Pabandyk vėliau.',
  findTitle: 'Kortų paieška',
  findNote: 'Pasirink bet kurią kortą ir pamatysi visus, kas ją turi. Nepasirinkus kortos, rodomos rečiausios.',
  findLevel: 'Korta',
  findPlaceholder: 'Įrašyk lygio arba kūrėjo vardą',
  findNoLevel: 'Tokio lygio nėra.',
  findChange: 'Pasirinkti kitą kortą',
  findTypes: 'Tipai, kuriuos korta turi turėti',
  findExact: 'Tik su šiais tipais',
  findWho: (name: string) => `Kas turi „${name}“`,
  findWhoNote: 'Visos šios kortos versijos, kurias turi žaidėjai, nuo sunkiausiai ištraukiamos.',
  findNobody: 'Tokios kortos niekas neturi.',
  collectionPoints: 'Kolekcijos taškai',

  // Collectors
  collectorsTitle: 'Kolekcionieriai',
  collectorsEmpty: 'Dar niekas neatidarė nė vieno pakelio.',
  collectorsLevels: 'Lygiai',
  collectorsPacks: 'Pakeliai',
  collectorsPoints: 'Taškai',

  // On a member's profile
  openInPacks: 'Atidaryti pakelių skiltyje',
  profileTitle: 'Kortų kolekcija',
  favoriteCards: 'Mėgstamiausios kortos',
  noFavorites: 'Čia matysis tavo mėgstamiausios kortos. Pažymėk jas žvaigždute savo kolekcijoje, pakelių skiltyje.',

  // Staff
  adminTitle: 'Pakelių administravimas',
  adminCards: 'Kortos',
  adminSettings: 'Nustatymai',
  adminPreview: 'Peržiūra',
  adminPlayers: 'Žaidėjai',
  player: 'Žaidėjas',
  chooseMe: 'Pasirinkti save',
  seeCollection: 'Peržiūrėti kolekciją',
  previewHint: 'Pažiūrėk, kaip atsidaro pakelis. Kortos netikros: urvai neišleidžiami, o kolekcija nesikeičia. Retumai ir tipai parenkami pagal tikras tikimybes.',
  previewPlain: 'Paprastas atidarymas',
  previewRoulette: 'Ruletė',
  previewMany: (n: number) => `${n} pakeliai iš karto`,
  previewAgain: 'Rodyti dar kartą',
  noRarity: 'Be retumo (neiškrenta)',
  adminHint: 'Lygis tampa korta, kai jam priskiriamas retumas. Pakeitus retumą, jau turimos kortos lieka su senuoju ir tampa vintažinėmis.',
  adminUnset: (n: number) => `Be retumo: ${plural(n, 'lygis', 'lygiai', 'lygių')}`,
  adminOnlyUnset: 'Tik be retumo',
  suggest: 'Priskirti retumus pagal vietą',
  suggestConfirm: (n: number) =>
    `Retumas bus priskirtas ${plural(n, 'lygiui', 'lygiams', 'lygių')}, kurie jo dar neturi. Kuo aukštesnė vieta, tuo retesnė korta. Jau nustatyti retumai nesikeis.`,
  importRarities: 'Įkelti retumus sąrašu',
  importHint: 'Įklijuok po vieną retumą eilutėje pagal LTCL vietas, nuo pirmos iki paskutinės. Gali įklijuoti ir du lentelės stulpelius: lygį ir jo retumą.',
  importCount: (lines: number, levels: number) => `Eilučių yra ${lines}, o LTCL lygių ${levels}. Jų turi būti tiek pat.`,
  importBadRarity: (line: string) => `Nesuprantamas retumas: ${line}`,
  importBadLevel: (name: string) => `Tokio lygio LTCL nėra arba tinka keli: ${name}`,
  importTwice: (name: string) => `Lygis pasikartoja: ${name}`,
  importChanges: (n: number, all: number) => `Pasikeis ${n} iš ${all}. Jau turimos kortos liks su senuoju retumu ir taps vintažinėmis.`,
  importDone: (n: number) => `Retumas pakeistas: ${plural(n, 'lygis', 'lygiai', 'lygių')}.`,
  fill: 'Užpildyti lygių informaciją',
  fillHint: 'Dainos pavadinimas, išleidimo data ir aprašymas paimami iš GD History archyvo. Jau įrašyta informacija nekeičiama. Data yra apytikslė.',
  fillProgress: (n: number, all: number) => `Tikrinama ${n} iš ${all}…`,
  fillDone: (n: number, failed: number) =>
    `Papildyta: ${plural(n, 'lygis', 'lygiai', 'lygių')}.${failed ? ` Nepavyko patikrinti: ${failed}.` : ''}`,
  edit: 'Redaguoti',
  save: 'Išsaugoti',
  saving: 'Saugoma…',
  saved: 'Išsaugota.',
  confirm: 'Patvirtinti',
  image: 'Kortos nuotrauka',
  imageHint: 'Jei neįkelta, naudojama lygio nuotrauka iš LTCL.',
  animation: 'Specialios kortos animacija',
  animationHint: 'GIF iki 15 MB, geriausia 660×924. Kol jos nėra, šio lygio speciali korta neegzistuoja.',
  upload: 'Įkelti',
  uploading: 'Įkeliama…',
  remove: 'Pašalinti',
  songName: 'Dainos pavadinimas',
  releaseDate: 'Išleidimo data',
  description: 'Trumpas aprašymas',
  preview: 'Peržiūra',

  // Settings
  settingsOnlyAdmin: 'Nustatymus gali keisti tik svetainės administratorius.',
  sPacks: 'Pakeliai',
  sPrice: 'Pakelio kaina',
  sSize: 'Kortų pakelyje',
  sRarities: 'Retumai',
  sWeight: 'Dažnis',
  sChance: 'Tikimybė',
  sSell: 'Pardavimo kaina',
  sPoints: 'Taškai',
  sTypes: 'Tipai',
  sTypeChance: 'Tikimybė, %',
  sMultiplier: 'Taškų daugiklis',
  sSellMultiplier: 'Urvų daugiklis',
  sTypesHint: 'Daugikliai didina retumo taškus ir pardavimo kainą. Kelių tipų kortos daugikliai sudauginami.',
  sDuplicatesTitle: 'Dublikatai',
  sDuplicates: 'Dublikato taškai, % ankstesnės kopijos taškų',
  sDuplicatesHint: (example: string) => `Pirmos keturios vienodos kortos duoda ${example} taškų. Vienodos yra to paties lygio, retumo ir tipų kortos.`,
  sPackValue: 'Pardavus visas vieno pakelio kortas vidutiniškai gaunama', // …the amount
  sPackPrice: 'Pakelis kainuoja', // …the amount
  sPackLoop: 'Pakelis atsiperka, todėl žaidėjai galėtų jų atidaryti be galo. Pakelk kainą arba sumažink pardavimo kainas.',
  sReset: 'Grąžinti pradines reikšmes',
}

// Refusal codes sent by the Cloud Functions.
const errors: Record<string, string> = {
  // What Firebase itself says when the function isn't there or crashed.
  internal: 'Kortų serveris neatsakė. Gali būti, kad kortų funkcijos dar neįdiegtos.',
  'sign-in': 'Pirma prisijunk.',
  'no-profile': 'Nerasta tavo paskyra. Prisijunk iš naujo.',
  banned: 'Paskyra užblokuota.',
  frozen: 'Svetainė šiuo metu užšaldyta.',
  'not-enough-currency': 'Nepakanka urvų.',
  'not-enough-cards': 'Šių kortų nebeturi pakankamai.',
  'no-cards': 'Kol kas nėra kortų, kurios galėtų iškristi.',
  'trade-self': 'Su savimi mainytis negalima.',
  'trade-empty': 'Pridėk bent vieną kortą.',
  'trade-they-lack': 'Kitas žaidėjas šių kortų nebeturi.',
  'trade-closed': 'Šis pasiūlymas jau uždarytas.',
  'too-many-trades': 'Per daug neatsakytų pasiūlymų. Atšauk dalį senų.',
  'no-player': 'Tokio žaidėjo nebėra.',
  'staff-only': 'Tam reikia LTCL moderatoriaus teisių.',
  'admin-only': 'Tam reikia administratoriaus teisių.',
  'bad-image': 'Netinkama nuotraukos nuoroda.',
  'bad-animation': 'Netinkama animacijos nuoroda.',
  'bad-songName': 'Dainos pavadinimas per ilgas (iki 120 simbolių).',
  'bad-description': 'Aprašymas per ilgas (iki 300 simbolių).',
  'bad-releaseDate': 'Netinkama data.',
  'too-large': 'Failas per didelis (iki 15 MB).',
  type: 'Tinka tik paveikslėliai.',
}

export function errorText(e: unknown): string {
  if ((e as { code?: string } | null)?.code === 'storage/unauthorized') {
    return 'Įkelti failo neleista. Gali būti, kad failų saugyklos (Storage) taisyklės dar neįdiegtos.'
  }
  // Firebase may add the HTTP status after the code: "not-enough-currency [400]".
  const code = e instanceof Error ? e.message.replace(/ \[\d+\]$/, '') : ''
  return errors[code] ?? errors[code.toLowerCase()] ?? 'Nepavyko. Pabandyk dar kartą.'
}
