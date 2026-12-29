import type { ChainEntry } from '../../../shared/engine.ts'
import { REACTIONS } from '../../../shared/protocol.ts'
import type { Session } from '../lib/session.ts'

/** The name of the game is the first word of a chain. */
export function Logo({ onClick }: { onClick: () => void }) {
  return <button type="button" className="logo" onClick={onClick} aria-label="Last Letter, main menu">Last lette<b>r</b></button>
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

/** What else there is to say about an answer: performer, year, or what it is also called. */
export function detail(e: Pick<ChainEntry, 'by' | 'year' | 'kind' | 'aka' | 'corrected'>): string {
  return [e.aka, e.by, e.kind && KIND[e.kind], e.year].filter(Boolean).join(', ')
}

/** "Who's that?" is part of the game, so answers link to an article: English if there is one, or a big language. */
export function aboutLink(id = ''): string | null {
  return /^Q\d+$/.test(id)
    ? `https://www.wikidata.org/wiki/Special:GoToLinkedPage/enwiki,svwiki,dewiki,eswiki,frwiki/${id}`
    : id.startsWith('sp:') ? `https://open.spotify.com/artist/${id.slice(3)}` : null
}
export function About({ id, children }: { id?: string; children: string }) {
  const url = aboutLink(id)
  return url ? <a href={url} target="_blank" rel="noreferrer" title={`Read about ${children}`}>{children}</a> : <>{children}</>
}

/** "Ada", "Ada and Bo" or "Ada, Bo and Cy". */
export function listNames(names: string[]): string {
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : (names[0] ?? '')
}

const NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve']
/** Small numbers as words, as they would be said. */
export const say = (n: number): string => NUMBERS[n] ?? String(n)
/** "one life", "two lives". */
export const count = (n: number, one: string, many = `${one}s`): string => `${say(n)} ${n === 1 ? one : many}`

/** Quick reactions for online games. The latest ones appear beside the buttons when `showAll` is set, or for people without a seat. */
export function Reactions({ session, showAll = false }: { session: Session; showAll?: boolean }) {
  if (!session.reactions) return null
  const { list, send } = session.reactions
  return (
    <section className="reactions" aria-label="Reactions">
      <div>{REACTIONS.map((emoji, i) => <button key={emoji} type="button" aria-label={`React with ${emoji}`} onClick={() => send(i)}>{emoji}</button>)}</div>
      <p aria-live="polite">{list.filter((r) => showAll || r.seat === null).slice(-3).map((r) => <span key={r.id}>{r.name} {r.emoji}</span>)}</p>
    </section>
  )
}
