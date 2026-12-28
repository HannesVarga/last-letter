import { useState } from 'react'
import { CATEGORY_INFO } from '../../../shared/categories.ts'
import { other, type ProofInput, type Reply } from '../../../shared/engine.ts'
import type { Session } from '../lib/session.ts'
import { Art } from '../ui/Art.tsx'
import { regionName } from '../ui/bits.tsx'
import { Dialog } from '../ui/Dialog.tsx'
import { Shield } from '../ui/Icons.tsx'
import { NeonRing } from '../ui/NeonRing.tsx'

function Ring({ session }: { session: Session }) {
  const { timer } = session.view
  return timer && <NeonRing left={timer.left} paused={timer.paused} at={session.at} size="small" />
}

/** "Which Supernatural?" */
export function ChoosePopup({ session }: { session: Session }) {
  const { view, act } = session
  const songs = view.category === 'songs'
  return (
    <Dialog title={songs ? 'Whose version?' : 'Which one?'} onClose={() => void act({ type: 'choose', id: null })} aside={<Ring session={session} />}>
      <p>{songs ? 'Several artists have a song with that title.' : 'More than one title has that name.'}</p>
      <ul className="options">
        {view.options.map((o, i) => (
          <li key={o.id}>
            <button type="button" className="option" data-focus={i === 0 || undefined} onClick={() => void act({ type: 'choose', id: o.id })}>
              <Art category={view.category} id={o.id} name={o.title} size="thumb" />
              <span><strong>{o.by ?? o.title}</strong><small>{[songs ? o.title : o.kind === 's' ? 'Series' : 'Film', o.year, o.country && regionName(o.country)].filter(Boolean).join(' · ')}</small></span>
            </button>
          </li>
        ))}
      </ul>
    </Dialog>
  )
}

/** The player explains an answer we could not find. */
export function ProvePopup({ session, onClose }: { session: Session; onClose: () => void }) {
  const { view, act } = session
  const [input, setInput] = useState<ProofInput>({ kind: 'niche', proof: '' })
  const [listeners, setListeners] = useState('')
  const [error, setError] = useState<string | null>(null)
  const attempt = view.attempt
  if (!attempt) return null
  const known = attempt.artist
  const { proof } = CATEGORY_INFO[view.category]
  const opponent = view.players[other(view.turn)].name
  const correctionUsed = view.players[view.turn].correctionUsed
  const spelling = !known && input.kind === 'spelling'
  const needsListeners = view.category === 'artists' && !spelling

  const send = async () => {
    const reply: Reply = await act({ type: 'propose', ...input, listeners: Number(listeners.replace(/[^\d]/g, '')) })
    if (reply.ok) onClose()
    else setError(reply.error)
  }
  return (
    <Dialog title={`Prove “${attempt.text}”`} onClose={onClose} aside={<Ring session={session} />}>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); void send() }}>
        {known
          ? <p>Open <a href={known.url} target="_blank" rel="noreferrer">{known.name} on Spotify</a>, read the monthly listeners and enter them here. {opponent} will check.</p>
          : (
            <fieldset className="choice">
              <legend>What went wrong?</legend>
              <label className={input.kind === 'niche' ? 'on' : ''}><input type="radio" name="kind" checked={input.kind === 'niche'} onChange={() => setInput({ ...input, kind: 'niche' })} /><strong>It’s spelled right</strong><small>Count it exactly as typed</small></label>
              <label className={`${input.kind === 'spelling' ? 'on' : ''} ${correctionUsed || view.timer ? 'off' : ''}`}><input type="radio" name="kind" disabled={correctionUsed || !!view.timer} checked={input.kind === 'spelling'} onChange={() => setInput({ ...input, kind: 'spelling' })} /><strong>I made a typo</strong><small>{correctionUsed ? 'You’ve used your one correction' : view.timer ? 'Not while the timer runs' : 'Uses your one correction'}</small></label>
            </fieldset>
          )}
        <label htmlFor="proof">{proof.label}</label>
        <input id="proof" className="input" data-focus autoComplete="off" maxLength={100} placeholder={proof.placeholder} value={input.proof} onChange={(e) => setInput({ ...input, proof: e.target.value })} />
        {needsListeners && (
          <>
            <label htmlFor="listeners">Monthly listeners on Spotify (50,000 or more)</label>
            <input id="listeners" className="input" inputMode="numeric" autoComplete="off" placeholder="e.g. 120,000" value={listeners} onChange={(e) => setListeners(e.target.value)} />
            {!known && (
              <>
                <label htmlFor="spotify">Link to their Spotify page</label>
                <input id="spotify" className="input" inputMode="url" autoComplete="off" placeholder="https://open.spotify.com/artist/…" value={input.spotify ?? ''} onChange={(e) => setInput({ ...input, spotify: e.target.value })} />
              </>
            )}
          </>
        )}
        {error && <p className="field-error" role="alert">{error}</p>}
        <button type="submit" className="button primary">Ask {opponent}</button>
      </form>
    </Dialog>
  )
}

/** The opponent decides; the proposing player sees that they are waiting. */
export function ReviewPopup({ session }: { session: Session }) {
  const { view, you, act } = session
  const p = view.proposal
  if (!p) return null
  const author = view.players[p.by].name
  const reviewer = view.players[other(p.by)].name
  const { proof } = CATEGORY_INFO[view.category]
  const deciding = you === null || you !== p.by
  const facts = (
    <dl className="facts">
      <div><dt>Answer</dt><dd className="answer">{p.text}</dd></div>
      <div><dt>{proof.label}</dt><dd>{p.proof}</dd></div>
      {p.listeners && <div><dt>Monthly listeners</dt><dd>{p.listeners.toLocaleString('en')}{p.spotify && <> · <a href={p.spotify} target="_blank" rel="noreferrer">Check on Spotify</a></>}</dd></div>}
    </dl>
  )
  if (!deciding) {
    return (
      <Dialog title={`${reviewer} is deciding`} aside={<Ring session={session} />}>
        {facts}
        <p className="hint"><span className="dots" aria-hidden="true"><i /><i /><i /></span> If they don’t answer within a minute, it counts.</p>
      </Dialog>
    )
  }
  return (
    <Dialog title={you === null ? `Pass the device to ${reviewer}` : `Is ${author} right?`} aside={<Ring session={session} />}>
      <p>{you === null && <strong>{reviewer}, it’s your call. </strong>}{p.kind === 'spelling' ? `${author} says this is a typo. Accept and it gets corrected.` : p.kind === 'listeners' ? 'This artist isn’t in our listener ranking. They need 50,000 monthly listeners.' : `We couldn’t find this. Accept and it counts as written.`}</p>
      {facts}
      {p.suspicious && <p className="banner warn">Careful: this is one letter away from an answer we know, so it may be a typo.</p>}
      <div className="row">
        <button type="button" className="button primary" onClick={() => void act({ type: 'review', accept: true })}><Shield size={20} /> Accept</button>
        <button type="button" className="button danger" onClick={() => void act({ type: 'review', accept: false })}>Decline</button>
      </div>
    </Dialog>
  )
}
