# LTCL card collection

On the site this is the page "Pakeliai" at `/packs`, named after the packs because they may
hold other things than cards later. In the code it is still called `cards`.

Everything about the cards is in three places, all of them only about cards:

| Where | What |
| --- | --- |
| `src/sections/cards/` | pages, card design, texts |
| `functions/src/cards/` | the rules of the game and everything that changes data |
| "LTCL cards" in `firestore.rules`, `card-media` in `storage.rules` | who can read and write |
| `storage-cors.json` | lets shaders use uploaded pictures, and texts uploaded fonts (see "Special cards") |

Opening packs, selling, trading and currency are decided by the Cloud Functions.
The browser only asks and shows the result.

## How to change things

| I want to… | Where |
| --- | --- |
| change odds, values, points, cards per pack | on the site: Pakeliai → Administravimas → Nustatymai |
| add a pack, or change what is in it, its look or its price | on the site: Pakeliai → Administravimas → Pakeliai; the code: `admin/PacksTab.tsx`, `admin/PackEditor.tsx`, `functions/src/cards/packAdmin.ts`, the rules both sides share: `functions/src/cards/packRules.ts` |
| put cards into categories | on the site: Pakeliai → Administravimas → Kortos; the code: `admin/CategoryEditor.tsx`, `admin/CardPicker.tsx` |
| change how much of each category a player has collected is shown | `Categories.tsx`; which categories there are for players: `useCategories` in `data.ts` |
| add a level that isn't on the LTCL | on the site: Pakeliai → Administravimas → Kortos → Pridėti lygį; the code: `admin/CardEditor.tsx`, `custom` in `functions/src/cards/staff.ts` |
| set a level's rarity, picture, animation, texts | on the site: Pakeliai → Administravimas → Kortos |
| set many rarities at once from a list | on the site: Pakeliai → Administravimas → Kortos → Įkelti retumus sąrašu (`admin/ImportRarities.tsx`) |
| change what is printed on a card (not a special one) | `CardFace.tsx`, "Contents" in `card.css` |
| change the window of one card | `CardDialog.tsx` |
| change how a type looks | its `.fx-…` block in `card.css` |
| add a card type | a line in `CARD_TYPES` (`functions/src/cards/rules.ts`), an effect in `effects.tsx`, a class in `card.css` |
| add a rarity | a line in `RARITIES` (`functions/src/cards/rules.ts`) |
| let staff edit a new field | `FIELDS` in `functions/src/cards/staff.ts`, `CardLevel` in `data.ts`, `admin/CardEditor.tsx` |
| change how cards and packs turn towards the pointer | `tilt.css`; how much a pack turns: `--lean` in `packs/pack.css` |
| change how the packs stand on the page | `packs/PackShelf.tsx` |
| change how a pack is drawn | `packs/Pack.tsx`, `packs/pack.css` |
| change how the drawn cards are shown at the end | `packs/OpenedCards.tsx` |
| change how administrators delete a player's cards | `functions/src/cards/remove.ts`; the buttons: `CardDialog.tsx`, `admin/DeleteAllCards.tsx`, `admin/PlayersTab.tsx` |
| change a whole collection's page | `Collection.tsx` (shown by `CollectionPage.tsx` and at the bottom of a profile) |
| change the favorite cards on a profile | `FavoriteCards.tsx`; the star in a card's corner: `FavoriteStar` in `CardBrowser.tsx` |
| change who is named in a card's window, and where their links go | `Credits.tsx` |
| change the signs of type combinations in a card's window | `Combinations.tsx`; their colours: `signOf` in `effects.tsx` |
| change the coloured dots of the types | `TypeDots.tsx`, `TYPE_COLOURS` in `effects.tsx` |
| change the exact chance of a card | `exactChance` in `functions/src/cards/rules.ts` |
| change the documents that hold all levels and all cards at once, which is what the site reads | `functions/src/joint.ts`, `liveJoint` in `src/shared/live.ts` |
| change how long loaded lists are kept after leaving a page | `KEPT` in `src/shared/live.ts` |
| change which cards that aren't owned a collection shows | `notOwned` in `CardBrowser.tsx`; the sets of types: `typeSets` in `data.ts` |
| change when the pictures and videos on a card move | `special/moving.ts`; animated pictures (GIF): `special/Picture.tsx` |
| change the filters of a collection | `CardBrowser.tsx`; the lists of rarities and types: `FilterList.tsx` |
| change how many cards are on a page of a collection or the card search | `PAGE` in `Paged.tsx`; how many go in a row: where `Paged` is used |
| change the page with the rarest cards and the search for owners | `RarestPage.tsx`; how many are listed and how often it is worked out: `functions/src/cards/rarest.ts` |
| change the trade button on a profile | `OfferTrade.tsx`, placed in `profile/ProfilePage.tsx` |
| change picking cards to sell in the collection | `SellPicked.tsx` (the bar), `PickTile` in `CardBrowser.tsx` (a card) |
| change the window that asks before selling several cards | `SellDialog.tsx`, the list in it: `SellList.tsx` |
| change the notes under the cards of a trade (new, last copy) | `tradeMarks.ts` |
| change the list of trades and its statuses | `TradesPage.tsx`; the window of one trade: `TradeWindow.tsx`, its cards: `TradeSide.tsx` |
| change how the cards of a trade are chosen and filtered | `TradeCards.tsx` |
| change how a trade's points and its verdict are shown | `TradePoints.tsx`; the calculation: `tradePoints` in `functions/src/cards/rules.ts` |
| change how a player is found by name | `PlayerSearch.tsx` |
| change the list of all cards in a pack | `packs/PackCards.tsx` |
| change how a sale's points are shown | `PointsAfterSale.tsx` |
| change selling what was just pulled, all or only duplicates | `packs/SellPulled.tsx` |
| change the opening animation | lengths at the top of `packs/PackOpening.tsx`, movements in `packs/opening.css` |
| change how a card turns into a full one while opening | "Unfolding" in `card.css`, `Leaving` in `CardFace.tsx`; how long it takes: `unfold` in `packs/PackOpening.tsx` |
| change the strip of signed cards on the packs page | `SignedStrip.tsx`, `signedStrip.css`; which ones are in it, and how long after they run out: `signedOn` in `data.ts` |
| change the window that shows who drew signed cards | `SignedWindow.tsx`; who did is written down by `functions/src/cards/autographs.ts` |
| change how sounds keep together with the movements | `src/shared/sounds/together.ts`; a video with its sound: `keepTogether` in `special/clips.ts` |
| change the sounds | the files in `src/shared/sounds/effects/` (its README says which is which); when they are played: `play(` in `packs/PackOpening.tsx`, `packs/OpenedCards.tsx` and `data.ts` |
| change how a turned card gets its types, or their order | `packs/beats.ts`; their labels: `.po-types` in `packs/opening.css` |
| change the chance under a turned card | `packs/Chance.tsx`; a signed card has its number instead: `SignedRun` in `Marks.tsx`; how it is worked out: `exactChance` in `functions/src/cards/rules.ts` |
| change what happens after the opening is skipped | which cards stop it: `paceOf` in `packs/beats.ts`; how long each stays: `QUICK` and `SLOW` in `packs/PackOpening.tsx`; the ones shown whatever is skipped: `mustShow` in `packs/beats.ts` and special cards (`leapOver`) |
| change the effects makers can choose around a drawn special card | `AURAS` in `functions/src/cards/design.ts`, `packs/PullAura.tsx`, `packs/aura.css`, names in `special/text.ts`; the control: `special/AuraField.tsx` |
| change the effects of the words under a special card in its show | `TITLE_EFFECTS` in `functions/src/cards/design.ts`, `packs/ShowTitle.tsx`, `packs/title.css`, names in `special/text.ts`; the control: `special/TitleField.tsx` |
| change how a drawing is watched again from a card's window | `packs/Replay.tsx`, `replay` in `packs/PackOpening.tsx` |
| change the show of a special card | `packs/SpecialShow.tsx` (its length at the top), `packs/show.css`; the maker's own video: `special/ShowField.tsx`, `special/clips.ts` |
| change how often a pack opens as a roulette (now never) | `packs/roulette.ts` |
| change how many packs can be opened at once | as many as there is money for; what the server takes at most: `OPEN_MAX` in `functions/src/cards/rules.ts`; the field: `packs/OpenMany.tsx` |
| see how packs open without spending anything | on the site: Pakeliai → Administravimas → Peržiūra |
| change the roulette | what a tile shows: `packs/PackRoulette.tsx`; speed, times and movement: `src/shared/roulette/` (made to be used elsewhere too) |
| change the ring of chances | `packs/OddsGauge.tsx`, the stripes of the types in `effects.tsx` |
| move, swap or remove parts of the packs page | `PacksPage.tsx`; each part is one file in `packs/` |
| change the starting amount or the refill of urvai | on the site: Administravimas → Urvai |
| change discounts and raised chances for a limited time | on the site: Pakeliai → Administravimas → Pakeliai (events for everybody, which may also give something to whoever comes: `functions/src/cards/gifts.ts`, `EventGifts.tsx`) or in a promo code; what they can do: `functions/src/cards/boosts.ts`; the fields: `admin/BoostFields.tsx`, `admin/EventsPanel.tsx`; what players see: `packs/Boosts.tsx` |
| change promo codes | on the site: Administravimas → Promo kodai; the code: `src/sections/promo/`, `functions/src/promo/`, "Promo codes" in `firestore.rules` |
| change how daily and earned urvai work | `refill` in `functions/src/cards/rules.ts`, `pay` and `earn` in `functions/src/cards/store.ts` |
| change the currency's picture, name or place in the top bar | `src/shared/currency/`, `public/urvas.svg`, `currency` in `src/shared/i18n/locales/lt.ts` |
| change a text | `text.ts` |

