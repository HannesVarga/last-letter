import { useState } from 'react'
import { CATEGORY_INFO } from '../../../shared/categories.ts'
import type { LoseReason, Seat } from '../../../shared/engine.ts'
import { isMedley, matchWon } from '../../../shared/settings.ts'
import type { Session } from '../lib/session.ts'
import { Avatar } from '../ui/Avatars.tsx'
import { Confetti } from '../ui/Confetti.tsx'
import { faceOf, listNames, Reactions } from '../ui/bits.tsx'
import { Clock, Sparkle } from '../ui/Icons.tsx'
import { Chain, Highlights, Missed } from './Recap.tsx'
import { NewTrophies } from './Trophies.tsx'
import { TogetherOver } from './Together.tsx'

export const WHY: Record<LoseReason, string> = { timeout: 'ran out of time', 'gave-up': 'gave up', left: 'left the game', bomb: 'was holding the bomb' }

export interface OverProps {
  session: Session
  /** Straight into another game with the same players and settings, for whoever may start one. */
  onAgain?: () => Promise<unknown>
  /** Online: who else wants another game, and a way for guests to ask the host for one. */
  rematch?: { names: string[]; asked: boolean; ask?: () => Promise<unknown> }
  onNewGame: () => void
  onHistory: () => void
  onHome: () => void
}

/** Games won since these players started, once there is more than one. */
function Score({ session: { view, wins } }: { session: Session }) {
  const { match } = view.settings
  if (!match && wins.reduce((a, b) => a + b, 0) < 2) return null
  return (
    <>
    {match && <p className="hint">First to {match} wins</p>}
    <ul className="score" aria-label="Games won">
      {view.players.map((p, seat) => <li key={seat} className={`who-${faceOf(view, seat as Seat)}`}><span>{p.name}</span> <b>{wins[seat]}</b></li>)}
    </ul>
    </>
  )
}

export function GameOver(props: OverProps) {
  return props.session.view.result!.winner === null ? <TogetherOver {...props} /> : <Verdict {...props} winner={props.session.view.result!.winner} />
}

function Verdict({ session, onAgain, rematch, onNewGame, onHistory, onHome, winner }: OverProps & { winner: Seat }) {
  const { view, you } = session
  const [busy, setBusy] = useState(false)
  const again = async () => {
    setBusy(true)
    await onAgain?.()
    setBusy(false)
  }
  const { match } = view.settings
  const decided = matchWon(view.settings, session.wins)
  const { loser, reason, backed } = view.result!
  const [win, lose] = [view.players[winner].name, view.players[loser].name]
  const stuck = view.letter && reason !== 'left' && reason !== 'bomb' ? ` on the letter ${view.letter}` : ''
  const beaten = view.players.flatMap((p, seat) => (p.out ? [{ ...p.out, name: p.name, seat: seat as Seat }] : [])).sort((a, b) => a.place - b.place)
  return (
    <main className="over">
      <section className={`panel verdict ${typeof you === 'number' && you !== winner ? 'lost' : ''}`}>
        {(you === null || you === winner) && <Confetti />}
        <Sparkle className="h1" /><Sparkle className="h2" /><Sparkle className="h3" />
        <div className="verdict-faces"><Avatar seat={faceOf(view, winner)} className="winner" />{beaten.map((p) => <Avatar key={p.seat} seat={faceOf(view, p.seat)} className="loser" />)}</div>
        <h1>{you === null ? `${win} wins${decided ? ' the match' : ''}!` : you === winner ? `You win${decided ? ' the match' : ''}!` : `${win} wins${decided ? ' the match' : ''}`}</h1>
        <p>{you === loser ? 'You' : lose} {WHY[reason]}{stuck}{backed && <>, and {you === winner ? 'you' : win} backed it up with <b>{backed}</b></>}.</p>
        <p className="hint">{isMedley(view.settings) ? 'Medley' : CATEGORY_INFO[view.category].label} · {view.chain.length === 1 ? '1 answer' : `${view.chain.length} answers`} in the chain</p>
        {beaten.length > 1 && (
          <ol className="standings">
            <li><b>1</b><Avatar seat={winner} /><strong>{win}</strong><small>Winner</small></li>
            {beaten.map((p) => <li key={p.seat}><b>{p.place}</b><Avatar seat={p.seat} /><strong>{p.name}</strong><small>{WHY[p.reason]}</small></li>)}
          </ol>
        )}
        <NewTrophies game={view.id} />
        <Missed missed={view.missed} name={view.missed?.seat === you ? 'You' : view.players[view.missed?.seat ?? loser].name} />
        <Score session={session} />
        <Highlights view={view} />
        {rematch && rematch.names.length > 0 && <p className="wants" role="status">{listNames(rematch.names)} {rematch.names.length > 1 ? 'want' : 'wants'} a rematch!</p>}
        <div className="row center">
          {onAgain && <button type="button" className="button primary big" disabled={busy} onClick={() => void again()}>{!match ? 'Play again' : decided ? 'New match' : 'Next game'}</button>}
          {rematch?.ask && <button type="button" className="button primary big" disabled={rematch.asked} onClick={() => void rematch.ask!()}>{rematch.asked ? 'Rematch requested' : match && !decided ? 'Ready for the next game' : 'Ask for a rematch'}</button>}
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
