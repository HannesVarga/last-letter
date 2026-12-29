import { useEffect, useState } from 'react'
import { earnedIn, shelf, TROPHIES, TROPHY_EVENT } from '../lib/trophies.ts'
import { Dialog } from '../ui/Dialog.tsx'
import { Cup } from '../ui/Icons.tsx'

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
    <section className="new-trophies" role="status">
      <h2>{list.length > 1 ? 'New trophies' : 'New trophy'}</h2>
      <ul>{list.map((t) => <li key={t.id}><Cup size={26} /><div><strong>{t.name}</strong><small>{t.how}</small></div></li>)}</ul>
    </section>
  )
}

export function TrophiesPopup({ onClose }: { onClose: () => void }) {
  const [saved] = useState(shelf)
  const count = TROPHIES.filter((t) => saved.got[t.id]).length
  const when = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
  return (
    <Dialog title="Trophies" onClose={onClose} wide>
      <p className="hint">{count} of {TROPHIES.length}, saved on this device only.</p>
      <ul className="trophies">
        {TROPHIES.map((t) => {
          const got = saved.got[t.id]
          const n = t.of ? saved[t.of.key].length : 0
          return (
            <li key={t.id} className={got ? 'got' : ''}>
              <Cup size={30} />
              <div>
                <strong>{t.name}</strong>
                <small>{t.how}</small>
                {got ? <small className="when">Earned {when.format(got.at)}</small> : t.of && <progress value={n} max={t.of.goal} aria-label={`${n} of ${t.of.goal}`} title={`${n} of ${t.of.goal}`} />}
              </div>
            </li>
          )
        })}
      </ul>
    </Dialog>
  )
}
