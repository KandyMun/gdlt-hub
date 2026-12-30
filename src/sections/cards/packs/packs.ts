// The packs on the packs page. To change how a pack looks, edit its line here;
// what is drawn where is in Pack.tsx and pack.css.
//
// With two or more packs, the arrows for switching between them and the neighbouring
// packs at the sides appear by themselves (PackShelf.tsx).
// For now the server knows one kind of pack: every pack costs the same and holds
// the same cards (functions/src/cards/packs.ts).

export interface PackLook {
  id: string
  name: string
  about?: string // one line about what is in it, shown over the list of its cards
  icon: string // a file in public/
  colour: string // of the wrapper; everything else on it follows from this
  badge?: string // a small label in the corner
}

export const PACKS: PackLook[] = [
  { id: 'ltcl', name: 'LTCL pakelis', about: 'Lietuvos iššūkių sąrašo lygiai', icon: 'loadingWheel.png', colour: '#2c2c33' },
]
