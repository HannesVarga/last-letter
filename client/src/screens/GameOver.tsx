import { CATEGORY_INFO } from '../../../shared/categories.ts'
import type { Session } from '../lib/session.ts'
import { Avatar } from '../ui/Avatars.tsx'
import { Clock, Sparkle } from '../ui/Icons.tsx'
import { Chain } from './GameScreen.tsx'

interface Props { session: Session; onNewGame: () => void; onHistory: () => void; onHome: () => void }

export function GameOver({ session, onNewGame, onHistory, onHome }: Props) {
  const { view, you } = session
  const { winner, loser, reason } = view.result!
  const [win, lose] = [view.players[winner].name, view.players[loser].name]
  const why = reason === 'timeout' ? 'ran out of time' : 'gave up'
  const stuck = view.letter ? ` on the letter ${view.letter}` : ''
  return (
    <main className="over">
      <section className={`panel verdict ${you === loser ? 'lost' : ''}`}>
        <Sparkle className="h1" /><Sparkle className="h2" /><Sparkle className="h3" />
        <div className="verdict-faces"><Avatar seat={winner} className="winner" /><Avatar seat={loser} className="loser" /></div>
        <h1>{you === null ? `${win} wins!` : you === winner ? 'You win!' : `${win} wins`}</h1>
        <p>{you === loser ? 'You' : lose} {why}{stuck}.</p>
        <p className="hint">{CATEGORY_INFO[view.category].label} · {view.chain.length === 1 ? '1 answer' : `${view.chain.length} answers`} in the chain</p>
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
