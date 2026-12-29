import { useEffect, useState } from 'react'
import { pastGames } from '../lib/history.ts'
import { Linked } from '../ui/bits.tsx'
import { Arrow, Clock, Globe, Monitor, Robot, Sparkle } from '../ui/Icons.tsx'

const CHAINS = [
  ['Andrea Pirlo', 'Omar Rekik', 'Kanté', 'Erling Haaland'],
  ['Sweden', 'Norway', 'Yemen', 'Nepal'],
  ['Dancing Queen', 'Nothing Else Matters', 'Stan', 'Nightcall'],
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
    <p className="demo" key={n} aria-label="Each answer starts with the last letter of the one before">
      {CHAINS[n].map((word, i, all) => (
        <span key={word} className="demo-word" style={{ animationDelay: `${i * 0.38}s` }} aria-hidden="true">
          <Linked text={word} first={i > 0} last={i < all.length - 1} />
        </span>
      ))}
    </p>
  )
}

export function Home({ onOnline, onLocal, onSolo, onHistory }: { onOnline: () => void; onLocal: () => void; onSolo: () => void; onHistory: () => void }) {
  const [played] = useState(() => pastGames().length)
  return (
    <main className="home">
      <Sparkle className="h1" /><Sparkle className="h2" /><Sparkle className="h3" />
      <h1 className="hero"><span>Ready</span> <span>to</span> <span>play?</span></h1>
      <p className="tagline">One to four players, seven categories, one chain.</p>
      <ChainDemo />
      <div className="modes">
        <button type="button" className="mode mode-online" onClick={onOnline}>
          <Globe size={52} /><span><strong>Online</strong><small>Create or join a room</small></span><Arrow size={30} className="go" />
        </button>
        <button type="button" className="mode mode-local" onClick={onLocal}>
          <Monitor size={52} /><span><strong>Same screen</strong><small>Take turns on one device</small></span><Arrow size={30} className="go" />
        </button>
        <button type="button" className="mode mode-solo" onClick={onSolo}>
          <Robot size={52} /><span><strong>Solo</strong><small>Beat the computer</small></span><Arrow size={30} className="go" />
        </button>
      </div>
      <button type="button" className="button quiet" onClick={onHistory}><Clock size={20} /> Game history{played > 0 && <b className="count">{played}</b>}</button>
    </main>
  )
}
