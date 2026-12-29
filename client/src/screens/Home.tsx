import { useEffect, useState } from 'react'
import { CATEGORY_INFO } from '../../../shared/categories.ts'
import { categoryOf, dayOf } from '../../../shared/daily.ts'
import { CATEGORIES } from '../../../shared/pack.ts'
import { pastGames } from '../lib/history.ts'
import { dailyResult, dailyStats } from '../lib/scores.ts'
import { shelf } from '../lib/trophies.ts'
import { Linked } from '../ui/bits.tsx'
import { Arrow, Calendar, Clock, Flame, Globe, Monitor, Robot, Sparkle, Cup } from '../ui/Icons.tsx'

const CHAINS = [
  ['Andrea Pirlo', 'Omar Rekik', 'Kanté', 'Erling Haaland'],
  ['Sweden', 'Norway', 'Yemen', 'Nepal'],
  ['Robyn', 'Nirvana', 'Arctic Monkeys', 'Sade'],
]

/** Shows the rule by playing it: each word hooks onto the one before. */
function ChainDemo() {
  const [n, setN] = useState(0)
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const t = setInterval(() => setN((x) => (x + 1) % CHAINS.length), 5_200)
    return () => clearInterval(t)
  }, [])
  return (
    <p role="img" className="demo" key={n} aria-label="Each answer starts with the last letter of the one before">
      {CHAINS[n].map((word, i, all) => (
        <span key={word} className="demo-word" style={{ animationDelay: `${i * 0.38}s` }} aria-hidden="true">
          <Linked text={word} first={i > 0} last={i < all.length - 1} />
        </span>
      ))}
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
}

/** Today's challenge, and whether it still waits for you. */
function DailyCard({ onClick }: { onClick: () => void }) {
  const [day] = useState(dayOf)
  const done = dailyResult(day)
  const { streak } = dailyStats(day)
  return (
    <button type="button" className="mode mode-daily" onClick={onClick}>
      <Calendar size={52} />
      <span>
        <strong>Daily{streak > 1 && <b className="streak" title={`${streak} days in a row`}><Flame size={17} fill="currentColor" />{streak}</b>}</strong>
        <small>{done ? `${done.chain.length} in a row today` : `Today: ${CATEGORY_INFO[categoryOf(day)].label.toLowerCase()}`}</small>
      </span>
      <Arrow size={30} className="go" />
    </button>
  )
}

export function Home({ onOnline, onLocal, onSolo, onDaily, onHistory, onTrophies }: Props) {
  const [played] = useState(() => pastGames().length)
  const [trophies] = useState(() => Object.keys(shelf().got).length)
  return (
    <main className="home">
      <Sparkle className="h1" /><Sparkle className="h2" /><Sparkle className="h3" />
      <h1 className="hero"><span>Ready</span> <span>to</span> <span>play?</span></h1>
      <p className="tagline">One to four players, {CATEGORIES.length} categories, one chain.</p>
      <ChainDemo />
      <div className="modes">
        <button type="button" className="mode mode-online" onClick={onOnline}>
          <Globe size={52} /><span><strong>Online</strong><small>Create or join a room</small></span><Arrow size={30} className="go" />
        </button>
        <button type="button" className="mode mode-local" onClick={onLocal}>
          <Monitor size={52} /><span><strong>Same screen</strong><small>Take turns on one device</small></span><Arrow size={30} className="go" />
        </button>
        <button type="button" className="mode mode-solo" onClick={onSolo}>
          <Robot size={52} /><span><strong>Solo</strong><small>Beat the computer or the clock</small></span><Arrow size={30} className="go" />
        </button>
        <DailyCard onClick={onDaily} />
      </div>
      <div className="row center">
        <button type="button" className="button quiet" onClick={onHistory}><Clock size={20} /> Game history{played > 0 && <b className="count">{played}</b>}</button>
        <button type="button" className="button quiet" onClick={onTrophies}><Cup size={20} /> Trophies{trophies > 0 && <b className="count">{trophies}</b>}</button>
      </div>
    </main>
  )
}
