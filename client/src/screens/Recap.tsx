import { lettersOf } from '../../../shared/answers.ts'
import type { ChainEntry, GameView, Missed as MissedAnswers, Seat } from '../../../shared/engine.ts'
import { Art } from '../ui/Art.tsx'
import { About, detail, faceOf, listNames } from '../ui/bits.tsx'

/** What is needed to look back on a game, whether it is still running or long over. */
export type Played = Pick<GameView, 'chain' | 'players' | 'category' | 'mode'>

export function Chain({ view }: { view: Played }) {
  if (!view.chain.length) return null
  const alone = view.players.length === 1
  const row = (e: ChainEntry) => (
    <li key={e.n} className="link-row">
      <span className="n">{e.n}</span>
      <Art category={e.category ?? view.category} id={e.id} name={e.text} country={e.country} size="thumb" />
      <div>
        <strong><About id={e.id}>{e.text}</About>{e.rare && <b className="rare">Deep cut</b>}</strong>
        <small>{[detail(e), e.corrected ? `corrected from “${e.corrected}”` : e.approved ? (view.mode === 'solo' ? 'on your word' : `approved by ${view.players.length > 2 ? 'the others' : 'opponent'}`) : ''].filter(Boolean).join(' · ')}</small>
      </div>
      {!alone && <span className={`who who-${faceOf(view, e.player)}`}>{view.players[e.player].name}</span>}
      <span className="last" title={e.rerolled ? `${e.last} was replaced` : `Next letter: ${e.last}`}>{e.rerolled ? <><s>{e.last}</s>{e.rerolled}</> : e.last}</span>
    </li>
  )
  return (
    <section className={`chain ${alone ? 'chain-alone' : ''}`}>
      <h2>Name chain <b className="count">{view.chain.length}</b></h2>
      <ol reversed>{[...view.chain].reverse().map(row)}</ol>
    </section>
  )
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
  const by = (seat: Seat, more = '') => <dd className="by">{[!alone && players[seat].name, more].filter(Boolean).join(', ')}</dd>
  return (
    <dl className="highlights">
      <div><dt>Longest answer</dt><dd>{longest.text}</dd>{by(longest.player, alone ? `${lettersOf(longest.text).length} letters` : '')}</div>
      {quickest && <div><dt>Quickest answer</dt><dd>{quickest.text}</dd>{by(quickest.player, `${(quickest.ms! / 1000).toFixed(1)} s`)}</div>}
      {rarest && <div><dt>Rarest answer</dt><dd>{rarest.text}</dd>{by(rarest.player)}</div>}
      {!alone && <div><dt>Most answers</dt><dd>{most}</dd><dd className="by">{listNames(top)}</dd></div>}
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
