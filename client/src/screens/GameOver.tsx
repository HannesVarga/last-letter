import { useState } from 'react'
import { CATEGORY_INFO } from '../../../shared/categories.ts'
import { lettersOf } from '../../../shared/answers.ts'
import type { ChainEntry, GameView, LoseReason, Seat } from '../../../shared/engine.ts'
import type { Session } from '../lib/session.ts'
import { Avatar } from '../ui/Avatars.tsx'
import { faceOf, listNames, Reactions } from '../ui/bits.tsx'
import { Clock, Sparkle } from '../ui/Icons.tsx'
import { Chain } from './GameScreen.tsx'

export const WHY: Record<LoseReason, string> = { timeout: 'ran out of time', 'gave-up': 'gave up', left: 'left the game', bomb: 'was holding the bomb' }

interface Props {
  session: Session
  /** Straight into another game with the same players and settings, for whoever may start one. */
  onAgain?: () => Promise<unknown>
  /** Online: who else wants another game, and a way for guests to ask the host for one. */
  rematch?: { names: string[]; asked: boolean; ask?: () => Promise<unknown> }
  onNewGame: () => void
  onHistory: () => void
  onHome: () => void
}

/** Something to brag about after the game. */
function Highlights({ view }: { view: GameView }) {
  const { chain, players } = view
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
  return (
    <dl className="highlights">
      <div><dt>Longest answer</dt><dd>{longest.text}</dd><dd className="by">{players[longest.player].name}</dd></div>
      {quickest && <div><dt>Quickest answer</dt><dd>{quickest.text}</dd><dd className="by">{players[quickest.player].name}, {(quickest.ms! / 1000).toFixed(1)} s</dd></div>}
      {rarest && <div><dt>Rarest answer</dt><dd>{rarest.text}</dd><dd className="by">{players[rarest.player].name}</dd></div>}
      <div><dt>Most answers</dt><dd>{most}</dd><dd className="by">{listNames(top)}</dd></div>
    </dl>
  )
}

/** What the loser could have said. */
function Missed({ session: { view, you } }: { session: Session }) {
  const { missed } = view
  if (!missed) return null
  return (
    <section className="missed">
      <h2>{missed.seat === you ? 'You' : view.players[missed.seat].name} could have said</h2>
      <ul>{missed.answers.map((a) => <li key={a.text}><strong>{a.text}</strong>{a.by && <small>{a.by}</small>}</li>)}</ul>
    </section>
  )
}

/** Games won since these players started, once there is more than one. */
function Score({ session: { view, wins } }: { session: Session }) {
  if (wins.reduce((a, b) => a + b, 0) < 2) return null
  return (
    <ul className="score" aria-label="Games won">
      {view.players.map((p, seat) => <li key={seat} className={`who-${faceOf(view, seat as Seat)}`}><span>{p.name}</span> <b>{wins[seat]}</b></li>)}
    </ul>
  )
}

export function GameOver({ session, onAgain, rematch, onNewGame, onHistory, onHome }: Props) {
  const { view, you } = session
  const [busy, setBusy] = useState(false)
  const again = async () => {
    setBusy(true)
    await onAgain?.()
    setBusy(false)
  }
  const { winner, loser, reason, backed } = view.result!
  const [win, lose] = [view.players[winner].name, view.players[loser].name]
  const stuck = view.letter && reason !== 'left' && reason !== 'bomb' ? ` on the letter ${view.letter}` : ''
  const beaten = view.players.flatMap((p, seat) => (p.out ? [{ ...p.out, name: p.name, seat: seat as Seat }] : [])).sort((a, b) => a.place - b.place)
  return (
    <main className="over">
      <section className={`panel verdict ${typeof you === 'number' && you !== winner ? 'lost' : ''}`}>
        <Sparkle className="h1" /><Sparkle className="h2" /><Sparkle className="h3" />
        <div className="verdict-faces"><Avatar seat={faceOf(view, winner)} className="winner" />{beaten.map((p) => <Avatar key={p.seat} seat={faceOf(view, p.seat)} className="loser" />)}</div>
        <h1>{you === null ? `${win} wins!` : you === winner ? 'You win!' : `${win} wins`}</h1>
        <p>{you === loser ? 'You' : lose} {WHY[reason]}{stuck}{backed && <>, and {you === winner ? 'you' : win} backed it up with <b>{backed}</b></>}.</p>
        <p className="hint">{CATEGORY_INFO[view.category].label} · {view.chain.length === 1 ? '1 answer' : `${view.chain.length} answers`} in the chain</p>
        {beaten.length > 1 && (
          <ol className="standings">
            <li><b>1</b><Avatar seat={winner} /><strong>{win}</strong><small>Winner</small></li>
            {beaten.map((p) => <li key={p.seat}><b>{p.place}</b><Avatar seat={p.seat} /><strong>{p.name}</strong><small>{WHY[p.reason]}</small></li>)}
          </ol>
        )}
        <Missed session={session} />
        <Score session={session} />
        <Highlights view={view} />
        {rematch && rematch.names.length > 0 && <p className="wants" role="status">{listNames(rematch.names)} {rematch.names.length > 1 ? 'want' : 'wants'} a rematch!</p>}
        <div className="row center">
          {onAgain && <button type="button" className="button primary big" disabled={busy} onClick={() => void again()}>Play again</button>}
          {rematch?.ask && <button type="button" className="button primary big" disabled={rematch.asked} onClick={() => void rematch.ask!()}>{rematch.asked ? 'Rematch requested' : 'Ask for a rematch'}</button>}
          <button type="button" className={`button ${onAgain || rematch?.ask ? 'purple' : 'primary big'}`} onClick={onNewGame}>{view.mode === 'online' ? 'Back to the room' : 'Change setup'}</button>
          <button type="button" className="button quiet" onClick={onHistory}><Clock size={18} /> Game history</button>
          <button type="button" className="button quiet" onClick={onHome}>Main menu</button>
        </div>
        <Reactions session={session} showAll />
      </section>
      <Chain view={view} />
    </main>
  )
}
