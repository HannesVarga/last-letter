import { useEffect, useRef, useState } from 'react'
import { CATEGORY_INFO } from '../../../shared/categories.ts'
import { writeChallenge, type Challenge } from '../../../shared/challenge.ts'
import { TOGETHER } from '../../../shared/settings.ts'
import type { Session } from '../lib/session.ts'
import { load } from '../lib/store.ts'
import type { LocalSetupChoice } from '../lib/useLocalGame.ts'
import { Back, CATEGORY_ICONS, Check, Share } from '../ui/Icons.tsx'
import { nameOf, type NameValue } from '../ui/NameField.tsx'

/** The name from the last solo game, if this player ever gave one. */
const myName = () => nameOf(load<NameValue[]>('solo-name', [])[0] ?? { text: '', guest: true }, 'Guest') ?? 'Guest'

/** What a friend's link opens. */
export function ChallengeIntro({ challenge, onStart, onHome }: { challenge: Challenge; onStart: (setup: LocalSetupChoice) => Promise<void>; onHome: () => void }) {
  const { category, name, score } = challenge
  const Icon = CATEGORY_ICONS[category]
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const start = async () => {
    setBusy(true)
    setError(null)
    try {
      await onStart({ category, names: [myName()], settings: TOGETHER, challenge })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not start the game.')
      setBusy(false)
    }
  }
  return (
    <main className="setup">
      <button type="button" className="link" onClick={onHome}><Back size={18} /> Main menu</button>
      <section className="panel challenge">
        <Icon size={64} />
        <h1>{name} challenges you!</h1>
        <p><b>{score} in a row</b> in {CATEGORY_INFO[category].label.toLowerCase()}. Can you beat that?</p>
        <p className="hint">You get the same first letter and the same clock. It starts at 60 seconds, and every answer adds a few more.</p>
        {error && <p className="field-error" role="alert">{error}</p>}
        <button type="button" className="button primary big" disabled={busy} onClick={() => void start()}>{busy ? 'Loading…' : 'Accept the challenge'}</button>
      </section>
    </main>
  )
}

/** How a run compares with the friend's. */
export function Versus({ run, score }: { run: NonNullable<Session['run']>; score: number }) {
  if (!run.rival) return null
  const { name, score: target } = run.rival
  return <p className="wants">{score > target ? `You beat ${name}’s ${target}!` : score === target ? `A tie with ${name}: ${target} each!` : `${name} did ${target}. ${target - score === 1 ? 'One' : target - score} more to go!`}</p>
}

export function ChallengeButton({ run, view }: { run: NonNullable<Session['run']>; view: Session['view'] }) {
  const [state, setState] = useState<'idle' | 'copied' | 'blocked'>('idle')
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  const score = view.chain.length
  if (!score) return null
  const link = `${location.origin}/?challenge=${writeChallenge({ category: view.category, seed: run.seed, score, name: view.players[0].name === 'Guest' ? '' : view.players[0].name })}`
  const share = async () => {
    const text = `I got ${score} in a row in ${CATEGORY_INFO[view.category].label.toLowerCase()} on Last Letter. Beat that!`
    // Phones have a good share sheet; on a computer, pasting is quicker.
    if (matchMedia('(pointer: coarse)').matches && 'share' in navigator) return void navigator.share({ text, url: link }).catch(() => {})
    const ok = await navigator.clipboard?.writeText(`${text}\n${link}`).then(() => true, () => false)
    setState(ok ? 'copied' : 'blocked')
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setState('idle'), 2_500)
  }
  return <button type="button" className="button quiet" onClick={() => void share()}>{state === 'copied' ? <Check size={18} /> : <Share size={18} />} {state === 'copied' ? 'Link copied' : state === 'blocked' ? 'Copying is blocked here' : 'Challenge a friend'}</button>
}
