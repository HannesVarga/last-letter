import { Fragment, useEffect, useRef, useState } from 'react'
import { CATEGORY_INFO } from '../../../shared/categories.ts'
import { WATCHING, type Action, type ChainEntry, type GameView, type Seat } from '../../../shared/engine.ts'
import type { Session } from '../lib/session.ts'
import { Art } from '../ui/Art.tsx'
import { Avatar } from '../ui/Avatars.tsx'
import { detail, Linked, listNames } from '../ui/bits.tsx'
import { Confirm } from '../ui/Dialog.tsx'
import { CATEGORY_ICONS, Check, Dice, Flag, Skip, Sparkle } from '../ui/Icons.tsx'
import { NeonRing } from '../ui/NeonRing.tsx'
import { ChoosePopup, ProvePopup, ReviewPopup } from './Popups.tsx'

function PlayerCard({ view, seat, you, away }: { view: GameView; seat: Seat; you: Session['you']; away: boolean }) {
  const p = view.players[seat]
  const active = view.turn === seat
  const reviewing = view.proposal && view.proposal.by !== seat && !view.proposal.voted.includes(seat)
  const status = p.out ? 'Out' : away ? 'Reconnecting…' : reviewing ? 'Deciding' : active ? 'Playing' : 'Waiting'
  const life = [
    { used: p.skipUsed, name: 'Skip turn', Icon: Skip },
    { used: p.randomUsed, name: 'Random letter', Icon: Dice },
    { used: p.correctionUsed, name: 'Spelling correction', Icon: Check },
  ]
  return (
    <section className={`player player-${seat} ${active ? 'active' : ''} ${p.out ? 'out' : ''}`} aria-label={`${p.name}: ${status}`}>
      <Avatar seat={seat} />
      <div>
        <h2>{p.name}{you === seat && <small> (you)</small>}</h2>
        <p className="status">{status}</p>
        <ul className="lives">
          {life.map(({ used, name, Icon }) => <li key={name} className={used ? 'used' : ''} title={`${name}: ${used ? 'used' : 'available'}`}><Icon size={15} /><span className="sr">{name}: {used ? 'used' : 'available'}</span></li>)}
        </ul>
      </div>
    </section>
  )
}

export function Chain({ view }: { view: GameView }) {
  if (!view.chain.length) return null
  const row = (e: ChainEntry) => (
    <li key={e.n} className="link-row">
      <span className="n">{e.n}</span>
      <Art category={view.category} id={e.id} name={e.text} country={e.country} size="thumb" />
      <div>
        <strong>{e.text}</strong>
        <small>{[detail(e), e.corrected ? `corrected from “${e.corrected}”` : e.approved ? `approved by ${view.players.length > 2 ? 'the others' : 'opponent'}` : ''].filter(Boolean).join(' · ')}</small>
      </div>
      <span className={`who who-${e.player}`}>{view.players[e.player].name}</span>
      <span className="last" title={e.rerolled ? `No answers left on ${e.last}` : `Next letter: ${e.last}`}>{e.rerolled ? <><s>{e.last}</s>{e.rerolled}</> : e.last}</span>
    </li>
  )
  return (
    <section className="chain">
      <h2>Name chain <b className="count">{view.chain.length}</b></h2>
      <ol reversed>{[...view.chain].reverse().map(row)}</ol>
    </section>
  )
}

