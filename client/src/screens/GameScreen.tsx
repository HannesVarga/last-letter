import { Fragment, useEffect, useRef, useState } from 'react'
import { CATEGORY_INFO } from '../../../shared/categories.ts'
import { LETTER_COST_MS, WATCHING, type Action, type GameView, type Seat } from '../../../shared/engine.ts'
import { CHAOS, isMedley, ruleText, ruleTitle } from '../../../shared/settings.ts'
import { isLatin } from '../../../shared/normalize.ts'
import { lettersOf } from '../../../shared/answers.ts'
import type { Session } from '../lib/session.ts'
import { sound } from '../lib/sound.ts'
import { Art } from '../ui/Art.tsx'
import { Avatar } from '../ui/Avatars.tsx'
import { detail, faceOf, Linked, listNames, Reactions, useClock } from '../ui/bits.tsx'
import { Confirm } from '../ui/Dialog.tsx'
import { CATEGORY_ICONS, CHAOS_ICONS, Dice, Flag, Heart, Skip, Sparkle, Wheel } from '../ui/Icons.tsx'
import { NeonRing } from '../ui/NeonRing.tsx'
import { ChoosePopup, ProvePopup, ReviewPopup } from './Popups.tsx'
import { Chain } from './Recap.tsx'
import { SpinPopup } from './Spin.tsx'
import { GoalBar } from './Together.tsx'

