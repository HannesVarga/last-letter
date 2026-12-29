import { CATEGORY_INFO } from '../../../shared/categories.ts'
import type { LoseReason, Seat } from '../../../shared/engine.ts'
import type { Session } from '../lib/session.ts'
import { Avatar } from '../ui/Avatars.tsx'
import { Clock, Sparkle } from '../ui/Icons.tsx'
import { Chain } from './GameScreen.tsx'

export const WHY: Record<LoseReason, string> = { timeout: 'ran out of time', 'gave-up': 'gave up', left: 'left the game' }

interface Props { session: Session; onNewGame: () => void; onHistory: () => void; onHome: () => void }

export function GameOver({ session, onNewGame, onHistory, onHome }: Props) {
  const { view, you } = session
  const { winner, loser, reason } = view.result!
  const [win, lose] = [view.players[winner].name, view.players[loser].name]
  const stuck = view.letter && reason !== 'left' ? ` on the letter ${view.letter}` : ''
  const beaten = view.players.flatMap((p, seat) => (p.out ? [{ ...p.out, name: p.name, seat: seat as Seat }] : [])).sort((a, b) => a.place - b.place)
  return (
    <main className="over">
      <section className={`panel verdict ${typeof you === 'number' && you !== winner ? 'lost' : ''}`}>
        <Sparkle className="h1" /><Sparkle className="h2" /><Sparkle className="h3" />
        <div className="verdict-faces"><Avatar seat={winner} className="winner" />{beaten.map((p) => <Avatar key={p.seat} seat={p.seat} className="loser" />)}</div>
        <h1>{you === null ? `${win} wins!` : you === winner ? 'You win!' : `${win} wins`}</h1>
        <p>{you === loser ? 'You' : lose} {WHY[reason]}{stuck}.</p>
        <p className="hint">{CATEGORY_INFO[view.category].label} · {view.chain.length === 1 ? '1 answer' : `${view.chain.length} answers`} in the chain</p>
        {beaten.length > 1 && (
          <ol className="standings">
            <li><b>1</b><Avatar seat={winner} /><strong>{win}</strong><small>Winner</small></li>
            {beaten.map((p) => <li key={p.seat}><b>{p.place}</b><Avatar seat={p.seat} /><strong>{p.name}</strong><small>{WHY[p.reason]}</small></li>)}
          </ol>
        )}
        <div className="row center">
          <button type="button" className="button primary big" onClick={onNewGame}>New game</button>
          <button type="button" className="button quiet" onClick={onHistory}><Clock size={18} /> Game history</button>
          <button type="button" className="button quiet" onClick={onHome}>Main menu</button>
        </div>
      </section>
      <Chain view={view} />
    </main>
  )
}
