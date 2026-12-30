# LTCL card collection

On the site this is the page "Pakeliai" at `/packs`, named after the packs because they may
hold other things than cards later. In the code it is still called `cards`.

Everything about the cards is in three places, all of them only about cards:

| Where | What |
| --- | --- |
| `src/sections/cards/` | pages, card design, texts |
| `functions/src/cards/` | the rules of the game and everything that changes data |
| "LTCL cards" in `firestore.rules`, `card-media` in `storage.rules` | who can read and write |

Opening packs, selling, trading and currency are decided by the Cloud Functions.
The browser only asks and shows the result.

## How to change things

| I want to… | Where |
| --- | --- |
| change prices, odds, points | on the site: Pakeliai → Administravimas → Nustatymai |
| set a level's rarity, picture, animation, texts | on the site: Pakeliai → Administravimas → Kortos |
| set many rarities at once from a list | on the site: Pakeliai → Administravimas → Kortos → Įkelti retumus sąrašu (`admin/ImportRarities.tsx`) |
| change what is printed on a card | `CardFace.tsx`, "Contents" in `card.css` |
| change the window of one card | `CardDialog.tsx` |
| change how a type looks | its `.fx-…` block in `card.css` |
| add a card type | a line in `CARD_TYPES` (`functions/src/cards/rules.ts`), an effect in `effects.tsx`, a class in `card.css` |
| add a rarity | a line in `RARITIES` (`functions/src/cards/rules.ts`) |
| let staff edit a new field | `FIELDS` in `functions/src/cards/staff.ts`, `CardLevel` in `data.ts`, `admin/CardEditor.tsx` |
| change a pack's name, colour or icon, or add a pack | its line in `packs/packs.ts` (packs with different cards or prices also need `functions/src/cards/packs.ts`) |
| change how cards and packs turn towards the pointer | `tilt.css`; how much a pack turns: `--lean` in `packs/pack.css` |
| change how the packs stand on the page | `packs/PackShelf.tsx` |
| change how a pack is drawn | `packs/Pack.tsx`, `packs/pack.css` |
| change how the drawn cards are shown at the end | `packs/OpenedCards.tsx` |
| change how administrators delete a player's cards | `functions/src/cards/remove.ts`; the buttons: `CardDialog.tsx`, `admin/DeleteAllCards.tsx`, `admin/PlayersTab.tsx` |
| change a whole collection's page | `Collection.tsx` (shown by `CollectionPage.tsx` and at the bottom of a profile) |
| change the favorite cards on a profile | `FavoriteCards.tsx`; the star in a card's corner: `FavoriteStar` in `CardBrowser.tsx` |
| change the signs of type combinations in a card's window | `Combinations.tsx`; their colours: `signOf` in `effects.tsx` |
| change the coloured dots of the types | `TypeDots.tsx`, `TYPE_COLOURS` in `effects.tsx` |
| change the exact chance of a card | `exactChance` in `functions/src/cards/rules.ts` |
| change the filters of a collection | `CardBrowser.tsx`; the lists of rarities and types: `FilterList.tsx` |
| change the page with the rarest cards and the search for owners | `RarestPage.tsx`; how many are listed and how often it is worked out: `functions/src/cards/rarest.ts` |
| change the trade button on a profile | `OfferTrade.tsx`, placed in `profile/ProfilePage.tsx` |
| change picking cards to sell in the collection | `SellPicked.tsx` (the bar), `PickTile` in `CardBrowser.tsx` (a card) |
| change the window that asks before selling several cards | `SellDialog.tsx`, the list in it: `SellList.tsx` |
| change the notes under the cards of a trade (new, last copy) | `marks` in `TradesPage.tsx` |
| change how the cards of a trade are chosen and filtered | `TradeCards.tsx` |
| change how a trade's points and its verdict are shown | `TradePoints.tsx`; the calculation: `tradePoints` in `functions/src/cards/rules.ts` |
| change how a player is found by name | `PlayerSearch.tsx` |
| change the list of all cards in a pack | `packs/PackCards.tsx` |
| change selling everything that was just pulled | `packs/SellPulled.tsx` |
| change the opening animation | lengths at the top of `packs/PackOpening.tsx`, movements in `packs/opening.css` |
| change how often a pack opens as a roulette | `packs/roulette.ts` |
| change how many packs can be opened at once | `OPEN_MAX` in `functions/src/cards/rules.ts`; the field: `packs/OpenMany.tsx` |
| see how packs open without spending anything | on the site: Pakeliai → Administravimas → Peržiūra |
| change the roulette | what a tile shows: `packs/PackRoulette.tsx`; speed, times and movement: `src/shared/roulette/` (made to be used elsewhere too) |
| change the ring of chances | `packs/OddsGauge.tsx`, the stripes of the types in `effects.tsx` |
| move, swap or remove parts of the packs page | `PacksPage.tsx`; each part is one file in `packs/` |
| change the starting amount or the refill of urvai | on the site: Administravimas → Urvai |
| change promo codes | on the site: Administravimas → Promo kodai; the code: `src/sections/promo/`, `functions/src/promo/`, "Promo codes" in `firestore.rules` |
| change how daily and earned urvai work | `refill` in `functions/src/cards/rules.ts`, `pay` and `earn` in `functions/src/cards/store.ts` |
| change the currency's picture, name or place in the top bar | `src/shared/currency/`, `public/urvas.svg`, `currency` in `src/shared/i18n/locales/lt.ts` |
| change a text | `text.ts` |

Never change the `id` of an existing rarity or type: it is saved on every card
players own. After changing anything in `functions/`, deploy the functions too.

The card functions run in Europe, next to the database (`CARDS_REGION` in
`functions/src/cards/rules.ts`); the other functions of the site stay in
us-central1. Functions hold no data, so moving them moves none. To move them again:
change the region, deploy them, check that the site works, then delete the ones left
in the old region with `firebase functions:delete <names> --region <old region>`.

Every copy has its own ID (`7K3F-9QXM-2B8D`), made when it is drawn and kept when
it is traded. The copies of one card (same level, rarity and types) are listed in
one document, `cardPlayers/{uid}/stacks/{key}`, so opening a collection stays
cheap. Selling and trading always name the exact copies.

Show a card anywhere with `<CardView card={…} level={…} />`. It scales to the
width it gets and turns towards the pointer by itself.

## Trying it on your own computer

Needs Java. Nothing here touches the live site.

```
npm --prefix functions install   # once
npm run emulators        # leave running
npm run emulators:seed   # in a second terminal: test levels and accounts
npm run dev:emulator     # in a third one
```

Plain `npm run dev` uses the live Firebase project. Until the functions and rules
are deployed there, the cards section only shows a message saying so.

Sign in with the small dot under the Discord button: `admin`, `moderatorius`,
`jonas` or `ona`, password `demo1234`.
