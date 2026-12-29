import { useEffect, useRef, useState, type ReactNode } from 'react'
import { lettersOf } from '../../../shared/answers.ts'
import type { ChainEntry, Missed as MissedAnswers, Seat } from '../../../shared/engine.ts'
import { drawPoster } from '../lib/poster.ts'
import { About, listNames } from '../ui/bits.tsx'
import type { Played } from '../ui/Wall.tsx'

/** A fact about the game that just ended, set large. */
function Fact({ label, children, by }: { label: string; children: ReactNode; by?: string }) {
  return <div className="fact"><dt>{label}</dt><dd>{children}</dd>{by && <dd className="by">{by}</dd>}</div>
}

/** Something to brag about after the game. */
export function Highlights({ view: { chain, players } }: { view: Pick<Played, 'chain' | 'players'> }) {
  if (chain.length < 3) return null
  const best = (score: (e: ChainEntry) => number) => chain.reduce((a, b) => (score(b) > score(a) ? b : a))
  const longest = best((e) => lettersOf(e.text).length)
  const timed = chain.filter((e) => e.ms !== undefined)
  const quickest = timed.length ? timed.reduce((a, b) => (b.ms! < a.ms! ? b : a)) : null
  const known = chain.filter((e) => e.fame !== undefined)
  const rarest = known.length ? known.reduce((a, b) => (b.fame! < a.fame! ? b : a)) : null
  const counts = players.map((_, seat) => chain.filter((e) => e.player === seat).length)
  const most = Math.max(...counts)
  const top = players.filter((_, seat) => counts[seat] === most).map((p) => p.name)
  const alone = players.length === 1
  const by = (seat: Seat, more = '') => [!alone && players[seat].name, more].filter(Boolean).join(', ')
  return (
    <dl className="facts-wall">
      <Fact label="Longest answer" by={by(longest.player, `${lettersOf(longest.text).length} letters`)}>{longest.text}</Fact>
      {quickest && <Fact label="Quickest answer" by={by(quickest.player, `${(quickest.ms! / 1000).toFixed(1)} s`)}>{quickest.text}</Fact>}
      {rarest && <Fact label="Rarest answer" by={by(rarest.player)}>{rarest.text}</Fact>}
      {!alone && <Fact label="Most answers" by={listNames(top)}>{most}</Fact>}
    </dl>
  )
}

/** What someone could have said on the letter that ended their game. */
export function Missed({ missed, name }: { missed: MissedAnswers | null; name: string }) {
  if (!missed) return null
  return (
    <section className="missed">
      <h2>{name} could have said</h2>
      <ul>{missed.answers.map((a) => <li key={a.text}><strong><About id={a.id}>{a.text}</About></strong>{a.by && <small>{a.by}</small>}</li>)}</ul>
    </section>
  )
}

/** Saves the chain as a picture, or opens the share sheet on a phone. */
export function PosterButton({ title, view, main = false }: { title: string; view: Played; main?: boolean }) {
  const [state, setState] = useState<'idle' | 'busy' | 'saved' | 'failed'>('idle')
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  if (view.chain.length < 2) return null
  const phone = matchMedia('(pointer: coarse)').matches && 'canShare' in navigator
  const make = async () => {
    setState('busy')
    try {
      const file = new File([await drawPoster({ title, ...view })], 'last-letter.png', { type: 'image/png' })
      if (phone && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file] }).catch(() => {})
        return setState('idle')
      }
      const link = document.createElement('a')
      link.href = URL.createObjectURL(file)
      link.download = file.name
      link.click()
      setTimeout(() => URL.revokeObjectURL(link.href), 10_000)
      setState('saved')
    } catch {
      setState('failed')
    }
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setState('idle'), 2_500)
  }
  return <button type="button" className={main ? 'block' : 'act'} disabled={state === 'busy'} onClick={() => void make()}>{state === 'busy' ? 'Printing…' : state === 'saved' ? 'Saved as a picture' : state === 'failed' ? 'That didn’t work here' : phone ? 'Share the poster' : 'Save the poster'}</button>
}
