import { useState } from 'react'
import { CATEGORY_INFO } from '../../../shared/categories.ts'
import { LETTER_COST_MS, TOGETHER_MS, type Level, type Seat } from '../../../shared/engine.ts'
import { BOTS, LEVELS } from '../../../shared/bot.ts'
import { SURPRISE, type Choice } from '../../../shared/pack.ts'
import { bestOf } from '../lib/scores.ts'
import type { Session } from '../lib/session.ts'
import { Avatar } from '../ui/Avatars.tsx'
import { listNames, Reactions } from '../ui/bits.tsx'
import { Confetti } from '../ui/Confetti.tsx'
import { Clock, Sparkle } from '../ui/Icons.tsx'
import type { OverProps } from './GameOver.tsx'
import { Chain, Highlights, Missed } from './Recap.tsx'
import { ChallengeButton, Versus } from './Challenge.tsx'
import { NewTrophies } from './Trophies.tsx'

/** How the shared clock works, where the other game settings would be. */
export function TogetherNote({ category, size }: { category?: Choice; size?: number }) {
  const best = category && category !== SURPRISE && size ? bestOf(category, size).n : null
  return (
    <div className="together-note">
      <p>The clock starts at {TOGETHER_MS / 1000} seconds. Every answer adds a few more, and rare ones add extra. If you’re stuck, a new letter costs {LETTER_COST_MS / 1000} seconds.</p>
      {best !== null && <p><b>{best ? `Your record in ${CATEGORY_INFO[category as keyof typeof CATEGORY_INFO].label.toLowerCase()}: ${best} in a row` : 'No record here yet. Set the first one!'}</b></p>}
    </div>
  )
}

/** The next thing to beat: a computer's score in the daily challenge, or your own record. */
function goalOf({ view, daily }: Session, best: number): { from: number; to: number; text: string } {
  const n = view.chain.length
  const left = (to: number) => `${to - n + 1} more`
  if (daily) {
    const ranked = [...LEVELS].sort((a, b) => daily.rivals[a] - daily.rivals[b])
    const next = ranked.find((l) => daily.rivals[l] >= n)
    const beaten = ranked.filter((l) => daily.rivals[l] < n).map((l) => BOTS[l].name)
    if (!next) return { from: 0, to: n, text: 'You’ve beaten every computer!' }
    return { from: beaten.length ? daily.rivals[ranked[beaten.length - 1]] : 0, to: daily.rivals[next] + 1, text: `${left(daily.rivals[next])} to beat ${BOTS[next as Level].name}` }
  }
  if (!best) return { from: 0, to: 10, text: n < 10 ? 'Set your first record' : 'A fine first record' }
  return n > best ? { from: 0, to: n, text: 'A new record!' } : { from: 0, to: best + 1, text: `${left(best)} for a new record` }
}

export function GoalBar({ session }: { session: Session }) {
  const { view } = session
  const [best] = useState(() => bestOf(view.category, view.players.length).n)
  const n = view.chain.length
  const { from, to, text } = goalOf(session, best)
  return (
    <section className="goal" aria-label="Progress">
      <p className="goal-count"><b key={n}>{n}</b><span>in a row</span></p>
      <div>
        <p>{text}</p>
        <div className="goal-track" aria-hidden="true"><i style={{ width: `${Math.min(100, (100 * Math.max(0, n - from)) / Math.max(1, to - from))}%` }} /></div>
      </div>
    </section>
  )
}

/** The end of a game that nobody could lose. */
export function TogetherOver({ session, onAgain, rematch, onNewGame, onHistory, onHome }: OverProps) {
  const { view, you } = session
  const [busy, setBusy] = useState(false)
  const again = async () => {
    setBusy(true)
    await onAgain?.()
    setBusy(false)
  }
  const n = view.chain.length
  const { loser, reason } = view.result!
  const { label } = CATEGORY_INFO[view.category]
  const best = bestOf(view.category, view.players.length)
  const record = n > 0 && (best.id === view.id || n > best.n)
  const alone = view.players.length === 1
  return (
    <main className="over">
      <section className="panel verdict team">
        {record && <Confetti />}
        <Sparkle className="h1" /><Sparkle className="h2" /><Sparkle className="h3" />
        <div className="verdict-faces">{view.players.map((p, seat) => <Avatar key={p.name} seat={seat as Seat} className="member" />)}</div>
        <h1>{n === 0 ? 'No chain yet' : `${n} in a row!`}</h1>
        <p>{reason === 'gave-up' ? 'You stopped' : 'Time ran out'}{view.letter && ` on the letter ${view.letter}`}{!alone && reason !== 'gave-up' && ` with ${loser === you ? 'you' : view.players[loser].name} up next`}.</p>
        <p className="hint">{label}{!alone && ` · ${listNames(view.players.map((p) => p.name))}`}</p>
        {session.run && <Versus run={session.run} score={n} />}
        {record
          ? <p className="wants">{alone ? 'Your' : 'A'} new record in {label.toLowerCase()}!</p>
          : best.n > 0 && <p className="hint">{alone ? 'Your record' : `The record for ${['', '', 'two', 'three', 'four'][view.players.length]}`} is {best.n}.</p>}
        <NewTrophies game={view.id} />
        <Missed missed={view.missed} name={alone || loser === you ? 'You' : view.players[loser].name} />
        <Highlights view={view} />
        {rematch && rematch.names.length > 0 && <p className="wants" role="status">{listNames(rematch.names)} {rematch.names.length > 1 ? 'want' : 'wants'} another go!</p>}
        <div className="row center">
          {onAgain && <button type="button" className="button primary big" disabled={busy} onClick={() => void again()}>{alone ? 'Try again' : 'Play again'}</button>}
          {rematch?.ask && <button type="button" className="button primary big" disabled={rematch.asked} onClick={() => void rematch.ask!()}>{rematch.asked ? 'Asked for another go' : 'Ask for another go'}</button>}
          {session.run && <ChallengeButton run={session.run} view={view} />}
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
