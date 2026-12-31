import { soundLag, soundsReady, soundsSleep } from './sounds'

// Starts a sound together with the movements it belongs to. On a slow device what has just been
// put on the page is drawn a good while later, and wireless headphones play everything a little
// late, so neither may simply start at once.

const SEEN = 0.03 // a sound later than this is noticed, seconds
const LONGEST = 1000 // a page that isn't drawn at all (in another tab) isn't waited for longer, ms

// Call it from a layout effect, right after the change that starts the movements under `root`.
// `sound` is called once they are on the screen; `moving` when they begin, which is when the
// sound is heard. With `heard` false there is no sound to wait for; `hurry` doesn't wait for
// headphones, for things that follow each other too fast. Returns what calls it off.
export function startTogether(root: Element, { heard = true, hurry, sound, moving }: { heard?: boolean; hurry?: boolean; sound?: () => void; moving?: () => void }): () => void {
  const movements = root.getAnimations({ subtree: true }).filter((a) => a.startTime === null) // those that begin now
  const held = heard && !hurry && (soundsSleep() || soundLag() > SEEN)
  if (held) movements.forEach((a) => a.pause())

  let over = false
  const timers: ReturnType<typeof setTimeout>[] = []
  const later = (what: () => void, ms: number) => { timers.push(setTimeout(what, ms)) }
  const drawn = Promise.all([
    heard ? soundsReady() : undefined,
    new Promise((done) => requestAnimationFrame(done)),
    ...movements.map((a) => a.ready.catch(() => {})), // it fails when the movement is gone already
  ])
  Promise.race([drawn, new Promise<void>((done) => later(done, LONGEST))]).then(() => {
    if (over) return
    over = !held
    sound?.()
    if (!held) return moving?.()
    const lag = soundLag()
    const start = performance.now() + lag * 1000
    movements.forEach((a) => { a.startTime = start })
    later(() => { over = true; moving?.() }, lag * 1000)
  })
  return () => {
    timers.forEach(clearTimeout)
    if (over) return
    over = true
    if (held) movements.forEach((a) => { if (a.playState === 'paused') a.play() })
  }
}
