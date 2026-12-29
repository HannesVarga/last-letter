import { useEffect, useRef, useState } from 'react'
import { IDLE_SHOWN_MS } from '../../../shared/engine.ts'
import type { Session } from '../lib/session.ts'
import { sound } from '../lib/sound.ts'

/** The clock as players should see it. One that only stops stalling stays out of sight until it is nearly over. */
export function useClock({ view, at }: Session) {
  const { timer } = view
  const early = timer?.quiet ? timer.left - IDLE_SHOWN_MS - (performance.now() - at) : 0
  const [, wake] = useState(0)
  useEffect(() => {
    if (early <= 0 || timer?.paused) return
    const t = setTimeout(() => wake((n) => n + 1), early + 20)
    return () => clearTimeout(t)
  }, [timer])
  if (!timer || early > 0) return null
  return timer.quiet ? { ...timer, total: IDLE_SHOWN_MS } : timer
}

type Clock = NonNullable<ReturnType<typeof useClock>>

/** Runs `draw` on every frame. Always computed from the deadline, so it cannot drift. With more left than `total`, it waits there. */
function useFrames({ left, total, paused }: Clock, at: number, audible: boolean, draw: (part: number, seconds: number) => void) {
  const latest = useRef(draw)
  latest.current = draw
  useEffect(() => {
    let frame = 0
    let shown = -1
    const step = () => {
      const now = Math.min(Math.max(0, paused ? left : left - (performance.now() - at)), total)
      const seconds = Math.ceil(now / 1000)
      // A whole minute of ticking would drive everyone mad.
      if (seconds !== shown && audible && !paused && seconds > 0 && seconds <= (total > 10_000 ? 5 : 10)) sound('tick')
      shown = seconds
      latest.current(now / total, seconds)
      if (!paused && now > 0) frame = requestAnimationFrame(step)
    }
    step()
    return () => cancelAnimationFrame(frame)
  }, [left, total, paused, at, audible])
}

const toneOf = (seconds: number) => (seconds > 5 ? 'go' : seconds > 3 ? 'hurry' : 'last')

/** The time left as colour running down the screen, with the seconds riding on its edge. */
export function Drain({ clock, at }: { clock: Clock; at: number }) {
  const sheet = useRef<HTMLDivElement>(null)
  const number = useRef<HTMLElement>(null)
  useFrames(clock, at, true, (part, seconds) => {
    const drained = sheet.current!.firstElementChild as HTMLElement
    drained.style.transform = `translateY(${(-100 * part).toFixed(3)}%)`
    const el = number.current!
    const text = String(seconds)
    if (el.textContent !== text) {
      el.textContent = text
      el.dataset.tone = toneOf(seconds)
    }
    const lane = el.parentElement!
    const edge = sheet.current!.clientHeight * (1 - part) - lane.offsetTop
    const y = Math.max(0, Math.min(lane.clientHeight - el.offsetHeight, edge - el.offsetHeight))
    el.style.translate = `0 ${y.toFixed(1)}px`
  })
  return (
    <>
      <div ref={sheet} className="drain" aria-hidden="true"><i /></div>
      <div className="lane" role="timer" aria-label={clock.paused ? 'Countdown paused' : 'Countdown running'}>
        <b ref={number} />
      </div>
    </>
  )
}

/** The seconds left, for popups. */
export function Seconds({ session }: { session: Session }) {
  const clock = useClock(session)
  return clock && <SecondsLeft clock={clock} at={session.at} />
}

function SecondsLeft({ clock, at }: { clock: Clock; at: number }) {
  const number = useRef<HTMLElement>(null)
  useFrames(clock, at, false, (_, seconds) => {
    number.current!.textContent = String(seconds)
    number.current!.dataset.tone = toneOf(seconds)
  })
  return <span className="seconds" role="timer" aria-label={clock.paused ? 'Countdown paused' : 'Countdown running'}><b ref={number} />{clock.paused && <small>paused</small>}</span>
}
