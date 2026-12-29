import { useEffect, useRef, useState } from 'react'
import { READ_MS, SPIN_MS } from '../../../shared/engine.ts'
import { CATEGORY_INFO } from '../../../shared/categories.ts'
import type { Category } from '../../../shared/pack.ts'
import { detoursFor, isMedley, ruleText, ruleTitle, type ChaosId } from '../../../shared/settings.ts'
import type { Session } from '../lib/session.ts'
import { sound } from '../lib/sound.ts'
import { Dialog } from '../ui/Dialog.tsx'
import { CATEGORY_ICONS, CHAOS_ICONS } from '../ui/Icons.tsx'

const TURNS = 6
const point = (angle: number, radius: number) => `${(radius * Math.sin(angle)).toFixed(2)} ${(-radius * Math.cos(angle)).toFixed(2)}`

/** Colours take turns, and the last slice never matches the first one beside it. */
const hueOf = (i: number, count: number) => (i === count - 1 && i % 4 === 0 ? 2 : i % 4)

type Slice = ChaosId | Category
const iconOf = (slice: Slice) => ({ ...CHAOS_ICONS, ...CATEGORY_ICONS })[slice]

function Slices({ slices }: { slices: Slice[] }) {
  const size = (2 * Math.PI) / slices.length
  return slices.map((id, i) => {
    const Icon = iconOf(id)
    return (
      <g key={i}>
        <path d={`M0 0 L${point(i * size, 96)} A96 96 0 0 1 ${point((i + 1) * size, 96)} Z`} className={`slice slice-${hueOf(i, slices.length)}`} />
        <g transform={`rotate(${(((i + 0.5) * size) * 180) / Math.PI})`}><Icon x={-11} y={-82} size={22} /></g>
      </g>
    )
  })
}

/** The chaos wheel. The game has already drawn the result; this shows it turning there. */
export function SpinPopup({ session }: { session: Session }) {
  const { view, you, at, act } = session
  const { rule, left } = view.spin!
  // A medley only ever changes the category, so those are what is on its wheel.
  const medley = isMedley(view.settings)
  const wheel: Slice[] = medley ? [view.category, ...detoursFor(view.settings).filter((c) => c !== view.category)] : view.spin!.wheel
  const drawn: Slice = medley ? rule.category! : rule.id
  const disc = useRef<SVGGElement>(null)
  const go = useRef<HTMLButtonElement>(null)
  // A wheel with only a few modes repeats them, so it still looks like one.
  const slices = Array.from({ length: Math.ceil(6 / wheel.length) }, () => wheel).flat()
  const begun = at - (SPIN_MS + READ_MS - left)
  const [stopped, setStopped] = useState(() => performance.now() - begun >= SPIN_MS || matchMedia('(prefers-reduced-motion: reduce)').matches)
  const mine = you === null || you === view.turn
  const player = view.players[view.turn].name
  const Icon = iconOf(drawn)
  const Base = CATEGORY_ICONS[view.current]
  // A detour ends when the wheel spins again, which is easy to miss.
  const last = view.chain.at(-1)
  const back = !!last?.category && last.category !== view.current

  useEffect(() => {
    const slice = 360 / slices.length
    const goal = 360 * TURNS - (slices.indexOf(drawn) + 0.5) * slice
    let frame = 0
    let passed = -1
    const draw = () => {
      const t = stopped ? 1 : Math.min(1, Math.max(0, (performance.now() - begun) / SPIN_MS))
      const angle = goal * (1 - (1 - t) ** 4)
      disc.current?.setAttribute('transform', `rotate(${angle.toFixed(2)})`)
      const slot = Math.floor(angle / slice)
      if (slot !== passed && passed >= 0 && t < 1) sound('tick')
      passed = slot
      if (t < 1) frame = requestAnimationFrame(draw)
      else if (!stopped) {
        sound('chaos')
        setStopped(true)
      }
    }
    draw()
    return () => cancelAnimationFrame(frame)
    // The wheel turns once; later updates of the same spin must not restart it.
  }, [stopped])

  // The button can only be pressed once the server agrees that the wheel has stopped.
  const [ready, setReady] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setReady(true), Math.max(0, SPIN_MS + 150 - (performance.now() - begun)))
    return () => clearTimeout(timer)
  }, [])
  useEffect(() => { if (ready) go.current?.focus() }, [ready])

  return (
    <Dialog title={medley ? 'Next category' : 'Chaos wheel'}>
      <div className="spin">
        {view.notice && view.notice.tone !== 'good' && <p className={`spin-news feedback ${view.notice.tone}`}>{view.notice.text}</p>}
        <svg viewBox="-104 -108 208 212" className="wheel" aria-hidden="true">
          <circle r="100" className="wheel-rim" />
          <g ref={disc}><Slices slices={slices} /></g>
          <circle r="21" className="wheel-hub" />
          {stopped && <g className="wheel-pick"><Icon x={-13} y={-13} size={26} /></g>}
          <path d="M-11 -106 L11 -106 L0 -84 Z" className="wheel-pointer" />
        </svg>
        <div className="spin-result" aria-live="polite">
          {stopped
            ? <><h3>{medley ? CATEGORY_INFO[rule.category!].label : ruleTitle(rule)}</h3><p>{medley ? `Name ${CATEGORY_INFO[rule.category!].one} this round.` : ruleText(rule)}</p>{!rule.category && <p className={`spin-category ${back ? 'switched' : ''}`}><Base size={18} /> {back ? 'Back to' : 'Still'} {CATEGORY_INFO[view.current].label.toLowerCase()}</p>}</>
            : <p className="hint">Round and round it goes…</p>}
        </div>
        {mine
          ? <button ref={go} type="button" className="button primary big" disabled={!ready} onClick={() => void act({ type: 'ready' })}>{you === null ? `${player}, go!` : 'Let’s go!'}</button>
          : <p className="hint">{player} goes first, in a few seconds.</p>}
      </div>
    </Dialog>
  )
}