export function GameScreen({ session, lost = false, away = [] }: { session: Session; lost?: boolean; away?: Seat[] }) {
  const { view, you, act, at } = session
  const input = useRef<HTMLInputElement>(null)
  const [text, setText] = useState('')
  const [problem, setProblem] = useState<string | null>(null)
  const [proving, setProving] = useState(false)
  const [quitting, setQuitting] = useState(false)
  const mine = you === null || view.turn === you
  const player = view.players[view.turn]
  const latest = view.chain.at(-1)
  const { one, label } = CATEGORY_INFO[view.category]
  const Icon = CATEGORY_ICONS[view.category]
  const canType = mine && view.phase === 'play' && !lost
  const played = view.chain.length
  const standing = view.players.filter((p) => !p.out)
  const out = typeof you === 'number' && !!view.players[you].out
  const gone = away.filter((seat) => !view.players[seat].out).map((seat) => view.players[seat].name)

  // A new turn starts with an empty, focused field. Touch keyboards stay
  // closed until the player taps, except when they were already typing.
  useEffect(() => {
    setText('')
    setProblem(null)
    setProving(false)
    if (canType && matchMedia('(pointer: fine)').matches) input.current?.focus()
  }, [played, view.turn, canType])

  // After a refused answer, select the text so it is quick to fix or replace.
  const notice = view.notice
  useEffect(() => {
    if (notice && notice.tone !== 'good' && document.activeElement === input.current) input.current?.select()
  }, [notice?.n])

  const run = async (action: Action) => {
    const reply = await act(action)
    setProblem(reply.ok ? null : reply.error)
    return reply.ok
  }
  const submit = async () => {
    if (!text.trim()) return input.current?.focus()
    await run({ type: 'submit', text })
    input.current?.focus()
    input.current?.select()
  }

  const heading = you === null ? `${player.name}’s turn` : mine ? 'Your turn' : `${player.name} is thinking`
  return (
    <main className="game">
      <h1 className="sr">{label}</h1>
      {lost && <p className="banner warn" role="status">Connection lost. Reconnecting…</p>}
      {!lost && gone.length > 0 && <p className="banner warn" role="status">{listNames(gone)} lost connection. Their seat is kept for a minute.</p>}
      {(out || you === WATCHING) && <p className="banner calm" role="status">{out ? 'You’re out. Stay and watch who wins.' : 'You joined mid-game, so you’re watching this one. You’ll play in the next.'}</p>}
      <div className={`players players-${view.players.length}`}>
        {view.players.map((_, i) => (
          <Fragment key={i}>
            {i === 1 && view.players.length === 2 && <span className="vs" aria-hidden="true">VS</span>}
            <PlayerCard view={view} seat={i as Seat} you={you} away={away.includes(i as Seat)} />
          </Fragment>
        ))}
      </div>

      <section className={`panel board ${mine ? '' : 'waiting'} ${view.timer ? 'timed' : ''}`}>
        {view.timer && <NeonRing left={view.timer.left} paused={view.timer.paused} at={at} audible />}
        <div className="stage">
          {latest
            ? <Art key={latest.n} category={view.category} id={latest.id} name={latest.text} country={latest.country} size="stage" />
            : <div className="art art-stage art-empty"><div className="art-card art-hue-1"><Icon size={72} /><strong>{label}</strong><Sparkle className="s1" /><Sparkle className="s2" /></div></div>}
        </div>
        <div className="turn">
          <p className="whose">{heading}</p>
          <div className="need">
            {view.letter
              ? <p className="letter" key={`${view.letter}-${played}`} aria-label={`Starting letter ${view.letter}`}>{view.letter}</p>
              : <p className="letter any" aria-label="Start with any letter">Any</p>}
            <div className="previous">
              {latest
                ? <><small>Previous answer</small><strong><Linked text={latest.text} /></strong>{detail(latest) && <small>{detail(latest)}</small>}</>
                : <><small>First move</small><strong>Name {one}</strong><small>Any letter goes. The last letter is up next.</small></>}
            </div>
          </div>
          <form className="answer-row" onSubmit={(e) => { e.preventDefault(); void submit() }}>
            <input
              ref={input} className="input" value={text} disabled={!canType} maxLength={100} enterKeyHint="go"
              autoComplete="off" autoCorrect="off" autoCapitalize="words" spellCheck={false}
              aria-label={view.letter ? `Name ${one} starting with ${view.letter}` : `Name ${one}`}
              placeholder={mine ? (view.letter ? `Starts with ${view.letter}…` : 'Type an answer…') : `Waiting for ${player.name}`}
              onChange={(e) => { setText(e.target.value); setProblem(null) }}
            />
            <button type="submit" className="button primary" disabled={!canType}>Play</button>
          </form>
          <div className={`feedback ${problem ? 'bad' : (notice?.tone ?? '')}`} role="status">
            <span key={problem ?? notice?.n}>{problem ?? notice?.text ?? 'Capitals, accents and punctuation don’t matter.'}</span>
            {canType && view.attempt && <button type="button" className="button small purple" onClick={() => setProving(true)}>{view.attempt.artist ? 'Confirm listeners' : 'Prove it'}</button>}
          </div>
          {!out && you !== WATCHING && <div className="actions">
            <button type="button" className={`button quiet ${player.skipUsed ? 'spent' : ''}`} disabled={!canType || player.skipUsed || !view.letter} onClick={() => void run({ type: 'skip' })}><Skip size={18} /> Skip turn</button>
            <button type="button" className={`button quiet ${player.randomUsed ? 'spent' : ''}`} disabled={!canType || player.randomUsed || !view.letter} onClick={() => void run({ type: 'random' })}><Dice size={18} /> Random letter</button>
            <button type="button" className="button quiet give-up" disabled={lost || view.phase === 'over'} onClick={() => setQuitting(true)}><Flag size={18} /> Give up</button>
          </div>}
        </div>
      </section>

      <Chain view={view} />

      {view.phase === 'choose' && mine && <ChoosePopup session={session} />}
      {proving && view.phase === 'play' && mine && view.attempt && <ProvePopup session={session} onClose={() => setProving(false)} />}
      {view.phase === 'review' && <ReviewPopup session={session} />}
      {quitting && view.phase !== 'review' && (
        <Confirm title="Give up?" yes="Give up" no="Keep playing" onNo={() => setQuitting(false)} onYes={() => { setQuitting(false); void run({ type: 'give-up' }) }}>
          {standing.length > 2 ? `${you === null ? `${player.name} is` : 'You’re'} out, and the others keep playing.` : `${you === null ? player.name : 'You'} will lose this game.`}
        </Confirm>
      )}
    </main>
  )
}
