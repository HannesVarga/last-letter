import { useState, type ReactNode } from 'react'
import { CATEGORY_INFO } from '../../../shared/categories.ts'
import type { LoseReason, Seat } from '../../../shared/engine.ts'
import { isMedley, matchWon } from '../../../shared/settings.ts'
import type { Session } from '../lib/session.ts'
import { listNames, Reactions, say } from '../ui/bits.tsx'
import { Wall } from '../ui/Wall.tsx'
import { Highlights, Missed, PosterButton } from './Recap.tsx'
import { TogetherOver } from './Together.tsx'
import { NewTrophies } from './Trophies.tsx'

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

/** "eight in a row", or nothing for a chain that is hardly one. */
export const inARow = (n: number): string => `${say(n)} in a row`

/** The strip above the poster: what happened, and what to do now. */
export function Headline({ title, children, actions, tag }: { title: string; children?: ReactNode; actions: ReactNode; tag?: ReactNode }) {
  return (
    <section className="headline">
      <div>
        {tag && <p className="tag">{tag}</p>}
        <h1>{title}</h1>
        {children}
      </div>
      <div className="acts">{actions}</div>
    </section>
  )
}

/** Another game, for whoever may start one, and the ways out. */
export function useNextSteps({ session: { view }, onAgain, rematch, onNewGame, onHistory, onHome, again, ask }: OverProps & { again: string; ask: string }) {
  const [busy, setBusy] = useState(false)
  const start = async () => {
    setBusy(true)
    await onAgain?.()
    setBusy(false)
  }
  return {
    first: onAgain
      ? <button type="button" className="block" disabled={busy} onClick={() => void start()}>{again}</button>
      : rematch?.ask && <button type="button" className="block" disabled={rematch.asked} onClick={() => void rematch.ask!()}>{rematch.asked ? 'Asked for another' : ask}</button>,
    rest: <>
      <button type="button" className={onAgain || rematch?.ask ? 'act' : 'block'} onClick={onNewGame}>{view.mode === 'online' ? 'Back to the room' : 'Change the setup'}</button>
      <button type="button" className="act" onClick={onHistory}>Game history</button>
      <button type="button" className="act" onClick={onHome}>Main menu</button>
    </>,
  }
}

/** Games won since these players started, once there is more than one. */
function Score({ session: { view, wins } }: { session: Session }) {
  const { match } = view.settings
  if (!match && wins.reduce((a, b) => a + b, 0) < 2) return null
  return (
    <section className="score-wrap">
      {match && <h2>First to {say(match)} wins</h2>}
      <ul className="score" aria-label="Games won">
        {view.players.map((p, seat) => <li key={seat} className={`c${seat}`}><span>{p.name}</span> <b>{wins[seat]}</b></li>)}
      </ul>
    </section>
  )
}

export function GameOver(props: OverProps) {
  return props.session.view.result!.winner === null ? <TogetherOver {...props} /> : <Verdict {...props} winner={props.session.view.result!.winner} />
}

function Verdict({ winner, ...props }: OverProps & { winner: Seat }) {
  const { session, rematch } = props
  const { view, you } = session
  const { match } = view.settings
  const decided = matchWon(view.settings, session.wins)
  const { loser, reason, backed } = view.result!
  const [win, lose] = [view.players[winner].name, view.players[loser].name]
  const stuck = view.letter && reason !== 'left' && reason !== 'bomb' ? ` on the letter ${view.letter}` : ''
  const beaten = view.players.flatMap((p, seat) => (p.out ? [{ ...p.out, name: p.name, seat: seat as Seat }] : [])).sort((a, b) => a.place - b.place)
  const n = view.chain.length
  const title = `${you === winner ? 'You win' : `${win} wins`}${decided ? ' the match' : ''}${n > 1 ? `, ${inARow(n)}` : ''}`
  const steps = useNextSteps({ ...props, again: !match ? 'Play again' : decided ? 'New match' : 'Next game', ask: match && !decided ? 'Ready for the next' : 'Ask for a rematch' })
  return (
    <main className="over">
      <Headline title={title} actions={<>{steps.first}<PosterButton title={title} view={view} />{steps.rest}</>}>
        <p>{isMedley(view.settings) ? 'A medley' : CATEGORY_INFO[view.category].label}. {you === loser ? 'You' : lose} {WHY[reason]}{stuck}{backed && <>, and {you === winner ? 'you' : win} backed it up with {backed}</>}.</p>
        {rematch && rematch.names.length > 0 && <p className="news" role="status">{listNames(rematch.names)} {rematch.names.length > 1 ? 'want' : 'wants'} a rematch!</p>}
      </Headline>
      <Wall view={view} poster />
      <div className="after">
        <Reactions session={session} showAll />
        <NewTrophies game={view.id} />
        {beaten.length > 1 && (
          <section>
            <h2>How it ended</h2>
            <ol className="standings">
              <li className={`c${winner}`}><b>1</b><strong>{win}</strong><small>won</small></li>
              {beaten.map((p) => <li key={p.seat} className={`c${p.seat}`}><b>{p.place}</b><strong>{p.name}</strong><small>{WHY[p.reason]}</small></li>)}
            </ol>
          </section>
        )}
        <Score session={session} />
        <Missed missed={view.missed} name={view.missed?.seat === you ? 'You' : view.players[view.missed?.seat ?? loser].name} />
        <Highlights view={view} />
      </div>
    </main>
  )
}
