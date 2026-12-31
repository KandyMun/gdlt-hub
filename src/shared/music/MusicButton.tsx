import { useEffect, useRef, useState } from 'react'
import { useI18n } from '../i18n'
import { setSoundVolume, useSoundVolume } from '../sounds/sounds'
import { hasMusic, setMusic, setVolume, useMusic } from './music'

function Note({ off }: { off: boolean }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M9 18V5l12-2v13" />
      <circle cx="6" cy="18" r="3" />
      <circle cx="18" cy="16" r="3" />
      {off && <path d="M3 3l18 18" />}
    </svg>
  )
}

function Slider({ name, title, value, onChange }: { name: string; title: string; value: number; onChange: (to: number) => void }) {
  return (
    <label title={title} className="flex items-center justify-between gap-3 text-xs text-neutral-400">
      {name}
      <input
        type="range" min={0} max={100} value={Math.round(value * 100)} aria-label={title}
        onChange={(e) => onChange(Number(e.target.value) / 100)}
        className="w-28 accent-violet-500 cursor-pointer"
      />
    </label>
  )
}

// The volume of the music, while it is on, and of the sound effects (shared/sounds).
function Volumes() {
  const { t } = useI18n()
  const { on, volume } = useMusic()
  const sounds = useSoundVolume()
  return (
    <div className="flex flex-col gap-2">
      {on && <Slider name={t.music} title={t.music_volume} value={volume} onChange={setVolume} />}
      <Slider name={t.sounds} title={t.sound_volume} value={sounds} onChange={setSoundVolume} />
    </div>
  )
}

// Turns the background music on and off with one click. The volumes are under the button while
// the pointer is there, and after a click.
export default function MusicButton({ className = '' }: { className?: string }) {
  const { t } = useI18n()
  const { on } = useMusic()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const outside = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [open])
  if (!hasMusic) return null
  const label = on ? t.music_turn_off : t.music_turn_on
  return (
    <div
      ref={ref} className={`relative ${className}`}
      onPointerEnter={(e) => { if (e.pointerType === 'mouse') setOpen(true) }}
      onPointerLeave={(e) => { if (e.pointerType === 'mouse') setOpen(false) }}
    >
      <button
        type="button" aria-pressed={on} aria-label={label} title={label}
        onClick={() => { setMusic(!on); setOpen(true) }}
        className={`flex items-center justify-center rounded-lg p-2 hover:bg-neutral-800 transition-colors ${on ? 'text-violet-400 hover:text-violet-300' : 'text-neutral-400 hover:text-white'}`}
      >
        <Note off={!on} />
      </button>
      {open && (
        // The padding joins it to the button, so that the pointer can get there.
        <div className="absolute right-0 top-full pt-2 z-50">
          <div className="bg-neutral-900 border border-neutral-800 rounded-xl shadow-xl px-4 py-3"><Volumes /></div>
        </div>
      )}
    </div>
  )
}

// The same as a line of a menu, for narrow screens.
export function MusicMenuItem({ className = '' }: { className?: string }) {
  const { t } = useI18n()
  const { on } = useMusic()
  if (!hasMusic) return null
  return (
    <div className={className}>
      <button type="button" aria-pressed={on} onClick={() => setMusic(!on)} className="w-full text-left px-4 py-2 text-sm text-neutral-300 hover:bg-neutral-800 transition-colors">
        {on ? t.music_turn_off : t.music_turn_on}
      </button>
      <div className="px-4 pb-2"><Volumes /></div>
    </div>
  )
}
