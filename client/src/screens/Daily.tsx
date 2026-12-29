import { useEffect, useRef, useState } from 'react'
import { BOTS, LEVELS } from '../../../shared/bot.ts'
import { CATEGORY_INFO } from '../../../shared/categories.ts'
import { categoryOf, dayOf, numberOf, rivalScore, shareText, untilTomorrow } from '../../../shared/daily.ts'
import { LETTER_COST_MS, TOGETHER_MS, type Level, type PlayerState } from '../../../shared/engine.ts'
import { TOGETHER } from '../../../shared/settings.ts'
import { getBook } from '../lib/packs.ts'
import { dailyResult, dailyStats, type DailyResult } from '../lib/scores.ts'
import type { LocalSetupChoice } from '../lib/useLocalGame.ts'
import { Avatar } from '../ui/Avatars.tsx'
import { Confetti } from '../ui/Confetti.tsx'
import { Back, CATEGORY_ICONS, Check, Flame, Share, Sparkle } from '../ui/Icons.tsx'
import { Chain, Highlights, Missed } from './Recap.tsx'
import { NewTrophies } from './Trophies.tsx'
import { gameKey } from '../lib/trophies.ts'

/** "5 h 12 min", kept up to date. */
export function useCountdown(): string {
  const [left, setLeft] = useState(untilTomorrow)
  useEffect(() => {
    const timer = setInterval(() => setLeft(untilTomorrow()), 20_000)
    return () => clearInterval(timer)
  }, [])
  const minutes = Math.ceil(left / 60_000)
  return minutes >= 60 ? `${Math.floor(minutes / 60)} h ${minutes % 60} min` : `${minutes} min`
}

/** You among the computers, best first. Without a score of your own, only theirs. */
function Ladder({ rivals, score }: { rivals: Record<Level, number> | null; score?: number }) {
  const rows = [
    ...LEVELS.map((l) => ({ id: l as string, name: BOTS[l].name, n: rivals?.[l] })),
    ...(score === undefined ? [] : [{ id: 'you', name: 'You', n: score }]),
    // On a tie you come first: you got there with a keyboard.
  ].sort((a, b) => (b.n ?? 0) - (a.n ?? 0) || Number(b.id === 'you') - Number(a.id === 'you'))
  const top = Math.max(1, ...rows.map((r) => r.n ?? 0))
  return (
    <ol className="ladder">
      {(rivals ? rows : [...rows].reverse()).map((r) => (
        <li key={r.id} className={r.id === 'you' ? 'me' : ''}>
          <Avatar seat={r.id === 'you' ? 0 : 3} />
          <strong>{r.name}</strong>
          <span className="ladder-bar" aria-hidden="true"><i style={{ width: `${(100 * (r.n ?? 0)) / top}%` }} /></span>
          <b>{r.n ?? '…'}</b>
        </li>
      ))}
    </ol>
  )
}

function Stats({ day }: { day: number }) {
  const { played, streak, best, average } = dailyStats(day)
  if (!played) return null
  return (
    <dl className="highlights stats">
      <div><dt>Streak</dt><dd className="flame"><Flame size={20} /> {streak} {streak === 1 ? 'day' : 'days'}</dd></div>
      <div><dt>Best</dt><dd>{best}</dd></div>
      <div><dt>Average</dt><dd>{average.toFixed(played > 1 ? 1 : 0)}</dd></div>
      <div><dt>Played</dt><dd>{played}</dd></div>
    </dl>
  )
}

function ShareButton({ result }: { result: DailyResult }) {
  const [state, setState] = useState<'idle' | 'copied' | 'blocked'>('idle')
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  const share = async () => {
    const beaten = LEVELS.filter((l) => result.chain.length > result.rivals[l]).at(-1)
    const text = shareText({ day: result.day, category: CATEGORY_INFO[result.category].label, chain: result.chain, streak: dailyStats(result.day).streak, beaten: beaten ? BOTS[beaten].name : null, url: location.origin })
    // Phones have a good share sheet; on a computer, pasting is quicker.
    if (matchMedia('(pointer: coarse)').matches && 'share' in navigator) return void navigator.share({ text }).catch(() => {})
    const ok = await navigator.clipboard?.writeText(text).then(() => true, () => false)
    setState(ok ? 'copied' : 'blocked')
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setState('idle'), 2_500)
  }
  return <button type="button" className="button primary big" onClick={() => void share()}>{state === 'copied' ? <Check size={22} /> : <Share size={22} />} {state === 'copied' ? 'Copied, now paste it' : state === 'blocked' ? 'Copying is blocked here' : 'Share result'}</button>
}

