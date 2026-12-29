import { useEffect, useState, type MouseEvent } from 'react'
import { CATEGORY_INFO } from '../../../shared/categories.ts'
import { categoryOf, dayOf } from '../../../shared/daily.ts'
import { pastGames } from '../lib/history.ts'
import { dailyResult, dailyStats } from '../lib/scores.ts'
import { shelf } from '../lib/trophies.ts'
import { say } from '../ui/bits.tsx'
import { Fit } from '../ui/Fit.tsx'

/** Each goes on from the last letter of the game's own name. */
const CHAINS = [
  ['Robyn', 'Nirvana', 'Andrea Pirlo', 'Omar Rekik', 'Kanté', 'Erling Haaland', 'David Beckham', 'Madonna', 'ABBA', 'Avicii', 'INXS', 'Shakira'],
  ['Rattlesnake', 'Elephant', 'Tiger', 'Rabbit', 'Toucan', 'Narwhal', 'Llama', 'Alligator', 'Reindeer', 'Raccoon', 'Nightingale', 'Eagle'],
  ['Reykjavík', 'Kathmandu', 'Ulm', 'Madrid', 'Dublin', 'New York', 'Kyiv', 'Vienna', 'Athens', 'Stockholm', 'Malmö', 'Oslo'],
]

/** The rule, shown by playing it: the words are typed one by one, and every last letter is also a first. */
export function RunningChain() {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches
  const [at, setAt] = useState({ chain: 0, typed: still ? 999 : 0 })
  const words = CHAINS[at.chain]
  const length = words.reduce((n, w) => n + [...w].length - 1, 0)
  useEffect(() => {
    if (still) return
    const done = at.typed >= length
    const timer = setTimeout(() => setAt(done ? { chain: (at.chain + 1) % CHAINS.length, typed: 0 } : { ...at, typed: at.typed + 1 }), done ? 5_000 : 75)
    return () => clearTimeout(timer)
  }, [at, still, length])
  let left = at.typed
  return (
    <p className="running" role="img" aria-label="Every answer starts with the last letter of the one before">
      {words.map((word) => {
        const rest = [...word].slice(1)
        const shown = rest.slice(0, Math.max(0, left))
        left -= rest.length
        const whole = shown.length === rest.length
        return <span key={word}>{whole ? shown.slice(0, -1).join('') : shown.join('')}{whole && <b>{shown.at(-1)}</b>}</span>
      })}
      {!still && <i className="caret on" />}
    </p>
  )
}

interface Props {
  onOnline: () => void
  onLocal: () => void
  onSolo: () => void
  onDaily: () => void
  onHistory: () => void
  onTrophies: () => void
  onHelp: () => void
}

export function Home({ onOnline, onLocal, onSolo, onDaily, onHistory, onTrophies, onHelp }: Props) {
  const [played] = useState(() => pastGames().length)
  const [trophies] = useState(() => Object.keys(shelf().got).length)
  const [day] = useState(dayOf)
  const done = dailyResult(day)
  const { streak } = dailyStats(day)
  const today = done ? `${done.chain.length} in a row today. Come back tomorrow` : `Today it’s ${CATEGORY_INFO[categoryOf(day)].label.toLowerCase()}`
  const modes: [title: string, about: string, tone: number, open: () => void][] = [
    ['Online', 'Friends anywhere, with a code', 0, onOnline],
    ['Same screen', 'Pass one device around', 2, onLocal],
    ['Solo', 'Against the computer or the clock', 1, onSolo],
    ['Daily', streak > 1 ? `${today}. That’s ${say(streak)} days in a row${done ? '' : ' so far'}` : today, 3, onDaily],
  ]
  // The chosen colour grows from its band until it fills the screen.
  const open = (go: () => void) => (e: MouseEvent<HTMLElement>) => {
    const { top, bottom } = e.currentTarget.getBoundingClientRect()
    document.documentElement.style.setProperty('--from-top', `${Math.round(top)}px`)
    document.documentElement.style.setProperty('--from-bottom', `${Math.round(innerHeight - bottom)}px`)
    go()
  }
  return (
    <main className="home">
      <h1 className="sr">Last Letter</h1>
      <div className="modes">
        {modes.map(([title, about, tone, go]) => (
          <button key={title} type="button" className={`mode c${tone}`} onClick={open(go)}>
            <Fit text={title} />
            <span className="about">{about}</span>
          </button>
        ))}
      </div>
      <nav className="foot" aria-label="More">
        <button type="button" onClick={onHelp}>How to play</button>
        <button type="button" onClick={onHistory}>Game history{played > 0 && ` (${played})`}</button>
        <button type="button" onClick={onTrophies}>Trophies{trophies > 0 && ` (${trophies})`}</button>
      </nav>
    </main>
  )
}
