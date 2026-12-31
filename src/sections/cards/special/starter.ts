import { CARD_H, CARD_W, newLayer, RARITY, readAura, readTitle, type Design } from './design'

// What a new design begins with: the level's picture with its name and the stars.
export const starter = (): Design => ({
  background: '#17161c',
  frame: true,
  still: 1,
  sound: null,
  show: null,
  aura: readAura(),
  title: readTitle(),
  layers: [
    newLayer('picture', 'picture', { name: 'Fonas', depth: 16, x: -23, y: -32, w: CARD_W + 46, h: CARD_H + 64 }),
    newLayer('shape', 'shade', { name: 'Šešėlis', y: 480, h: CARD_H - 480, colour: '#08080c00', colour2: '#08080ce6' }),
    newLayer('text', 'name', { name: 'Pavadinimas', x: 40, y: 690, w: 580, h: 70, text: '{name}', size: 58, weight: 800 }),
    newLayer('text', 'by', { name: 'Autorius', x: 40, y: 770, w: 580, h: 36, text: '{publisher}', size: 26, weight: 600, colour: '#ffffffcc' }),
    newLayer('stars', 'stars', { name: 'Žvaigždės', x: 40, y: 835, w: 230, h: 34, colour: RARITY }),
    newLayer('text', 'copy', { name: 'Kopijos ID', x: 340, y: 842, w: 280, h: 28, text: '{copy}', font: 'mono', size: 20, weight: 400, align: 'right', colour: '#ffffff8c' }),
  ],
})
