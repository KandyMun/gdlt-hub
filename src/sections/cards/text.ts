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
  navWorkshop: 'Dirbtuvės',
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
  showSigned: 'Su autografu',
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
  anyVersion: 'Nepasirinkus tipo korta laikoma turima su bet kuria jos versija.',
  noCards: 'Kol kas nėra nė vienos kortos. Administratorius arba LTCL moderatorius turi priskirti lygiams retumus.',
  notOwned: 'Neturima',
  moreVersions: (n: number) => `+${plural(n, 'versija', 'versijos', 'versijų')}`,
  sellDuplicates: 'Parduoti dublikatus',
  sellManyConfirm: (n: number) => `Parduoti ${cardsAcc(n)} už`, // …the amount and a question mark
  pickToSell: 'Pasirinkti kortas pardavimui',
  pickHint: 'Paspausk kortas, kurias nori parduoti. Pažymėtų žvaigždute čia nėra, nes jos neparduodamos.',
  picked: (n: number) => `Pasirinkta: ${cardsN(n)}`,
  sellPicked: 'Parduoti pasirinktas',
  pickedGone: (n: number) => `Kolekcijoje nebeliks ${plural(n, 'kortos', 'kortų', 'kortų')}, nes parduodamos visos turimos kopijos.`,
  pickedVintage: 'Tarp pasirinktų yra vintažinių kortų. Jų su tokiu retumu iš pakelių nebeištrauksi.',
  pickedSigned: 'Tarp pasirinktų yra kortų su autografu. Jų skaičius ribotas ir pardavus jos dingsta visam laikui.',
  sellDuplicatesNotes: [
    ['Parduodamos', 'pasikartojančios tos pačios versijos kortos.'],
    ['Paliekamos', 'po vieną seniausiai gautą kiekvienos versijos kortą, visos pažymėtos žvaigždute, su autografu ir vintažinės.'],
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
  favoriteKept: 'Žvaigždute pažymėta korta ir jos dublikatai neparduodami. Kad galėtum parduoti, nuimk žvaigždutę.',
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

  // Autographs
  signed: 'Su autografu',
  signedTitle: (number: string) => `Korta su autografu, ${number}`,
  creators: 'Sukūrė:', // …the names, as on the LTCL
  publisher: 'Įkėlė:',
  verifier: 'Patvirtino:',
  signedRun: 'Tiražas:', // …3/10
  signedBy: 'Autografas:', // …the name
  signedStrip: 'Kortos su autografu',
  signedStripLeft: (n: number) => `Liko ${n}`,
  signedStripOf: (left: number, run: number) => `Liko ${left} iš ${run}`,
  signedWho: 'Kas ištraukė',
  signedNobody: 'Dar niekas neištraukė. Gali būti pirmas!',
  signedUnknown: (n: number) => `Nežinoma, kas ištraukė: ${n}`,
  signedLeft: (left: number, run: number) => `Pakeliuose dar yra ${left} iš ${run} su autografu:`, // …the name
  signedGone: 'Ši kopija turi autografą. Tokių kortų skaičius ribotas, todėl ji dings visam laikui.',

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
  hurry: 'Toliau',
  specialShow: 'Speciali korta',
  replay: 'Ištraukimo animacija',
  replayAgain: 'Rodyti dar kartą',
  skipShow: 'Praleisti',
  loadingShow: 'Kraunama animacija…',
  turnFirst: 'Atversti kortą',
  turnHint: 'Paspausk kortą, kad ją atverstum.',
  nextCard: 'Kita korta',
  toAll: 'Rodyti visas',
  pages: 'Puslapiai',
  pageBefore: 'Ankstesnis puslapis',
  pageAfter: 'Kitas puslapis',
  pageNumber: (n: number) => `${n} puslapis`,
  previousPack: 'Ankstesnis pakelis',
  nextPack: 'Kitas pakelis',
  isNew: 'Nauja',
  rarest: 'Rečiausia',
  spread: 'Išdėstyti krūvelę',
  pileMore: (n: number) => `${n} daugiau`,
  seeAll: (n: number) => `Peržiūrėti visas ${cardsAcc(n)}`,
  recent: 'Paskutinės ištrauktos kortos',
  recentNone: 'Dar neatidarei nė vieno pakelio.',
  odds: 'Tikimybės',
  withType: 'Su tipu',
  inPack: (chance: string) => `Bent viena pakelyje: ${chance}`,
  sellPulled: 'Parduoti visas',
  sellPulledConfirm: (n: number) => `Tikrai parduoti ${n === 1 ? '' : 'visas '}${cardsAcc(n)} už`, // …the amount and a question mark
  sellPulledNew: (n: number) => `Tarp jų ${plural(n, 'nauja', 'naujos', 'naujų')}.`,
  sellPulledRest: 'Parduoti likusias',
  sellPulledExtra: (n: number) => `Tikrai parduoti ${plural(n, 'dublikatą', 'dublikatus', 'dublikatų')} už`, // …the amount and a question mark
  sellPulledKept: 'Naujos kortos ir anksčiau turėtos kopijos liks tau.',
  sellPulledSigned: 'Kortos su autografu liks tau.',
  sellPulledFavorite: 'Žvaigždute pažymėtų kortų kopijos liks tau.',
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
  orderPointsDown: 'Taškai mažėjančiai',
  orderPointsUp: 'Taškai didėjančiai',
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
  waitsForYou: 'Laukia tavęs',
  waitsForOther: 'Laukia kito žaidėjo',
  now: 'ką tik',
  tradeFrom: 'nuo', // …the name
  tradeTo: 'žaidėjui', // …the name
  tradeCounts: (give: number, get: number) => `Atiduodi ${give} · gauni ${get}`,
  tradeTitle: (number: string) => `Mainai ${number}`,
  tradeValue: 'Vertė šiandien:', // …"210 už 213"
  tradeFor: 'už',
  askChange: 'Prašyti keitimų',
  askChangeNote: 'Ką norėtum pakeisti? (nebūtina)',
  askChangeSend: 'Siųsti prašymą',
  changeWanted: (name: string) => `${name} prašo pakeisti pasiūlymą`,
  changeWantedByYou: 'Paprašei pakeisti pasiūlymą',
  cancelTrade: 'Atšaukti pasiūlymą',
  editTrade: 'Keisti pasiūlymą',
  editTradeOf: (number: string) => `Keisti pasiūlymą ${number}`,
  editTradeStop: 'Nekeisti',
  history: 'Istorija',
  noTrades: 'Kol kas nieko nėra.',
  accept: 'Priimti',
  decline: 'Atmesti',
  cancel: 'Atšaukti',
  status: { pending: 'Laukiama', changes: 'Prašoma keitimų', accepted: 'Priimta', declined: 'Atmesta', cancelled: 'Atšaukta' },
  offerTrade: 'Siūlyti mainus',
  theyHaveNone: 'Šis žaidėjas kortų neturi.',
  youHaveNone: 'Kortų dar neturi.',
  tradeFull: (n: number) => `Vienoje mainų pusėje gali būti iki ${cardsN(n)}.`,

  // The rarest cards and who has them
  rarestTitle: 'Rečiausios kortos',
  rarestNote: 'Žaidėjų turimos kortos, kurias sunkiausia ištraukti. Naujos kortos čia atsiranda žaidėjui baigus jas traukti, vėliausiai maždaug po valandos.',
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
  findWhoSigned: 'Visos šios kortos kopijos su autografu, kurias turi žaidėjai.',
  findSignedNote: 'Visos žaidėjų turimos kortos su autografu. Naujos kortos čia atsiranda žaidėjui baigus jas traukti, vėliausiai maždaug po valandos.',
  findNobody: 'Tokios kortos niekas neturi.',
  collectionPoints: 'Kolekcijos taškai',
  pointsAfterSale: 'Kolekcijos taškai po pardavimo',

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
  adminNames: 'Vardai LTCL',
  namesTitle: 'Nariai, kurių vardas LTCL kitoks',
  namesHint: 'Autografą dėti gali lygio kūrėjai ir verifier. Jie atpažįstami pagal vardą, todėl, jei svetainėje narys vadinasi kitaip nei LTCL sąraše, susiek jį čia. Prieš susiedamas įsitikink, kad tai tikrai tas žmogus.',
  namesUser: 'Vardas svetainėje',
  namesName: 'Vardas LTCL sąraše',
  namesAdd: 'Susieti',
  namesNone: 'Dar nieko nesusieta.',
  namesLevels: (n: number) => (n ? plural(n, 'lygis', 'lygiai', 'lygių') : 'sąraše nėra lygių šiuo vardu'),
  namesRemove: (name: string, username: string) => `Atsieti vardą ${name} nuo @${username}`,
  player: 'Žaidėjas',
  chooseMe: 'Pasirinkti save',
  seeCollection: 'Peržiūrėti kolekciją',
  previewHint: 'Pažiūrėk, kaip atsidaro pakelis. Kortos netikros: urvai neišleidžiami, o kolekcija nesikeičia. Retumai parenkami pagal tikras tikimybes, o tipus gali padažninti, kad greičiau pamatytum visus.',
  previewTypes: 'Tipai',
  previewReal: 'Tikri šansai',
  previewOften: 'Padidinti šansai',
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
  image: 'Paprastos kortos nuotrauka',
  cardSize: 'Kortos dydis: 660×924 px', // CARD_W and CARD_H in functions/src/cards/design.ts
  imageHint: 'Gulsčia, 1320×740 arba 16:9. Jei neįkelta, naudojama lygio nuotrauka iš LTCL.',
  imageFull: 'Pilnos kortos nuotrauka',
  imageFullHint: 'Stačia, 1320×1848 (5:7). Jei neįkelta, naudojama paprastos kortos nuotrauka.',
  animation: 'Specialios kortos animacija',
  animationHint: 'GIF iki 4 MB ir ne didesnis už kortą, 660×924. Naudojama tik tada, kai lygis neturi dirbtuvėse sukurtos specialios kortos.',
  design: 'dizainas',
  upload: 'Įkelti',
  uploading: 'Įkeliama…',
  remove: 'Pašalinti',
  songName: 'Dainos pavadinimas',
  releaseDate: 'Išleidimo data',
  description: 'Trumpas aprašymas',
  preview: 'Peržiūra',
  designBy: (many: boolean) => (many ? 'Kortos autoriai:' : 'Kortos autorius:'),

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
  favorite: 'Žvaigždute pažymėtos kortos neparduodamos. Pirma nuimk žvaigždutę.',
  'no-cards': 'Kol kas nėra kortų, kurios galėtų iškristi.',
  'trade-self': 'Su savimi mainytis negalima.',
  'trade-empty': 'Pridėk bent vieną kortą.',
  'trade-they-lack': 'Kitas žaidėjas šių kortų nebeturi.',
  'trade-changed': 'Pasiūlymas ką tik pasikeitė. Peržiūrėk jį dar kartą.',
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
  'too-large-on-card': 'Failas per didelis: paveikslėlis, GIF ar autografas ant kortos gali būti iki 4 MB.',
  'too-large-video': 'Video per didelis: ant kortos dedamas video gali būti iki 6 MB. Užtenka 30 kadrų per sekundę.',
  'big-on-card': 'Vaizdas didesnis už kortą: jis gali būti iki 660 taškų pločio ir 924 taškų aukščio. Sumažink jį ir įkelk iš naujo.', // CARD_W and CARD_H
  type: 'Tinka tik JPG, PNG, WebP, AVIF arba GIF paveikslėlis.',
  'too-many-files': 'Per dieną galima įkelti iki 50 failų. Pabandyk rytoj.',
  'type-font': 'Šio failo naršyklė neatpažino kaip šrifto. Tinka TTF, OTF, WOFF ir WOFF2. Jei parsisiuntei ZIP, pirma jį išskleisk.',
  'too-large-font': 'Šrifto failas per didelis (iki 2 MB).',
  'type-clip': 'Tinka tik GIF ir MP4 video su H.264 arba H.265 vaizdu.',
  'no-convert': 'Nepavyko pakeisti video į H.264. Pabandyk dar kartą arba įkelk H.264 video.',
  'too-large-clip': 'Failas per didelis (iki 10 MB). Sumažink kokybę arba sutrumpink. GIF gerokai sumažėja išsaugotas kaip MP4.',
  'big-clip': 'Raiška per didelė: ilgesnė kraštinė gali būti iki 1920 taškų.',
  'long-clip': 'Animacija per ilga (iki 15 sekundžių).',
  'still-clip': 'Šis GIF nejuda. Įkelk judantį GIF arba MP4 video.',
  'type-sound': 'Šio failo naršyklė neatpažino kaip garso. Tinka MP3, OGG, WAV ir M4A.',
  'too-large-sound': 'Garso failas per didelis (iki 2 MB). Išsaugok jį kaip MP3 arba OGG.',
  'long-sound': 'Garso takelis per ilgas (iki 30 sekundžių).',
  'type-video': 'Tinka paveikslėliai, GIF ir MP4 arba WebM video.',
  'no-design': 'Tokio dizaino nėra.',
  'bad-design': 'Dizainas netinkamas arba per didelis.',
  'type-mark': 'Šio failo naršyklė nerodo. Tinka PNG, WebP, GIF, JPG nuotrauka arba MP4, WebM video.',
  'type-still': 'Tinka tik JPG, PNG arba WebP nuotrauka.',
  'no-pictures': 'Pirma įkelk bent vieną nuotrauką.',
  'empty-design': 'Kortoje nėra nė vieno matomo sluoksnio.',
  'not-yours': 'Tai ne tavo dizainas.',
  'no-level': 'Šio lygio LTCL sąraše nebėra.',
  'too-many-designs': 'Jau turi 30 darbų. Ištrink nebereikalingus.',
  'design-changed': 'Dizainas per tą laiką pasikeitė. Peržiūrėk jį dar kartą.',
  'own-design': 'Darbo, prie kurio dirbi, patvirtinti negali. Tai turi padaryti kitas administratorius arba LTCL moderatorius.',
  'no-autograph': 'Pirma įkelk savo autografą.',
  'empty-picture': 'Šioje nuotraukoje nieko nesimato: ji visa permatoma.',
  'no-user': 'Tokio nario svetainėje nėra. Įrašyk jo Discord vardą be klaidų.',
  'bad-name': 'Įrašyk vardą iš LTCL sąrašo.',
  'name-taken': 'Šis vardas jau susietas su nariu.',
  'too-many-names': 'Vienam nariui daugiau vardų susieti negalima.',
  'not-your-level': 'Autografą dėti gali tik lygio kūrėjai ir verifier. Jei tai tu, bet svetainėje vadiniesi kitaip nei LTCL, paprašyk administracijos susieti tavo vardą.',
  'autograph-final': 'Patvirtinto autografo keisti nebegalima.',
  'no-special': 'Šis lygis dar neturi patvirtintos specialios kortos.',
  'people-final': 'Autografas jau patvirtintas, todėl žmones prie jo keisti gali tik administracija.',
  'too-many-people': 'Prie vieno darbo galima pridėti iki 10 žmonių.',
  'design-used': 'Šis darbas naudojamas kortose. Pirma jį iš ten turi išimti administracija.',
}

// How long ago: "prieš 3 d.".
const AGO = new Intl.RelativeTimeFormat('lt', { style: 'short' })
export function ago(ms: number): string {
  const minutes = Math.max(0, (Date.now() - ms) / 60_000)
  const [n, unit] = minutes < 60 ? [minutes, 'minute'] as const : minutes < 60 * 24 ? [minutes / 60, 'hour'] as const
    : minutes < 60 * 24 * 60 ? [minutes / 60 / 24, 'day'] as const : [minutes / 60 / 24 / 30, 'month'] as const
  return n < 1 ? txt.now : AGO.format(-Math.floor(n), unit)
}

// What the server calls an error. Firebase may add the HTTP status after it: "not-enough-currency [400]".
export const codeOf = (e: unknown): string => (e instanceof Error ? e.message.replace(/ \[\d+\]$/, '') : '')

export function errorText(e: unknown): string {
  if ((e as { code?: string } | null)?.code === 'storage/unauthorized') {
    return 'Įkelti failo neleista. Gali būti, kad failų saugyklos (Storage) taisyklės dar neįdiegtos.'
  }
  const code = codeOf(e)
  return errors[code] ?? errors[code.toLowerCase()] ?? 'Nepavyko. Pabandyk dar kartą.'
}
