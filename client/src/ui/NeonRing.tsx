import { useEffect, useRef } from 'react'
import { sound } from '../lib/sound.ts'

const R = 42
const LENGTH = 2 * Math.PI * R

interface Props {
  left: number
  /** What a full ring stands for. With more than this left, it waits there. */
  total: number
  paused: boolean
  /** performance.now() when `left` was measured. */
  at: number
  /** Only one ring on screen should tick. */
  audible?: boolean
  size?: 'large' | 'small'
}

/** The countdown. Always computed from the deadline, so it cannot drift. */
export function NeonRing({ left, total, paused, at, audible = false, size = 'large' }: Props) {
  const root = useRef<HTMLDivElement>(null)
  const arc = useRef<SVGCircleElement>(null)
  const digits = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    let frame = 0
    let shown = -1
    const draw = () => {
      const rest = Math.max(0, paused ? left : left - (performance.now() - at))
      const now = Math.min(rest, total)
      const seconds = Math.ceil(now / 1000)
      if (seconds !== shown) {
        if (digits.current) digits.current.textContent = String(seconds)
        if (root.current) root.current.dataset.tone = seconds > 5 ? 'go' : seconds > 3 ? 'hurry' : 'last'
        // A whole minute of ticking would drive everyone mad.
        if (audible && !paused && seconds > 0 && seconds <= (total > 10_000 ? 5 : 10)) sound('tick')
        shown = seconds
      }
      // The gap opens at twelve o'clock and grows clockwise.
      arc.current?.style.setProperty('stroke-dashoffset', String(-LENGTH * (1 - now / total)))
      if (!paused && now > 0) frame = requestAnimationFrame(draw)
    }
    draw()
    return () => cancelAnimationFrame(frame)
  }, [left, total, paused, at, audible])

  return (
    <div ref={root} className={`ring ring-${size}`} data-tone="go" role="timer" aria-label={paused ? 'Countdown paused' : 'Countdown running'}>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r="48" className="ring-disc" />
        <circle cx="50" cy="50" r={R} className="ring-track" />
        <circle ref={arc} cx="50" cy="50" r={R} className="ring-arc" strokeDasharray={LENGTH} transform="rotate(-90 50 50)" />
      </svg>
      <span ref={digits} />
      {paused && <small>paused</small>}
    </div>
  )
}
