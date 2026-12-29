import { useEffect, useState } from 'react'
import { earnedIn, shelf, TROPHIES, TROPHY_EVENT } from '../lib/trophies.ts'
import { Dialog } from '../ui/Dialog.tsx'

/** What a finished game earned, shown with its result. */
export function NewTrophies({ game }: { game: string }) {
  const [list, setList] = useState(() => earnedIn(game))
  useEffect(() => {
    // They are handed out right after the result first shows.
    const update = () => setList(earnedIn(game))
    update()
    addEventListener(TROPHY_EVENT, update)
    return () => removeEventListener(TROPHY_EVENT, update)
  }, [game])
  if (!list.length) return null
  return (
    <section className="new-trophies c3" role="status">
      <h2>{list.length > 1 ? 'New trophies' : 'New trophy'}</h2>
      <ul>{list.map((t) => <li key={t.id}><strong>{t.name}</strong><small>{t.how}</small></li>)}</ul>
    </section>
  )
}

export function TrophiesPopup({ onClose }: { onClose: () => void }) {
  const [saved] = useState(shelf)
  const count = TROPHIES.filter((t) => saved.got[t.id]).length
  const when = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
  return (
    <Dialog title="Trophies" onClose={onClose} wide>
      <p>{count} of {TROPHIES.length}, saved on this device only.</p>
      <ul className="trophies">
        {TROPHIES.map((t) => {
          const got = saved.got[t.id]
          const n = t.of ? saved[t.of.key].length : 0
          return (
            <li key={t.id} className={got ? 'got c3' : ''}>
              {!got && t.of && <i style={{ transform: `scaleX(${Math.min(1, n / t.of.goal)})` }} aria-hidden="true" />}
              <strong>{t.name}</strong>
              <span>{t.how}{!got && t.of && ` (${n} of ${t.of.goal})`}</span>
              {got && <small>{when.format(got.at)}</small>}
            </li>
          )
        })}
      </ul>
    </Dialog>
  )
}
