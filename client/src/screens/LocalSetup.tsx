import { useCallback, useEffect, useState } from 'react'
import { BOTS, LEVELS } from '../../../shared/bot.ts'
import { CATEGORY_INFO } from '../../../shared/categories.ts'
import { MAX_PLAYERS, MIN_PLAYERS, type Level, type Seat } from '../../../shared/engine.ts'
import { isChoice, SURPRISE, type Choice } from '../../../shared/pack.ts'
import { cleanSettings, TOGETHER, type Settings } from '../../../shared/settings.ts'
import { offlineState, saveAll, type OfflineState } from '../lib/packs.ts'
import { load, save } from '../lib/store.ts'
import type { LocalSetupChoice } from '../lib/useLocalGame.ts'
import { Avatar } from '../ui/Avatars.tsx'
import { CategoryPicker } from '../ui/bits.tsx'
import { Back, Check, Download, Plus } from '../ui/Icons.tsx'
import { SettingsPanel } from '../ui/Settings.tsx'
import { NameField, nameOf, type NameValue } from '../ui/NameField.tsx'
import { TogetherNote } from './Together.tsx'

function OfflineNote() {
  const [state, setState] = useState<OfflineState | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  const refresh = useCallback(() => { void offlineState().then(setState) }, [])
  useEffect(refresh, [refresh])
  if (!state) return null
  if (state.saved === state.total) return <p className="offline-note"><Check size={18} /> All categories are saved, so you can play offline.</p>
  const start = async () => {
    setBusy(true)
    setError(false)
    await saveAll(refresh).catch(() => setError(true))
    setBusy(false)
    refresh()
  }
  return (
    <p className="offline-note">
      <button type="button" className="link" onClick={start} disabled={busy}>
        <Download size={18} /> {busy ? `Saving ${state.saved + 1} of ${state.total}…` : `Save every category for offline play (${Math.max(1, Math.round(state.missing))} MB)`}
      </button>
      {error && <span className="field-error">The download stopped. Try again.</span>}
    </p>
  )
}

const NOBODY: NameValue = { text: '', guest: false }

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
export function LocalSetup({ solo, onBack, onStart }: { solo: boolean; onBack: () => void; onStart: (setup: LocalSetupChoice) => Promise<void> }) {
  const [namesKey, settingsKey] = solo ? ['solo-name', 'solo-settings'] : ['local-names', 'settings']
  const [names, setNames] = useState<NameValue[]>(() => load(namesKey, solo ? [NOBODY] : [NOBODY, NOBODY]))
  const [level, setLevel] = useState<Level | 'clock'>(() => load('level', 'easy'))
  const clock = solo && level === 'clock'
  const [category, setCategory] = useState<Choice>(() => {
    const last = load<unknown>('category', null)
    return isChoice(last) ? last : 'footballers'
  })
  const [settings, setSettings] = useState<Settings>(() => cleanSettings(load(settingsKey, null)))
  const [checked, setChecked] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const chosen = names.map((n, i) => nameOf(n, solo ? 'Guest' : `Guest ${i + 1}`))
  const change = (i: number, value: NameValue) => setNames((all) => all.map((n, at) => (at === i ? value : n)))

  const start = async () => {
    setChecked(true)
    const ready = chosen.filter((n) => n !== null)
    if (ready.length < names.length) return
    save(namesKey, names)
    if (solo) save('level', level)
    save('category', category)
    if (!clock) save(settingsKey, settings)
    setBusy(true)
    setError(null)
    try {
      await onStart({ category, names: distinct(ready), settings: clock ? TOGETHER : settings, ...(solo && level !== 'clock' ? { bot: level } : {}) })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not start the game.')
      setBusy(false)
    }
  }

  return (
    <main className="setup">
      <button type="button" className="link" onClick={onBack}><Back size={18} /> Main menu</button>
      <h1>{solo ? 'Solo' : 'Same screen'}</h1>
      <form className="panel setup-panel" onSubmit={(e) => { e.preventDefault(); void start() }}>
        <div className={`setup-players ${solo ? 'setup-solo' : ''}`}>
          {names.map((name, i) => (
            <div key={i} className="setup-player">
              <Avatar seat={i as Seat} />
              <NameField
                id={`p${i + 1}`} label={solo ? 'Your name' : `Player ${i + 1}${i === 0 ? ' (starts)' : ''}`} value={name} error={checked && !chosen[i]} onChange={(v) => change(i, v)}
                onRemove={i >= MIN_PLAYERS ? () => setNames((all) => all.filter((_, at) => at !== i)) : undefined}
              />
            </div>
          ))}
          {solo && (
            <fieldset className="choice levels">
              <legend>You against</legend>
              {LEVELS.map((l) => (
                <label key={l} className={l === level ? 'on' : ''}><input type="radio" name="level" checked={l === level} onChange={() => setLevel(l)} /><strong>{BOTS[l].name}</strong><small>{LEVEL_NAMES[l]}. {BOTS[l].blurb}</small></label>
              ))}
              <label className={clock ? 'on' : ''}><input type="radio" name="level" checked={clock} onChange={() => setLevel('clock')} /><strong>The clock</strong><small>How long a chain can you build?</small></label>
            </fieldset>
          )}
          {!solo && names.length < MAX_PLAYERS && (
            <button type="button" className="add-player" onClick={() => { setChecked(false); setNames((all) => [...all, NOBODY]) }}><Plus size={22} /> Add player {names.length + 1}</button>
          )}
        </div>
        <CategoryPicker value={category} onChange={setCategory} disabled={busy} />
        {clock
          ? <section className="settings" aria-label="Against the clock"><h2>Against the clock</h2><TogetherNote category={category} size={1} /></section>
          : <SettingsPanel value={settings} onChange={setSettings} solo={solo} />}
        {error && <p className="field-error" role="alert">{error}</p>}
        <button type="submit" className="button primary big" disabled={busy}>{busy ? (category === SURPRISE ? 'Loading…' : `Loading ${CATEGORY_INFO[category].many}…`) : 'Start game'}</button>
        <OfflineNote />
      </form>
    </main>
  )
}
