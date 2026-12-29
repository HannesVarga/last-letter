import { useEffect, useRef, useState } from 'react'
import { CATEGORY_INFO } from '../../../shared/categories.ts'
import { writeChallenge, type Challenge } from '../../../shared/challenge.ts'
import { cleanName } from '../../../shared/protocol.ts'
import { TOGETHER } from '../../../shared/settings.ts'
import type { Session } from '../lib/session.ts'
import { load } from '../lib/store.ts'
import type { LocalSetupChoice } from '../lib/useLocalGame.ts'
import { Go } from '../ui/Go.tsx'
import { NOBODY, type NameValue } from './LocalSetup.tsx'

/** The name from the last solo game, if this player ever gave one. */
const myName = () => {
  const last = load<NameValue[]>('solo-name', [])[0] ?? NOBODY
  return (!last.guest && cleanName(last.text)) || 'Guest'
}

/** What a friend's link opens. */
export function ChallengeIntro({ challenge, onStart }: { challenge: Challenge; onStart: (setup: LocalSetupChoice) => Promise<void> }) {
  const { category, name, score } = challenge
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
    <main className="page c1">
      <h1 className="say">{name} got <em>{score} in a row</em> in <em>{CATEGORY_INFO[category].label.toLowerCase()}</em>. Can you beat that?</h1>
      <p className="say say-small">You get the same first letter and the same clock. It starts at 60 seconds, and every answer adds a few more.</p>
      {error && <p className="alert" role="alert">{error}</p>}
      <Go tone={0} disabled={busy} onClick={() => void start()}>{busy ? 'Loading' : 'Watch me'}</Go>
    </main>
  )
}

/** How a run compares with the friend's. */
export function Versus({ run, score }: { run: NonNullable<Session['run']>; score: number }) {
  if (!run.rival) return null
  const { name, score: target } = run.rival
  return <p className="news">{score > target ? `You beat ${name}’s ${target}!` : score === target ? `A tie with ${name}: ${target} each!` : `${name} did ${target}. ${target - score === 1 ? 'One' : target - score} more to go!`}</p>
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
  return <button type="button" className="act" onClick={() => void share()}>{state === 'copied' ? 'Link copied' : state === 'blocked' ? 'Copying is blocked here' : 'Challenge a friend'}</button>
}