/** You alone, as the recap of any other game would show it. */
const YOU: PlayerState[] = [{ name: 'You', lives: 0, skips: 0, letters: 0, out: null }]

function Result({ result, onHome, onPractice }: { result: DailyResult; onHome: () => void; onPractice: () => void }) {
  const next = useCountdown()
  const { chain, category, end, rivals, day } = result
  const n = chain.length
  const beaten = LEVELS.filter((l) => n > rivals[l])
  return (
    <main className="over">
      <section className="panel verdict team">
        {beaten.length > 0 && <Confetti />}
        <Sparkle className="h1" /><Sparkle className="h2" /><Sparkle className="h3" />
        <p className="daily-tag">Daily #{numberOf(day)} · {CATEGORY_INFO[category].label}</p>
        <h1>{n === 0 ? 'Better luck tomorrow' : `${n} in a row!`}</h1>
        <p>{!end ? 'You left halfway, and there’s one try a day.' : `${end.reason === 'gave-up' ? 'You stopped' : 'Time ran out'}${end.letter ? ` on the letter ${end.letter}` : ''}.`} {beaten.length === LEVELS.length ? 'You beat every computer!' : beaten.length ? `You beat ${BOTS[beaten.at(-1)!].name}.` : `${BOTS.easy.name} was too strong today.`}</p>
        <Ladder rivals={rivals} score={n} />
        <div className="row center"><ShareButton result={result} /></div>
        <p className="hint">The next challenge starts in {next}.</p>
        <Stats day={day} />
        <NewTrophies game={gameKey('', day)} />
        <Missed missed={end?.missed ?? null} name="You" />
        <Highlights view={{ chain, players: YOU }} />
        <div className="row center">
          <button type="button" className="button purple" onClick={onPractice}>Practise against the clock</button>
          <button type="button" className="button quiet" onClick={onHome}>Main menu</button>
        </div>
      </section>
      <Chain view={{ chain, category, players: YOU, mode: 'solo' }} />
    </main>
  )
}

/** Today's challenge: what it is before you play, and how it went after. */
export function Daily({ onStart, onPractice, onHome }: { onStart: (setup: LocalSetupChoice) => Promise<void>; onPractice: () => void; onHome: () => void }) {
  const [day] = useState(dayOf)
  const result = dailyResult(day)
  const category = categoryOf(day)
  const { label, many } = CATEGORY_INFO[category]
  const Icon = CATEGORY_ICONS[category]
  const [rivals, setRivals] = useState<Record<Level, number> | null>(null)
  const [error, setError] = useState<string | null>(null)
  const done = !!result

  // Loads the answers while the player reads, so the clock can start at once.
  useEffect(() => {
    if (done) return
    let gone = false
    void (async () => {
      try {
        const book = await getBook(category)
        const scores: Partial<Record<Level, number>> = {}
        for (const level of LEVELS) {
          // A slow phone needs a moment for each, so let the page breathe.
          await new Promise((r) => setTimeout(r, 20))
          if (gone) return
          scores[level] = rivalScore(book, day, level)
        }
        setRivals(scores as Record<Level, number>)
      } catch (e) {
        if (!gone) setError(e instanceof Error ? e.message : 'Could not load today’s challenge.')
      }
    })()
    return () => { gone = true }
  }, [day, category, done])

  if (result) return <Result result={result} onHome={onHome} onPractice={onPractice} />
  return (
    <main className="setup">
      <button type="button" className="link" onClick={onHome}><Back size={18} /> Main menu</button>
      <h1>Daily challenge</h1>
      <section className="panel setup-panel daily">
        <div className="daily-what">
          <span className="daily-icon"><Icon size={46} /></span>
          <p><small>#{numberOf(day)} · {new Intl.DateTimeFormat(undefined, { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date())}</small><strong>{label}</strong></p>
        </div>
        <ul className="daily-rules">
          <li><b>Build the longest chain you can.</b> Everyone gets the same first letter today.</li>
          <li><b>{TOGETHER_MS / 1000} seconds on the clock.</b> Every answer adds a few, and rare ones add extra.</li>
          <li><b>Stuck?</b> A new letter costs {LETTER_COST_MS / 1000} seconds.</li>
          <li><b>One try.</b> Leaving halfway counts as your result.</li>
        </ul>
        <section>
          <h2>Scores to beat today</h2>
          <Ladder rivals={rivals} />
        </section>
        <Stats day={day} />
        {error && <p className="field-error" role="alert">{error}</p>}
        <button type="button" className="button primary big" disabled={!rivals} onClick={() => void onStart({ category, names: ['You'], settings: TOGETHER, daily: { day, rivals: rivals! } })}>{rivals || error ? 'Start the clock' : `Loading ${many}…`}</button>
      </section>
    </main>
  )
}
