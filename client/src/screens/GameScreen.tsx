import { Fragment, useEffect, useRef, useState } from 'react'
import { CATEGORY_INFO } from '../../../shared/categories.ts'
import { WATCHING, type Action, type ChainEntry, type GameView, type Seat } from '../../../shared/engine.ts'
import { CHAOS, CHAOS_INFO, ruleText } from '../../../shared/settings.ts'
import type { Session } from '../lib/session.ts'
import { sound } from '../lib/sound.ts'
import { Art } from '../ui/Art.tsx'
import { Avatar } from '../ui/Avatars.tsx'
import { detail, Linked, listNames } from '../ui/bits.tsx'
import { Confirm } from '../ui/Dialog.tsx'
import { CATEGORY_ICONS, CHAOS_ICONS, Check, Dice, Flag, Heart, Skip, Sparkle, Wheel } from '../ui/Icons.tsx'
import { NeonRing } from '../ui/NeonRing.tsx'
import { ChoosePopup, ProvePopup, ReviewPopup } from './Popups.tsx'
import { SpinPopup } from './Spin.tsx'

function PlayerCard({ view, seat, you, away }: { view: GameView; seat: Seat; you: Session['you']; away: boolean }) {
  const p = view.players[seat]
  const active = view.turn === seat
  const reviewing = view.proposal && view.proposal.by !== seat && !view.proposal.voted.includes(seat)
  const status = p.out ? 'Out' : away ? 'Reconnecting…' : reviewing ? 'Deciding' : active ? (view.phase === 'prove' ? 'Proving it' : 'Playing') : 'Waiting'
  const { lives, helps, prove } = view.settings
  const tokens = [
    { show: helps > 0 || p.skips > 0, left: p.skips, name: 'Skip turn', Icon: Skip },
    { show: helps > 0 || p.letters > 0, left: p.letters, name: 'Random letter', Icon: Dice },
    { show: prove, left: p.correctionUsed ? 0 : 1, name: 'Spelling correction', Icon: Check },
  ].filter((t) => t.show)
  return (
    <section className={`player player-${seat} ${active ? 'active' : ''} ${p.out ? 'out' : ''}`} aria-label={`${p.name}: ${status}`}>
      <span className="face">
        <Avatar seat={seat} />
        {lives > 1 && !p.out && <b className="hearts" title={`${p.lives} ${p.lives === 1 ? 'life' : 'lives'} left`}><Heart size={13} fill="currentColor" /><span aria-hidden="true">{p.lives}</span><span className="sr">{p.lives} {p.lives === 1 ? 'life' : 'lives'} left</span></b>}
      </span>
      <div>
        <h2>{p.name}{you === seat && <small> (you)</small>}</h2>
        <p className="status">{status}</p>
        <ul className="lives">
          {tokens.map(({ left, name, Icon }) => (
            <li key={name} className={left ? '' : 'used'} title={`${name}: ${left} left`}>
              <Icon size={15} />{left > 1 && <b aria-hidden="true">{left}</b>}<span className="sr">{name}: {left} left</span>
            </li>
          ))}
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
      <Art category={e.category ?? view.category} id={e.id} name={e.text} country={e.country} size="thumb" />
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

const FOG_MS = 4_000

/** In "Lights out", the answer and its letter are only visible for a moment. */
function useFog(on: boolean, what: string): boolean {
  const [hidden, setHidden] = useState<string | null>(null)
  useEffect(() => {
    if (!on) return
    const timer = setTimeout(() => setHidden(what), FOG_MS)
    return () => clearTimeout(timer)
  }, [on, what])
  return on && hidden === what
}

/** The special rule in force, and when the wheel turns next. */
function RuleBanner({ view }: { view: GameView }) {
  const { rule, untilSpin } = view
  const ticking = rule?.id === 'bomb' && (view.phase === 'play' || view.phase === 'choose')
  useEffect(() => {
    if (!ticking) return
    const timer = setInterval(() => sound('fuse'), 750)
    return () => clearInterval(timer)
  }, [ticking])
  if (!view.settings.chaos) return null
  const Icon = rule ? CHAOS_ICONS[rule.id] : Wheel
  return (
    <section className={`rule rule-${rule ? CHAOS.indexOf(rule.id) % 4 : 'none'} ${ticking ? 'ticking' : ''}`} aria-label="Special rule">
      <Icon size={30} />
      <p><strong>{rule ? CHAOS_INFO[rule.id].name : 'Normal rules'}</strong><span>{rule ? ruleText(rule) : 'Until the wheel spins again.'}</span></p>
      {untilSpin !== null && <small>{untilSpin === 1 ? 'Last turn before the wheel' : `Wheel in ${untilSpin} turns`}</small>}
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
  const { one, label } = CATEGORY_INFO[view.current]
  const Icon = CATEGORY_ICONS[view.current]
  const canType = mine && (view.phase === 'play' || view.phase === 'prove') && !lost
  const dark = useFog(view.rule?.id === 'fog' && !!view.letter, `${view.chain.length}-${view.letter}`)
  const wanted = dark ? '?' : view.letter
  const where = view.rule?.id === 'rewind' ? 'ends' : 'starts'
  // With lives to spare, giving up only ends the turn, so it has to be yours.
  const spare = you === null || you === WATCHING ? player.lives : view.players[you].lives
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
    if (spare > 1) setQuitting(false)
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

  const heading = you === null ? `${player.name}’s turn` : mine ? 'Your turn' : `${player.name} is ${view.phase === 'prove' ? 'writing a proof' : 'thinking'}`
  const openProof = async () => {
    setProving(true)
    await act({ type: 'prove', open: true })
  }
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

      <RuleBanner view={view} />

      <section className={`panel board ${mine ? '' : 'waiting'} ${view.timer ? 'timed' : ''}`}>
        {view.timer && <NeonRing left={view.timer.left} total={view.timer.total} paused={view.timer.paused} at={at} audible />}
        <div className="stage">
          {dark
            ? <div className="art art-stage art-dark"><strong aria-hidden="true">?</strong></div>
            : latest
            ? <Art key={latest.n} category={latest.category ?? view.category} id={latest.id} name={latest.text} country={latest.country} size="stage" />
            : <div className="art art-stage art-empty"><div className="art-card art-hue-1"><Icon size={72} /><strong>{label}</strong><Sparkle className="s1" /><Sparkle className="s2" /></div></div>}
        </div>
        <div className="turn">
          <p className="whose">{heading}</p>
          <div className="need">
            {wanted
              ? <p className="letter" key={`${wanted}-${played}`} aria-label={dark ? 'Hidden letter' : `The answer ${where} with ${wanted}`}>{wanted}</p>
              : <p className="letter any" aria-label="Any letter">Any</p>}
            <div className="previous">
              {dark
                ? <><small>Lights out</small><strong>What was it again?</strong></>
                : latest
                ? <><small>Previous answer</small><strong><Linked text={latest.text} at={latest.at} /></strong>{detail(latest) && <small>{detail(latest)}</small>}</>
                : <><small>First move</small><strong>Name {one}</strong><small>{view.rule && view.rule.id !== 'fog' ? 'Any letter goes.' : 'Any letter goes. The last letter is up next.'}</small></>}
            </div>
          </div>
          <form className="answer-row" onSubmit={(e) => { e.preventDefault(); void submit() }}>
            <input
              ref={input} className="input" value={text} disabled={!canType} maxLength={100} enterKeyHint="go"
              autoComplete="off" autoCorrect="off" autoCapitalize="words" spellCheck={false}
              aria-label={wanted ? `Name ${one} that ${where} with ${dark ? 'the hidden letter' : wanted}` : `Name ${one}`}
              placeholder={mine ? (wanted ? `${where === 'ends' ? 'Ends' : 'Starts'} with ${wanted}…` : 'Type an answer…') : `Waiting for ${player.name}`}
              onChange={(e) => { setText(e.target.value); setProblem(null) }}
            />
            <button type="submit" className="button primary" disabled={!canType}>Play</button>
          </form>
          <div className={`feedback ${problem ? 'bad' : (notice?.tone ?? '')}`} role="status">
            <span key={problem ?? notice?.n}>{problem ?? notice?.text ?? 'Capitals, accents and punctuation don’t matter.'}</span>
            {canType && view.attempt && view.settings.prove && <button type="button" className="button small purple" onClick={() => void openProof()}>{view.attempt.artist ? 'Confirm listeners' : 'Prove it'}</button>}
          </div>
          {!out && you !== WATCHING && <div className="actions">
            {(view.settings.helps > 0 || player.skips > 0) && <button type="button" className={`button quiet ${player.skips ? '' : 'spent'}`} disabled={!canType || !player.skips || !view.letter} onClick={() => void run({ type: 'skip' })}><Skip size={18} /> Skip turn</button>}
            {(view.settings.helps > 0 || player.letters > 0) && <button type="button" className={`button quiet ${player.letters ? '' : 'spent'}`} disabled={!canType || !player.letters || !view.letter} onClick={() => void run({ type: 'random' })}><Dice size={18} /> Random letter</button>}
            <button type="button" className="button quiet give-up" disabled={lost || view.phase === 'over' || (spare > 1 && !mine)} onClick={() => setQuitting(true)}><Flag size={18} /> Give up</button>
          </div>}
        </div>
      </section>

      {view.rule?.id === 'fog' && played > 0
        ? <p className="empty">The name chain is hidden while the lights are out.</p>
        : <Chain view={view} />}

      {view.phase === 'spin' && view.spin && !lost && <SpinPopup session={session} />}
      {view.phase === 'choose' && mine && <ChoosePopup session={session} />}
      {proving && (view.phase === 'play' || view.phase === 'prove') && mine && view.attempt && <ProvePopup session={session} onSent={() => setProving(false)} onClose={() => { setProving(false); void act({ type: 'prove', open: false }) }} />}
      {view.phase === 'review' && <ReviewPopup session={session} />}
      {quitting && view.phase !== 'review' && view.phase !== 'spin' && (
        <Confirm title="Give up?" yes="Give up" no="Keep playing" onNo={() => setQuitting(false)} onYes={() => { setQuitting(false); void run({ type: 'give-up' }) }}>
          {spare > 1 ? `${you === null ? `${player.name} loses` : 'You lose'} a life, and the next player gets the same letter.` : standing.length > 2 ? `${you === null ? `${player.name} is` : 'You’re'} out, and the others keep playing.` : `${you === null ? player.name : 'You'} will lose this game.`}
        </Confirm>
      )}
    </main>
  )
}
