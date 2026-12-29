import { useEffect, useRef, useState } from 'react'
import { lettersOf } from '../../../shared/answers.ts'
import { CATEGORY_INFO } from '../../../shared/categories.ts'
import { LETTER_COST_MS, WATCHING, type Action, type GameView, type Seat } from '../../../shared/engine.ts'
import { isLatin } from '../../../shared/normalize.ts'
import { isMedley, ruleText, ruleTitle } from '../../../shared/settings.ts'
import type { Session } from '../lib/session.ts'
import { sound } from '../lib/sound.ts'
import { count, listNames, Reactions } from '../ui/bits.tsx'
import { Drain, useClock } from '../ui/Clock.tsx'
import { Confirm } from '../ui/Dialog.tsx'
import { Fit } from '../ui/Fit.tsx'
import { CATEGORY_ICONS, CHAOS_ICONS, Wheel } from '../ui/Icons.tsx'
import { LiveWord } from '../ui/LiveWord.tsx'
import { Wall } from '../ui/Wall.tsx'
import { ChoosePopup, ProvePopup, ReviewPopup } from './Popups.tsx'
import { SpinPopup } from './Spin.tsx'
import { GoalBar } from './Together.tsx'

/** Everyone in the game, each in their own colour. Whoever's turn it is takes up the most room. */
export function Players({ session: { view, you, typing, reactions }, away }: { session: Session; away: Seat[] }) {
  if (view.players.length === 1) return null
  return (
    <ul className="players" aria-label="Players">
      {view.players.map((p, i) => {
        const seat = i as Seat
        const active = view.turn === seat && view.phase !== 'over'
        const deciding = view.proposal && view.proposal.by !== seat && !view.proposal.voted.includes(seat)
        const busy = view.phase === 'prove' ? 'proving it' : typing ? 'typing…' : view.backup ? 'backing it up' : p.bot ? 'thinking' : ''
        const status = p.out ? 'out' : away.includes(seat) ? 'reconnecting…' : deciding ? 'deciding' : view.backup?.seat === seat ? 'at risk' : active ? busy : ''
        const reaction = reactions?.list.findLast((r) => r.seat === seat)
        return (
          <li key={seat} className={`player c${seat} ${active ? 'active' : ''} ${p.out ? 'out' : ''}`}>
            <span className="player-name">{p.name}{you === seat && <small> you</small>}</span>
            {view.settings.lives > 1 && !p.out && <span className="player-lives" title={`${count(p.lives, 'life', 'lives')} left`}><span aria-hidden="true">{'♥'.repeat(p.lives)}</span><span className="sr">{count(p.lives, 'life', 'lives')} left</span></span>}
            {status && <small className="player-status">{status}</small>}
            {active && <span className="sr">, playing now</span>}
            {reaction && <b key={reaction.id} className="bubble">{reaction.emoji}</b>}
          </li>
        )
      })}
    </ul>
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
function RuleStrip({ view }: { view: GameView }) {
  const { rule, untilSpin } = view
  const ticking = rule?.id === 'bomb' && (view.phase === 'play' || view.phase === 'choose')
  useEffect(() => {
    if (!ticking) return
    const timer = setInterval(() => sound('fuse'), 750)
    return () => clearInterval(timer)
  }, [ticking])
  if (!view.settings.chaos || view.phase === 'spin') return null
  const medley = isMedley(view.settings)
  const Icon = medley ? CATEGORY_ICONS[view.current] : rule ? CHAOS_ICONS[rule.id] : Wheel
  const soon = untilSpin === null ? '' : untilSpin === 1 ? (medley ? 'Last turn in this category' : 'Last turn before the wheel') : medley ? `New category in ${untilSpin} turns` : `Wheel in ${untilSpin} turns`
  return (
    <section className={`rule ${ticking ? 'ticking' : ''}`} aria-label={medley ? 'Category' : 'Special rule'} key={rule?.id ?? view.current}>
      <Icon size={26} />
      <p><strong>{medley ? CATEGORY_INFO[view.current].label : rule ? ruleTitle(rule) : 'Normal rules'}</strong> {!medley && rule && <span>{ruleText(rule)}</span>}</p>
      {soon && <small>{soon}</small>}
    </section>
  )
}

/** Everything the next answer has to be, in one sentence. */
function Task({ view, dark, typed }: { view: GameView; dark: boolean; typed: string }) {
  const { rule, letter, current } = view
  const last = view.chain.at(-1)
  const switched = !!last && (last.category ?? view.category) !== current
  const typing = typed.trim() && isLatin(typed) ? lettersOf(typed).length : 0
  const { one } = CATEGORY_INFO[current]
  return (
    <>
      <b key={current} className={switched ? 'switched' : ''}>{one.replace(/^a/, 'A')}</b>
      {view.phase !== 'spin' && (letter ? <> {rule?.id === 'rewind' ? 'ending' : 'starting'} with{'\u00a0'}{dark ? 'the hidden letter' : letter}</> : ', any letter')}
      {rule?.id === 'long' && `, with at least ${rule.length} letters`}
      {rule?.id === 'short' && `, with at most ${rule.length} letters`}
      {rule?.id === 'ban' && <>, without the letter{'\u00a0'}{rule.letter}</>}
      {'. '}
      {rule?.length && typing > 0 && <span className={(rule.id === 'long' ? typing >= rule.length : typing <= rule.length) ? 'enough' : 'not-yet'}>That’s {typing}.</span>}
    </>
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
  const canType = mine && (view.phase === 'play' || view.phase === 'prove') && !lost
  const dark = useFog(view.rule?.id === 'fog' && !!view.letter, `${view.chain.length}-${view.letter}`)
  const rewind = view.rule?.id === 'rewind'
  // With lives to spare, giving up only ends the turn, so it has to be yours.
  const spare = you === null || you === WATCHING ? player.lives : view.players[you].lives
  const played = view.chain.length
  const standing = view.players.filter((p) => !p.out)
  const out = typeof you === 'number' && !!view.players[you].out
  const { together } = view.settings
  const alone = view.players.length === 1
  const gone = away.filter((seat) => !view.players[seat].out).map((seat) => view.players[seat].name)
  // The screen is the colour of whoever's turn it is. Alone, it changes with every answer.
  const tone = alone ? played % 4 : view.turn
  const before = useRef(tone)
  const [flood, setFlood] = useState<{ from: number; n: number } | null>(null)
  useEffect(() => {
    if (before.current === tone) return
    setFlood({ from: before.current, n: performance.now() })
    before.current = tone
  }, [tone])

  // A new turn starts with an empty, focused field. Touch keyboards stay
  // closed until the player taps, except when they were already typing.
  useEffect(() => {
    setText('')
    setProblem(null)
    setProving(false)
    if (spare > 1) setQuitting(false)
    if (canType && matchMedia('(pointer: fine)').matches) input.current?.focus()
  }, [played, view.turn, canType])

  // With a keyboard, typing always lands on the wall, wherever the focus was.
  useEffect(() => {
    if (!canType) return
    const typed = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || !/^\p{L}$/u.test(e.key)) return
      if ((e.target as Element).closest?.('input, dialog, textarea')) return
      input.current?.focus()
    }
    addEventListener('keydown', typed)
    return () => removeEventListener('keydown', typed)
  }, [canType])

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
  const doing = view.phase === 'prove' ? 'is writing a proof' : typing ? 'is typing' : backup ? 'has to back it up' : 'is thinking'
  const turn = view.rule?.id === 'double' && !backup ? `, ${view.given + 1} of 2` : ''
  const heading = alone ? (played ? 'Keep it going' : 'Go') : !mine ? `${player.name} ${doing}` : backup ? (you === null ? `${player.name}, back it up` : 'Back it up') : you === null ? `${player.name}’s turn${turn}` : `Your turn${turn}`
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
  const said = problem ?? (idling ? 'Still there? Your turn ends when the clock runs out.' : notice?.text)
  const stakes = !backup ? null : mine ? 'Answer it and you win. If you can’t either, nobody goes out and a new letter comes up.' : you === backup.seat ? `You’re out if ${player.name} has an answer. If not, you play on.` : `${player.name} wins with an answer. Without one, nobody goes out.`
  const swappable = canType && !!view.letter && !backup

  return (
    <main className="game">
      <h1 className="sr">{label}</h1>
      {lost && <p className="strip" role="status">Connection lost. Reconnecting…</p>}
      {!lost && gone.length > 0 && <p className="strip" role="status">{listNames(gone)} lost connection. Their seat is kept for a minute.</p>}
      {(out || you === WATCHING) && <p className="strip" role="status">{out ? 'You’re out. Stay and watch who wins.' : 'You joined mid-game, so you’re watching this one. You’ll play in the next.'}</p>}
      {together && <GoalBar session={session} />}
      {view.rule?.id === 'fog' && played > 0
        ? <p className="strip lights-out">The chain is hidden while the lights are out.</p>
        : <Wall view={view} />}
      <RuleStrip view={view} />

      <section className={`live c${tone} ${mine ? 'mine' : 'theirs'}`}>
        {flood && <i key={flood.n} className={`flood c${flood.from}`} aria-hidden="true" />}
        <p className="ask"><strong>{heading}.</strong> <Task view={view} dark={dark} typed={text} /></p>
        <div className={`zone ${clock ? 'timed' : ''}`} onClick={() => { if (canType) input.current?.focus() }}>
          {mine
            ? (
              <form className="answer" onSubmit={(e) => { e.preventDefault(); void submit() }}>
                <LiveWord
                  input={input} value={text} disabled={!canType} letter={dark || view.phase === 'spin' ? null : view.letter} atEnd={rewind} ghost={dark || view.phase === 'spin' ? '?' : 'Any letter'}
                  label={view.letter ? `Name ${one} that ${rewind ? 'ends' : 'starts'} with ${dark ? 'the hidden letter' : view.letter}` : `Name ${one}`}
                  onChange={(value) => { setText(value); setProblem(null); session.draft(value) }}
                />
              </form>
            )
            : <p className="theirs-word"><Fit text={dark || view.phase === 'spin' ? '?' : view.letter ?? 'Any letter'} fill={0.9} />{typing && <span className="dots" aria-hidden="true"><i /><i /><i /></span>}</p>}
          {clock && <Drain clock={clock} at={at} />}
          {latest?.gain && <b key={latest.n} className="gain" aria-hidden="true"><i className="plus" />{latest.gain}</b>}
        </div>
        <div className={`feedback ${problem ? 'bad' : idling ? 'warn' : (notice?.tone ?? '')}`} role="status">
          {said && <span key={problem ?? (idling ? 'idle' : notice?.n)}>{said}{/[.!?…]$/.test(said) ? '' : '.'}</span>}
          {canType && view.attempt && view.settings.prove && <button type="button" className="block" onClick={() => void openProof()}>{view.mode === 'solo' ? 'Count it anyway' : view.attempt.artist ? 'Confirm listeners' : 'Prove it'}</button>}
          {stakes && !(problem || (notice && notice.tone !== 'good')) && <span className="stakes">{stakes}</span>}
        </div>
        <div className="acts">
          {!out && you !== WATCHING && <>
            {mine && player.skips > 0 && <button type="button" className="act" disabled={!swappable} onClick={() => void run({ type: 'skip' })}>Skip{player.skips > 1 && <small> ({player.skips})</small>}</button>}
            {mine && player.letters > 0 && <button type="button" className="act" disabled={!swappable} onClick={() => void run({ type: 'random' })}>New letter{player.letters > 1 && <small> ({player.letters})</small>}</button>}
            {mine && together && <button type="button" className="act" disabled={!canType} onClick={() => void run({ type: 'random' })}>New letter <small>for {LETTER_COST_MS / 1000} s</small></button>}
            {(!together || alone) && <button type="button" className="act" disabled={lost || view.phase === 'over' || ((spare > 1 || !!backup) && !mine)} onClick={() => setQuitting(true)}>{alone ? 'Stop here' : backup && mine ? 'I can’t either' : 'Give up'}</button>}
          </>}
          {mine && <button type="button" className="block play" disabled={!canType} onClick={() => void submit()}>Play it</button>}
        </div>
        <Reactions session={session} />
      </section>
      {/* On a big screen, the players are next to the game instead of up in the header. */}
      <Players session={session} away={away} />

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
