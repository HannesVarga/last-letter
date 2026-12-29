import { useEffect, useState, type ReactNode } from 'react'
import { IDLE_SHOWN_MS, type ChainEntry, type GameView, type Seat } from '../../../shared/engine.ts'
import { firstLetter, fold, isLatin } from '../../../shared/normalize.ts'
import { CATEGORIES, SURPRISE, type Choice } from '../../../shared/pack.ts'
import { CHOICE_INFO } from '../../../shared/categories.ts'
import { REACTIONS } from '../../../shared/protocol.ts'
import type { Session } from '../lib/session.ts'
import { CHOICE_ICONS } from './Icons.tsx'
import { NeonRing } from './NeonRing.tsx'

export function Logo({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" className="logo" onClick={onClick} aria-label="Last Letter, main menu">
      <span className="logo-tiles" aria-hidden="true"><i>A</i><i>Z</i></span>
      <span className="logo-text">Last Letter</span>
    </button>
  )
}

/** A name with its first and last chain letters picked out. `at` marks another letter than the last one. */
export function Linked({ text, first = false, last = true, at }: { text: string; first?: boolean; last?: boolean; at?: number }) {
  if (!isLatin(text)) return <>{text}</>
  const chars = [...text]
  const isLetter = (c: string) => /[a-z]/.test(fold(c))
  const a = first ? chars.findIndex(isLetter) : -1
  const upTo = (i: number) => fold(chars.slice(0, i + 1).join('')).replace(/[^a-z]/g, '').length
  const z = at !== undefined ? chars.findIndex((c, i) => isLetter(c) && upTo(i) > at) : last ? chars.findLastIndex(isLetter) : -1
  const letters = chars.map((c, i) => (i === z ? <mark key={i} className="hit out">{c}</mark> : i === a ? <mark key={i} className="hit in">{c}</mark> : c))
  // Browsers may break a line before a marked letter, which would leave "Jed" on one line and "i" on the next.
  const parts: ReactNode[] = []
  for (let from = 0; from < chars.length;) {
    const space = chars.indexOf(' ', from)
    const to = space < 0 ? chars.length : space
    const marked = [a, z].some((i) => i >= from && i < to)
    // A very long word has to be able to break somewhere.
    parts.push(marked && to - from <= 12 ? <span key={`w${from}`} className="whole">{letters.slice(from, to)}</span> : letters.slice(from, to))
    if (space >= 0) parts.push(' ')
    from = to + 1
  }
  return <>{parts}</>
}

export function CategoryPicker({ value, onChange, disabled }: { value: Choice; onChange: (c: Choice) => void; disabled?: boolean }) {
  return (
    <fieldset className="categories" disabled={disabled}>
      <legend>Category</legend>
      {[...CATEGORIES, SURPRISE].map((c: Choice) => {
        const Icon = CHOICE_ICONS[c]
        return (
          <label key={c} className={`category ${c === value ? 'on' : ''}`}>
            <input type="radio" name="category" value={c} checked={c === value} onChange={() => onChange(c)} />
            <Icon size={26} />
            <span><strong>{CHOICE_INFO[c].label}</strong><small>{CHOICE_INFO[c].blurb}</small></span>
          </label>
        )
      })}
    </fieldset>
  )
}

const KIND = { f: 'Film', s: 'Series' }
let regions: Intl.DisplayNames | null = null
export function regionName(code: string): string {
  try {
    regions ??= new Intl.DisplayNames(['en'], { type: 'region' })
    return regions.of(code) ?? code
  } catch {
    return code
  }
}

/** The line under an answer: performer, year, or what it is also called. */
export function detail(e: Pick<ChainEntry, 'by' | 'year' | 'kind' | 'aka' | 'corrected'>): string {
  return [e.aka, e.by, e.kind && KIND[e.kind], e.year].filter(Boolean).join(' · ')
}

/** "Who's that?" is part of the game, so answers link to an article: English if there is one, or a big language. */
export function About({ id = '', children }: { id?: string; children: string }) {
  const url = /^Q\d+$/.test(id)
    ? `https://www.wikidata.org/wiki/Special:GoToLinkedPage/enwiki,svwiki,dewiki,eswiki,frwiki/${id}`
    : id.startsWith('sp:') ? `https://open.spotify.com/artist/${id.slice(3)}` : null
  return url ? <a className="about" href={url} target="_blank" rel="noreferrer" title={`Read about ${children}`}>{children}</a> : <>{children}</>
}

/** "Ada", "Ada and Bo" or "Ada, Bo and Cy". */
export function listNames(names: string[]): string {
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : (names[0] ?? '')
}

/** Whose face and colour a seat has: the computer is always the robot. */
export const faceOf = (view: Pick<GameView, 'players'>, seat: Seat): Seat => (view.players[seat].bot ? 3 : seat)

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

/** The small countdown in popups. */
export function SmallRing({ session }: { session: Session }) {
  const clock = useClock(session)
  return clock && <NeonRing left={clock.left} total={clock.total} paused={clock.paused} at={session.at} size="small" />
}

/** Quick reactions for online games. The latest ones appear beside the buttons when `showAll` is set, or for people without a seat. */
export function Reactions({ session, showAll = false }: { session: Session; showAll?: boolean }) {
  if (!session.reactions) return null
  const { list, send } = session.reactions
  return (
    <section className="reactions" aria-label="Reactions">
      <div>{REACTIONS.map((emoji, i) => <button key={emoji} type="button" aria-label={`React with ${emoji}`} onClick={() => send(i)}>{emoji}</button>)}</div>
      <p aria-live="polite">{list.filter((r) => showAll || r.seat === null).slice(-3).map((r) => <span key={r.id}>{r.name} <b>{r.emoji}</b></span>)}</p>
    </section>
  )
}

export function initial(name: string): string {
  return firstLetter(name) ?? '?'
}
