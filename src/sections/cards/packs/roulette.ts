// How often an opening is a roulette instead of torn packs: 0.04 = 4 %, 0 = never. Several packs
// opened together count as one opening, so all of them are roulettes or none. Only the
// animation is different; the cards are drawn by the server either way.
const ROULETTE_CHANCE: number = 0

// While developing (npm run dev), /packs?rulete shows it every time.
const always = () => import.meta.env.DEV && new URLSearchParams(window.location.search).has('rulete')

export const rollRoulette = () => always() || Math.random() < ROULETTE_CHANCE