| change the ready fonts, or what fonts can be uploaded | `FONTS` in `functions/src/cards/design.ts`, `FONT` in `special/stage.ts`, names in `special/LayerFields.tsx`; uploads: `special/fonts.ts`, `storage.rules` |
| let makers of special cards change something new | a line in `functions/src/cards/design.ts`, its drawing in `special/SpecialFace.tsx` and, for layers with effects, `special/stage.ts` (videos: `placedVideo` in `special/shader.ts`), its control in `special/LayerFields.tsx` |
| change the words like `{name}` for special cards | `special/words.ts` |
| add an effect to the frames makers can put on special cards | `FRAME_EFFECTS` in `functions/src/cards/design.ts`, `.sp-band` in `special/special.css`, its name in `special/LayerFields.tsx` |
| add a ready effect that can be put on any layer | its name in `EFFECTS` in `functions/src/cards/design.ts`, its code in `special/effects.ts` |
| change what a shader can use, or its examples | `special/shader.ts` and the help in `special/text.ts`; `special/examples.ts` |
| change how layers line up with the card and each other | `special/lines.ts`; the buttons are in `special/Align.tsx` |
| change what a new special card starts with | `special/starter.ts` |
| change what the pictures of ordinary and full cards have to be | sizes in `special/pictures.ts`, texts in `special/text.ts` |
| change who approves special cards, pictures and autographs, or how many one person can make | `functions/src/cards/designs.ts` |
| change who may sign a level's cards, which cards can be signed, or how many | `maySign`, `SIGNED_TYPES`, `RUN_MAX` in `functions/src/cards/design.ts` |
| let a member sign who is called differently on the LTCL | on the site: Pakeliai → Administravimas → Vardai LTCL; the code: `functions/src/cards/names.ts`, `admin/NamesTab.tsx` |
| change which drawn cards get an autograph | `functions/src/cards/autographs.ts` |
| change the names, colours and signs of the three kinds of works | `special/kinds.ts`, names in `special/text.ts` |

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
cheap. Selling and trading always name the exact copies. A stack marked as a favorite
can't be sold at all until the star is taken off; `sellCards` checks that too.

