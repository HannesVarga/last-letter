import { useState } from 'react'
import { BOTS, LEVELS } from '../../../shared/bot.ts'
import { CATEGORY_INFO } from '../../../shared/categories.ts'
import type { Level } from '../../../shared/engine.ts'
import { bestOf } from '../lib/scores.ts'
import type { Session } from '../lib/session.ts'
import { listNames, Reactions, say } from '../ui/bits.tsx'
import { Wall } from '../ui/Wall.tsx'
import { ChallengeButton, Versus } from './Challenge.tsx'
import { Headline, inARow, useNextSteps, type OverProps } from './GameOver.tsx'
import { Highlights, Missed, PosterButton } from './Recap.tsx'
import { NewTrophies } from './Trophies.tsx'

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

/** A strip that fills up as the goal gets closer. */
export function GoalBar({ session }: { session: Session }) {
  const { view } = session
  const [best] = useState(() => bestOf(view.category, view.players.length).n)
  const n = view.chain.length
  const { from, to, text } = goalOf(session, best)
  const part = Math.min(1, Math.max(0, n - from) / Math.max(1, to - from))
  return (
    <section className="goal" aria-label="Progress">
      <i style={{ transform: `scaleX(${part})` }} aria-hidden="true" />
      <p><b key={n}>{n}</b> in a row</p>
      <p>{text}</p>
    </section>
  )
}

/** The end of a game that nobody could lose. */
export function TogetherOver(props: OverProps) {
  const { session, rematch } = props
  const { view, you } = session
  const n = view.chain.length
  const { loser, reason } = view.result!
  const { label } = CATEGORY_INFO[view.category]
  const best = bestOf(view.category, view.players.length)
  const record = n > 0 && (best.id === view.id || n > best.n)
  const alone = view.players.length === 1
  const title = n === 0 ? 'No chain yet' : inARow(n).replace(/^./, (c) => c.toUpperCase())
  const steps = useNextSteps({ ...props, again: alone ? 'Try again' : 'Play again', ask: 'Ask for another go' })
  return (
    <main className="over">
      <Headline title={title} actions={<>{steps.first}{session.run && <ChallengeButton run={session.run} view={view} />}<PosterButton title={`${title} in ${label.toLowerCase()}`} view={view} />{steps.rest}</>}>
        <p>
          {label}{!alone && `, by ${listNames(view.players.map((p) => p.name))}`}. {reason === 'gave-up' ? 'You stopped' : 'Time ran out'}{view.letter && ` on the letter ${view.letter}`}{!alone && reason !== 'gave-up' && ` with ${loser === you ? 'you' : view.players[loser].name} up next`}.
          {!record && best.n > 0 && ` ${alone ? 'Your record' : `The record for ${say(view.players.length)}`} is ${best.n}.`}
        </p>
        {session.run && <Versus run={session.run} score={n} />}
        {record && <p className="news">{alone ? 'Your' : 'A'} new record in {label.toLowerCase()}!</p>}
        {rematch && rematch.names.length > 0 && <p className="news" role="status">{listNames(rematch.names)} {rematch.names.length > 1 ? 'want' : 'wants'} another go!</p>}
      </Headline>
      <Wall view={view} poster />
      <div className="after">
        <Reactions session={session} showAll />
        <NewTrophies game={view.id} />
        <Missed missed={view.missed} name={alone || loser === you ? 'You' : view.players[loser].name} />
        <Highlights view={view} />
      </div>
    </main>
  )
}
