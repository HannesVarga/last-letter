import { useEffect, useRef, useState } from 'react'
import { BOTS, LEVELS } from '../../../shared/bot.ts'
import { CATEGORY_INFO } from '../../../shared/categories.ts'
import { categoryOf, dayOf, numberOf, rivalScore, shareText, untilTomorrow } from '../../../shared/daily.ts'
import { LETTER_COST_MS, TOGETHER_MS, type Level, type PlayerState } from '../../../shared/engine.ts'
import { TOGETHER } from '../../../shared/settings.ts'
import { getBook } from '../lib/packs.ts'
import { dailyResult, dailyStats, type DailyResult } from '../lib/scores.ts'
import type { LocalSetupChoice } from '../lib/useLocalGame.ts'
import { Fit } from '../ui/Fit.tsx'
import { Go } from '../ui/Go.tsx'
import { Wall } from '../ui/Wall.tsx'
import { Headline, inARow } from './GameOver.tsx'
import { Highlights, Missed, PosterButton } from './Recap.tsx'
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
          <i style={{ transform: `scaleX(${(r.n ?? 0) / top})` }} aria-hidden="true" />
          <strong>{r.name}</strong>
          <b>{r.n ?? '…'}</b>
        </li>
      ))}
    </ol>
  )
}

function Stats({ day }: { day: number }) {
  const { played, streak, best, average } = dailyStats(day)
  if (!played) return null
  const facts: [string, string | number][] = [['Streak', streak === 1 ? '1 day' : `${streak} days`], ['Best', best], ['Average', average.toFixed(played > 1 ? 1 : 0)], ['Played', played]]
  return <dl className="facts-wall">{facts.map(([label, value]) => <div key={label} className="fact"><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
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
  return <button type="button" className="block" onClick={() => void share()}>{state === 'copied' ? 'Copied, now paste it' : state === 'blocked' ? 'Copying is blocked here' : 'Share the result'}</button>
}

/** You alone, as the recap of any other game would show it. */
const YOU: PlayerState[] = [{ name: 'You', lives: 0, skips: 0, letters: 0, out: null }]

function Result({ result, onHome, onPractice }: { result: DailyResult; onHome: () => void; onPractice: () => void }) {
  const next = useCountdown()
  const { chain, category, end, rivals, day } = result
  const n = chain.length
  const beaten = LEVELS.filter((l) => n > rivals[l])
  const title = n === 0 ? 'Better luck tomorrow' : inARow(n).replace(/^./, (c) => c.toUpperCase())
  const view = { chain, category, players: YOU, mode: 'solo' as const }
  return (
    <main className="over">
      <Headline
        title={title} tag={`Daily number ${numberOf(day)}, ${CATEGORY_INFO[category].label.toLowerCase()}`}
        actions={<><ShareButton result={result} /><PosterButton title={`${title}, daily ${numberOf(day)}`} view={view} /><button type="button" className="act" onClick={onPractice}>Practise against the clock</button><button type="button" className="act" onClick={onHome}>Main menu</button></>}
      >
        <p>{!end ? 'You left halfway, and there’s one try a day.' : `${end.reason === 'gave-up' ? 'You stopped' : 'Time ran out'}${end.letter ? ` on the letter ${end.letter}` : ''}.`} {beaten.length === LEVELS.length ? 'You beat every computer!' : beaten.length ? `You beat ${BOTS[beaten.at(-1)!].name}.` : `${BOTS.easy.name} was too strong today.`} The next one starts in {next}.</p>
      </Headline>
      <Wall view={view} poster />
      <div className="after">
        <section><h2>Today’s scores</h2><Ladder rivals={rivals} score={n} /></section>
        <NewTrophies game={gameKey('', day)} />
        <Stats day={day} />
        <Missed missed={end?.missed ?? null} name="You" />
        <Highlights view={{ chain, players: YOU }} />
      </div>
    </main>
  )
}

/** Today's challenge: what it is before you play, and how it went after. */
export function Daily({ onStart, onPractice, onHome }: { onStart: (setup: LocalSetupChoice) => Promise<void>; onPractice: () => void; onHome: () => void }) {
  const [day] = useState(dayOf)
  const result = dailyResult(day)
  const category = categoryOf(day)
  const { label } = CATEGORY_INFO[category]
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
    <main className="page c3 daily">
      <h1><Fit text={label} /></h1>
      <p className="tag">Daily challenge number {numberOf(day)}, {new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date())}</p>
      <p className="say">One letter for everyone, {TOGETHER_MS / 1000} seconds, and one try.</p>
      <p className="say say-small">Every answer adds a few seconds, and rare ones add extra. A new letter costs {LETTER_COST_MS / 1000}. Leaving halfway counts as your result.</p>
      <section>
        <h2>Beat these today</h2>
        <Ladder rivals={rivals} />
      </section>
      <Stats day={day} />
      {error && <p className="alert" role="alert">{error}</p>}
      <Go tone={0} disabled={!rivals} onClick={() => void onStart({ category, names: ['You'], settings: TOGETHER, daily: { day, rivals: rivals! } })}>{rivals || error ? 'Start the clock' : 'Loading'}</Go>
    </main>
  )
}
