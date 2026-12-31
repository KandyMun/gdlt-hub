The sound effects. `sell1.ogg`, `sell2.ogg`… are versions of one sound, `sell`: a different one is
played each time. To add a version, put in a file with the next number; nothing else has to be
changed. A sound without any file is silent. Capital letters in the names make no difference.

| name | moment |
| --- | --- |
| `packOpenStart` | a pack is being torn open |
| `packOpenEnd` | the cards come out of it |
| `cardFlip` | a card is turned over while opening a pack |
| `shiny`, `foil`, `holo`, `lenticular`, `fullArt`, `negative`, `special` | a card gets this type |
| `signed` | a card turns around and is a signed one |
| `cardDisplay` | a card appears among all the opened ones at the end |
| `sell` | cards were sold |

Every sound is played a little higher or lower each time, and every further type of one card
higher than the one before (`signed` isn't one). How much, and how loud each sound is: at the top of `../sounds.ts`.

A special card or an autograph can have a sound of its own, uploaded by its maker in the workshop
(`src/sections/cards/special/SoundField.tsx`). It is heard in place of `special` or `signed`, always
as it is, and the background music is silent meanwhile.

Keep them short, without silence at the start. MP3 plays in every browser, OGG not in older Safari.