function PlayerCard({ session: { view, you, typing, reactions }, seat, away }: { session: Session; seat: Seat; away: boolean }) {
  const p = view.players[seat]
  const active = view.turn === seat
  const reviewing = view.proposal && view.proposal.by !== seat && !view.proposal.voted.includes(seat)
  const busy = view.phase === 'prove' ? 'Proving it' : typing ? 'Typing…' : view.backup ? 'Backing it up' : p.bot ? 'Thinking' : 'Playing'
  const status = p.out ? 'Out' : away ? 'Reconnecting…' : reviewing ? 'Deciding' : active ? busy : view.backup?.seat === seat ? 'At risk' : 'Waiting'
  const { lives, helps } = view.settings
  const reaction = reactions?.list.findLast((r) => r.seat === seat)
  const tokens = [
    { show: helps > 0 || p.skips > 0, left: p.skips, name: 'Skip turn', Icon: Skip },
    { show: helps > 0 || p.letters > 0, left: p.letters, name: 'Random letter', Icon: Dice },
  ].filter((t) => t.show)
  return (
    <section className={`player player-${seat} ${p.bot ? 'player-bot' : ''} ${active ? 'active' : ''} ${p.out ? 'out' : ''} ${view.backup?.seat === seat ? 'at-risk' : ''}`} aria-label={`${p.name}: ${status}`}>
      <span className="face">
        <Avatar seat={faceOf(view, seat)} />
        {reaction && <b key={reaction.id} className="bubble">{reaction.emoji}</b>}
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
  if (isMedley(view.settings)) {
    const Icon = CATEGORY_ICONS[view.current]
    return (
      <section className="rule rule-1" aria-label="Category">
        <Icon size={30} />
        <p><strong>{CATEGORY_INFO[view.current].label}</strong><span>Every round is another category.</span></p>
        {untilSpin !== null && <small>{untilSpin === 1 ? 'Last turn in this category' : `${untilSpin} turns to go`}</small>}
      </section>
    )
  }
  const Icon = rule ? CHAOS_ICONS[rule.id] : Wheel
  return (
    <section className={`rule rule-${rule ? CHAOS.indexOf(rule.id) % 4 : 'none'} ${ticking ? 'ticking' : ''}`} aria-label="Special rule">
      <Icon size={30} />
      <p><strong>{rule ? ruleTitle(rule) : view.phase === 'spin' ? 'Chaos wheel' : 'Normal rules'}</strong><span>{rule ? ruleText(rule) : view.phase === 'spin' ? 'The next rule is on its way.' : 'Until the wheel spins again.'}</span></p>
      {untilSpin !== null && view.phase !== 'spin' && <small>{untilSpin === 1 ? 'Last turn before the wheel' : `Wheel in ${untilSpin} turns`}</small>}
    </section>
  )
}

/** Everything the next answer has to be, in one sentence. */
function Task({ view, who, dark, typed }: { view: GameView; who: string | null; dark: boolean; typed: string }) {
  const { rule, letter, current } = view
  const Icon = CATEGORY_ICONS[current]
  const last = view.chain.at(-1)
  const switched = !!last && (last.category ?? view.category) !== current
  const typing = typed.trim() && isLatin(typed) ? lettersOf(typed).length : 0
  return (
    <p className="task">
      <Icon size={20} />
      <span>
        {who ? `${who} needs ` : 'Name '}<b key={current} className={switched ? 'switched' : ''}>{CATEGORY_INFO[current].one}</b>
        {view.phase !== 'spin' && (letter ? <> {rule?.id === 'rewind' ? 'ending' : 'starting'} with{'\u00a0'}{dark ? 'the hidden letter' : <b>{letter}</b>}</> : ', any letter')}
        {rule?.id === 'long' && <>, with at least <b>{rule.length} letters</b></>}
        {rule?.id === 'short' && <>, with at most <b>{rule.length} letters</b></>}
        {rule?.id === 'ban' && <>, without the letter{'\u00a0'}<b>{rule.letter}</b></>}
      </span>
      {rule?.length && typing > 0 && <small className={(rule.id === 'long' ? typing >= rule.length : typing <= rule.length) ? 'enough' : ''}>{typing} {typing === 1 ? 'letter' : 'letters'}</small>}
    </p>
  )
}

export function GameScreen({ session, lost = false, away = [] }: { session: Session; lost?: boolean; away?: Seat[] }) {
  const { view, you, act, at, typing } = session
  const clock = useClock(session)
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
  const { together } = view.settings
  const alone = view.players.length === 1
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

  const { backup } = view
  const doing = view.phase === 'prove' ? 'is writing a proof' : typing ? 'is typing…' : backup ? 'has to back it up' : 'is thinking'
  const turn = view.rule?.id === 'double' && !backup ? ` (${view.given + 1} of 2)` : ''
  const heading = alone ? (played ? 'Keep it going' : 'Go!') : !mine ? `${player.name} ${doing}` : backup ? (you === null ? `${player.name}, back it up` : 'Back it up') : you === null ? `${player.name}’s turn${turn}` : `Your turn${turn}`
  // The clock against stalling shows up without warning, so say what it is.
  const idling = !!clock?.quiet && mine
  const me = you === null ? `${player.name}` : 'You'
  const giveUp = alone
    ? `${session.daily ? 'Your result for today' : 'Your chain'} will be ${played === 1 ? '1 answer' : `${played} answers`}.`
    : backup
    ? 'Then nobody goes out, and the game continues with a new letter.'
    : spare > 1
      ? `${me} ${you === null ? 'loses' : 'lose'} a life, and the next player gets the same letter.`
      : standing.length > 2
        ? `${you === null ? `${player.name} is` : 'You’re'} out, and the others keep playing.`
        : mine && view.letter
          ? `${me} ${you === null ? 'loses' : 'lose'} if ${standing.find((p) => p !== player)?.name} has an answer for ${dark ? 'this letter' : view.letter}.`
          : `${me} will lose this game.`
  const openProof = async () => {
    // Nobody is there to read a proof, so it counts on your word.
    if (view.mode === 'solo') return void run({ type: 'propose', proof: '' })
    setProving(true)
    await act({ type: 'prove', open: true })
  }
  return (
    <main className="game">
      <h1 className="sr">{label}</h1>
      {lost && <p className="banner warn" role="status">Connection lost. Reconnecting…</p>}
      {!lost && gone.length > 0 && <p className="banner warn" role="status">{listNames(gone)} lost connection. Their seat is kept for a minute.</p>}
      {(out || you === WATCHING) && <p className="banner calm" role="status">{out ? 'You’re out. Stay and watch who wins.' : 'You joined mid-game, so you’re watching this one. You’ll play in the next.'}</p>}
      {!alone && <div className={`players players-${view.players.length}`}>
        {view.players.map((_, i) => (
          <Fragment key={i}>
            {i === 1 && view.players.length === 2 && <span className="vs" aria-hidden="true">VS</span>}
            <PlayerCard session={session} seat={i as Seat} away={away.includes(i as Seat)} />
          </Fragment>
        ))}
      </div>}

      {together && <GoalBar session={session} />}

      <RuleBanner view={view} />

      <section className={`panel board ${mine ? '' : 'waiting'} ${clock ? 'timed' : ''} ${backup ? 'backing' : ''}`}>
        {clock && <NeonRing left={clock.left} total={clock.total} paused={clock.paused} at={at} audible />}
        {latest?.gain && <b key={latest.n} className="gain" aria-hidden="true">+{latest.gain}</b>}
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
              : <p className="letter any" aria-label="Any letter">{view.phase === 'spin' ? '?' : 'Any'}</p>}
            <div className="previous">
              {dark
                ? <><small>Lights out</small><strong>What was it again?</strong></>
                : latest
                ? <><small>Previous answer</small><strong><Linked text={latest.text} at={latest.at} /></strong>{detail(latest) && <small>{detail(latest)}</small>}</>
                : <><small>First move</small><strong>{view.letter || view.phase === 'spin' ? 'The first letter is drawn' : 'Any letter goes'}</strong>{(!view.rule || view.rule.id === 'fog') && <small>The last letter of {mine && you !== null ? 'your' : 'the'} answer is up next.</small>}</>}
            </div>
          </div>
          <Task view={view} who={mine ? null : player.name} dark={dark} typed={text} />
          <form className="answer-row" onSubmit={(e) => { e.preventDefault(); void submit() }}>
            <input
              ref={input} className="input" value={text} disabled={!canType} maxLength={100} enterKeyHint="go"
              autoComplete="off" autoCorrect="off" autoCapitalize="words" spellCheck={false}
              aria-label={wanted ? `Name ${one} that ${where} with ${dark ? 'the hidden letter' : wanted}` : `Name ${one}`}
              placeholder={mine ? (dark ? 'From memory…' : wanted ? `${where === 'ends' ? 'Ends' : 'Starts'} with ${wanted}…` : 'Type an answer…') : `Waiting for ${player.name}`}
              onChange={(e) => { setText(e.target.value); setProblem(null); session.draft(e.target.value) }}
            />
            <button type="submit" className="button primary" disabled={!canType}>Play</button>
          </form>
          {backup && <p className="stakes">{mine ? 'Answer it and you win. If you can’t either, nobody goes out and a new letter comes up.' : you === backup.seat ? `You’re out if ${player.name} has an answer. If not, you play on.` : `${player.name} wins with an answer. Without one, nobody goes out.`}</p>}
          <div className={`feedback ${problem ? 'bad' : idling ? 'warn' : (notice?.tone ?? '')}`} role="status">
            <span key={problem ?? (idling ? 'idle' : notice?.n)}>{problem ?? (idling ? 'Still there? Your turn ends when the clock runs out.' : notice?.text ?? 'Capitals, accents and small typos don’t matter.')}</span>
            {canType && view.attempt && view.settings.prove && <button type="button" className="button small purple" onClick={() => void openProof()}>{view.mode === 'solo' ? 'Count it anyway' : view.attempt.artist ? 'Confirm listeners' : 'Prove it'}</button>}
          </div>
          {!out && you !== WATCHING && <div className="actions">
            {(view.settings.helps > 0 || player.skips > 0) && <button type="button" className={`button quiet ${player.skips ? '' : 'spent'}`} disabled={!canType || !player.skips || !view.letter || !!backup} onClick={() => void run({ type: 'skip' })}><Skip size={18} /> Skip turn</button>}
            {(view.settings.helps > 0 || player.letters > 0) && <button type="button" className={`button quiet ${player.letters ? '' : 'spent'}`} disabled={!canType || !player.letters || !view.letter || !!backup} onClick={() => void run({ type: 'random' })}><Dice size={18} /> Random letter</button>}
            {together && <button type="button" className="button quiet" disabled={!canType} onClick={() => void run({ type: 'random' })}><Dice size={18} /> New letter <small>−{LETTER_COST_MS / 1000} s</small></button>}
            {(!together || alone) && <button type="button" className="button quiet give-up" disabled={lost || view.phase === 'over' || ((spare > 1 || !!backup) && !mine)} onClick={() => setQuitting(true)}><Flag size={18} /> {alone ? 'Stop here' : backup && mine ? 'I can’t either' : 'Give up'}</button>}
          </div>}
        </div>
      </section>

      <Reactions session={session} />

      {view.rule?.id === 'fog' && played > 0
        ? <p className="empty">The name chain is hidden while the lights are out.</p>
        : <Chain view={view} />}

      {view.phase === 'spin' && view.spin && !lost && <SpinPopup session={session} />}
      {view.phase === 'choose' && mine && <ChoosePopup session={session} />}
      {proving && (view.phase === 'play' || view.phase === 'prove') && mine && view.attempt && <ProvePopup session={session} onSent={() => setProving(false)} onClose={() => { setProving(false); void act({ type: 'prove', open: false }) }} />}
      {view.phase === 'review' && <ReviewPopup session={session} />}
      {quitting && view.phase !== 'review' && view.phase !== 'spin' && (
        <Confirm title={alone ? 'Stop here?' : backup ? 'No answer?' : 'Give up?'} yes={alone ? 'Stop' : backup ? 'I can’t either' : 'Give up'} no="Keep playing" onNo={() => setQuitting(false)} onYes={() => { setQuitting(false); void run({ type: 'give-up' }) }}>
          {giveUp}
        </Confirm>
      )}
    </main>
  )
}