Show a card anywhere with `<CardView card={…} level={…} />`. It scales to the
width it gets and turns towards the pointer by itself.

## Special cards

A special card is made to order for one level in the workshop (`/packs/workshop`, the folder
`special/`): a pile of layers (pictures, videos, texts, shapes, frames, shaders) with no fixed
layout. It never has any of the other types.

Anyone signed in can make one (`cardDesigns/{id}`) and send it in. Staff can't approve their
own work, somebody else of them has to; who did is kept in `approvedBy` and shown in the workshop. When it is approved, a
copy goes to `cardSpecials/{levelId}` and packs can hold the card; what its maker changes
later stays out until it is approved again. A level without an approved design can still have
the older kind of special card, an uploaded GIF.

Its maker can add up to 10 members to a special card or an autograph (`special/People.tsx`, `shareCardDesign`;
`people` in the design). They change it and send it in like the maker, only deleting it and adding people
is left to the maker and staff. Nothing is locked: what one of them saves comes into the editors of the
others at once, and each value and layer is put together by itself (`special/together.ts`). When
two change the same value, the later save stays. Shared work is saved by itself two
seconds after a change, unless it was sent in or approved. Everyone on it is named on the card (`others` next to
the author's name). Once the card is in packs, the names there change when staff change the people, or when it is
approved again. To name Claude among them, `scripts/add-claude.mjs` adds a member nobody can sign in to.

The workshop also takes pictures for a level's ordinary cards (`special/PicturesEditor.tsx`):
one for the top of the card, one for the cards of type `fullart`, which it covers whole. The
layout of those cards doesn't change. Approved ones are written to `image` and `imageFull` in
`cards/{levelId}`, the same fields staff set in the card editor. A level without `imageFull`
shows its ordinary picture there.

The third kind of work is an autograph (`special/AutographEditor.tsx`): a creator or the
verifier of a level puts a picture of it on the level's special or full card (whatever other
types it has) and says how many cards get it. An approved one is kept in `autographs` of
`cards/{levelId}`, and the next cards of that kind drawn from packs get it, until the number is
reached. A full card then loses its other types (`signedTypes` in `design.ts`), and a signed card is
worth `SIGNED_TIMES` the value of its rarity (`rules.ts`), each one in full. Such a copy has `signed: {id, n}` for good, also after a trade; only its place in the
list is on the copy, the picture is on the level. So an approved autograph can't be changed or
deleted. Staff can stop it, and the cards that have it keep it. Who may sign goes by the
username, so users can't change their own (`firestore.rules`), and by the names staff gave them (`cardSettings/names`).

