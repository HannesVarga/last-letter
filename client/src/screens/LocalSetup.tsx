import { useCallback, useEffect, useState } from 'react'
import { BOTS, LEVELS } from '../../../shared/bot.ts'
import { CATEGORY_INFO } from '../../../shared/categories.ts'
import { LETTER_COST_MS, MAX_PLAYERS, MIN_PLAYERS, TOGETHER_MS, type Level } from '../../../shared/engine.ts'
import { isChoice, SURPRISE, type Choice } from '../../../shared/pack.ts'
import { cleanName } from '../../../shared/protocol.ts'
import { cleanSettings, CLASSIC, TOGETHER, type Settings } from '../../../shared/settings.ts'
import { offlineState, saveAll, type OfflineState } from '../lib/packs.ts'
import { bestOf } from '../lib/scores.ts'
import { load, save } from '../lib/store.ts'
import type { LocalSetupChoice } from '../lib/useLocalGame.ts'
import { Go } from '../ui/Go.tsx'
import { categorySlot, houseRules, paceParts, pick, SIDES } from '../ui/rules.ts'
import { NameWord, Sentences, type Line, type Part } from '../ui/Sentence.tsx'

function OfflineNote() {
  const [state, setState] = useState<OfflineState | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  const refresh = useCallback(() => { void offlineState().then(setState) }, [])
  useEffect(refresh, [refresh])
  if (!state) return null
  if (state.saved === state.total) return <p className="offline-note">Every category is saved on this device, so you can play offline.</p>
  const start = async () => {
    setBusy(true)
    setError(false)
    await saveAll(refresh).catch(() => setError(true))
    setBusy(false)
    refresh()
  }
  return (
    <p className="offline-note">
      <button type="button" className="link" onClick={start} disabled={busy}>{busy ? `Saving ${state.saved + 1} of ${state.total}…` : `Save every category for offline play (${Math.max(1, Math.round(state.missing))} MB)`}</button>
      {error && <span role="alert"> The download stopped. Try again.</span>}
    </p>
  )
}

/** How a name is stored. Without one, they play as a guest. */
export interface NameValue {
  text: string
  guest: boolean
}
export const NOBODY: NameValue = { text: '', guest: true }

/** Two players called Ada become "Ada" and "Ada 2". */
function distinct(names: string[]): string[] {
  const taken = new Set<string>()
  return names.map((name) => {
    let shown = name
    for (let n = 2; taken.has(shown); n++) shown = `${name.slice(0, 16)} ${n}`
    taken.add(shown)
    return shown
  })
}

const LEVEL_NAMES: Record<Level, string> = { easy: 'Easy', medium: 'Medium', hard: 'Hard' }

/** Everything before a game on this device: for two to four players, or for one against the computer. */
export function LocalSetup({ solo, onStart }: { solo: boolean; onStart: (setup: LocalSetupChoice) => Promise<void> }) {
  const [namesKey, settingsKey] = solo ? ['solo-name', 'solo-settings'] : ['local-names', 'settings']
  const [names, setNames] = useState<string[]>(() => load<NameValue[]>(namesKey, solo ? [NOBODY] : [NOBODY, NOBODY]).map((n) => (n.guest ? '' : n.text)))
  const [level, setLevel] = useState<Level | 'clock'>(() => load('level', 'easy'))
  const clock = solo && level === 'clock'
  const [category, setCategory] = useState<Choice>(() => {
    const last = load<unknown>('category', null)
    return isChoice(last) ? last : 'footballers'
  })
  const [settings, setSettings] = useState<Settings>(() => cleanSettings(load(settingsKey, null)))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const guest = (i: number) => (solo ? 'Guest' : `Player ${i + 1}`)
  const { together } = settings
  const set = (change: Partial<Settings>) => setSettings({ ...settings, ...change })

  const start = async () => {
    save(namesKey, names.map((text): NameValue => ({ text, guest: !cleanName(text) })))
    if (solo) save('level', level)
    save('category', category)
    if (!clock) save(settingsKey, settings)
    setBusy(true)
    setError(null)
    try {
      await onStart({ category, names: distinct(names.map((n, i) => cleanName(n) || guest(i))), settings: clock ? TOGETHER : settings, ...(solo && level !== 'clock' ? { bot: level } : {}) })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not start the game.')
      setBusy(false)
    }
  }

  const nameParts = names.flatMap((name, i): Part[] => [
    i > 0 && (i === names.length - 1 ? ' and ' : ', '),
    { key: `p${i}`, node: (
      <NameWord
        id={`p${i + 1}`} label={solo ? 'Your name' : `Player ${i + 1}`} value={name} placeholder={guest(i)} onChange={(text) => setNames((all) => all.map((n, at) => (at === i ? text : n)))}
        onRemove={i >= MIN_PLAYERS ? () => setNames((all) => all.filter((_, at) => at !== i)) : undefined}
      />
    ) },
  ])
  const what = categorySlot(category, setCategory)
  const rival = pick<Level | 'clock'>('rival', 'Opponent', level === 'clock' ? 'the clock' : BOTS[level].name, level, [
    ...LEVELS.map((l) => ({ value: l, text: BOTS[l].name, about: `${LEVEL_NAMES[l]}. ${BOTS[l].blurb}` })), { value: 'clock' as const, text: 'the clock', about: 'How long a chain can you build?' },
  ], setLevel)
  const best = clock && category !== SURPRISE ? bestOf(category, 1).n : 0
  const shared = `The clock starts at ${TOGETHER_MS / 1000} seconds. Every answer adds a few more, and rare ones add extra. A new letter costs ${LETTER_COST_MS / 1000} seconds.`
  const lines: Line[] = solo
    ? [
        { id: 'what', parts: ['I’m ', ...nameParts, '. I’ll play ', what, ' against ', rival, ...(clock ? ['.'] : [',', ...paceParts(settings, set, false)])] },
        clock ? { id: 'clock', small: true, parts: [shared, best > 0 && ` My record in ${CATEGORY_INFO[category as keyof typeof CATEGORY_INFO].label.toLowerCase()} is ${best}.`] } : houseRules(settings, setSettings, true),
      ]
    : [
        { id: 'what', parts: [
          ...nameParts,
          names.length < MAX_PLAYERS && { key: 'add', node: <button type="button" className="add-player" aria-label={`Add player ${names.length + 1}`} title="Add a player" onClick={() => setNames((all) => [...all, ''])}><i className="plus" /></button> },
          ' play ', what, ' ',
          pick<boolean>('sides', 'Sides', SIDES.find((s) => s.value === together)!.text, together, SIDES, (team) => setSettings(team ? TOGETHER : CLASSIC)),
          ...(together ? ['.'] : [',', ...paceParts(settings, set, true)]),
        ] },
        together ? { id: 'clock', small: true, parts: [shared] } : houseRules(settings, setSettings, false),
      ]

  return (
    <main className={`page ${solo ? 'c1' : 'c2'}`}>
      <h1 className="sr">{solo ? 'Solo' : 'Same screen'}</h1>
      <form onSubmit={(e) => { e.preventDefault(); void start() }}>
        <Sentences lines={lines} start="category" disabled={busy} />
        <div className="page-foot"><OfflineNote />{error && <p className="alert" role="alert">{error}</p>}</div>
        <Go tone={solo ? 0 : 1} disabled={busy}>{busy ? 'Loading' : 'Let’s play'}</Go>
      </form>
    </main>
  )
}
