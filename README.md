# GDLT Hub

A home for the stuff that happens in Geometry Dash Lithuania. This project is mostly vibe-coded, so quality may be sub-par. 
Deployed to GitHub Pages at `kandymun.github.io/gdlt-hub/`.

Currently contains:
- LTCL (Lithuanian Challenge List)
- freepost, an image posting board
- bounty board page
- GDLT achievements page
- LTCL card collection


## Project layout

Each part of the site lives in its own folder under `src/sections/`:

| Folder | What it holds |
| --- | --- |
| `sections/freepost` | freepost: feed, posts, likes, comments |
| `sections/ltcl` | LTCL: list, leaderboard, packs, rules and its admin pages |
| `sections/cards` | LTCL card collection: packs, selling, trades and its admin page ([more](src/sections/cards/README.md)) |
| `sections/bounties` | bounty board |
| `sections/achievements` | achievements and hardest demon history |
| `sections/profile` | profile pages and their stat cards |
| `sections/admin` | site-wide admin panel |
| `sections/home` | home, about, changelog and user search pages |

- `src/layout/` is the frame around every page: top bar, sign-in, notifications, daily message.
- `src/shared/` is code used by more than one section: Firebase, sign-in state, roles, texts (`i18n`), avatars, badges, the site's currency (`currency`).
- `src/App.tsx` maps addresses to sections.

A section can use its own files and `shared`. The profile page also shows a card from `ltcl` and one from `freepost`.