A special card and an autograph can each have a sound (`sound` in the design and in the
autograph, `readSound` in `design.ts`), sent in and approved together with the rest. It is heard
when the card is drawn (`packs/ownSounds.ts`). How long it may be: `SOUND_SECONDS`; how big:
`SOUND_MAX` in `data.ts` and `storage.rules`.

When a special card is saved in the workshop, the server makes lighter versions of its videos and of its
GIF over the whole screen (`lightenDesign` in `functions/src/cards/lighten.ts`, sizes at the top; `light` in
`cardDesigns`): a normal one, a small one for slow connections (`special/connection.ts`) and a still
picture of a video on the card. Approving it copies `light` to `cardSpecials`, where `lightenSpecial` makes
what is still missing. The workshop (`shownDesign`) and packs (`loadSpecial`) show them in place of the
uploaded ones (`lightened` in `design.ts`), and an uploaded one only until its versions are made. What moves is
downloaded whole and once for the whole page (`special/files.ts`), and a card shows the still picture until
then. Works saved before that, and the CORS setting below: `node scripts/lighten-cards.mjs --run`.
A see-through WebM is left as it was uploaded, because H.264 can't be seen through (`seen` in `Light`: the server has
looked at it).

A special card can also have a video or a GIF over the whole screen for when it is drawn (`show` in the
design, `readShow` in `design.ts`, `special/clips.ts`): one for lying screens, one for standing
ones, or only one, which the other screens cut (`x` and `y` say what stays). Where the
card comes out and how big is set for each of the two screens (`places`), even with one video. `packs/SpecialShow.tsx`
plays it, and the usual show when there is none or it doesn't start in time. Before it begins it waits up to half
a minute for the files of the video and the card. While there is a show, nothing under it moves (`special/onstage.ts`):
devices can't play many videos at once. The files go
straight from the storage to the browser, only the version that fits, and only when somebody
draws the card. Of videos only H.264 MP4 is taken, because it plays everywhere. An H.265 one is turned into it by the
server when it is uploaded, on a card too (`special/playable.ts`, `convertCardVideo` in `functions/src/cards/lighten.ts`). How long a GIF is
is measured when it is uploaded and kept in the design (`gif`), because browsers don't tell.
The maker chooses between the video's own sound (`heard`) and the card's track. The video element
is always silent: its sound is played from the same file as any other track, because phones let a
page start only silent videos.

`Marks.tsx` draws pictures and videos lying on top of any card, and `special/Arrange.tsx` with `whole`
moves, turns and scales one. Neither knows about autographs, so stickers can use them too.

What makers write is never run as a program on the server: a design is saved as text, every
value in it is checked (`readDesign`), and a file can only be one uploaded to this site.
Shaders run on the visitor's graphics card, only in their own small picture, and can't reach
the page. They take turns (`special/drawing.ts`), so many of them move less smoothly but stay
sharp. One that is too slow by itself is drawn smaller, then stands still; one that freezes the
browser isn't drawn again for a day. Someone else's unapproved shaders run only after a click.
One person can have 30 designs (`designs.ts`) and upload 50 files a day (`storage.rules` and
`FILES_A_DAY` in `src/shared/dailyUpload.ts`; change both). What is put on a card, as a layer or as a moving autograph, may be up to 4 MB
and not larger than a card, 660×924 (`uploadOnCard` in `special/pictures.ts`). Videos that are layers may have 6 MB and
the full-screen ones 10 MB (`CLIP_MAX` in `special/clips.ts`), because players get compressed versions of them.

To let shaders use uploaded pictures and videos, and texts uploaded fonts, the file storage has to be told once to give
them to scripts (with Google's `gcloud` tool, also available as Cloud Shell in the browser):

```
gcloud storage buckets update gs://<bucket> --cors-file=storage-cors.json
```

Until then a shader with an uploaded picture shows just that picture, and a text with an
uploaded font has a plain one.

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
