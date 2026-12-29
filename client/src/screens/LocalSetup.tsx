import { useCallback, useEffect, useState } from 'react'
import { CATEGORY_INFO } from '../../../shared/categories.ts'
import { MAX_PLAYERS, MIN_PLAYERS, type Seat } from '../../../shared/engine.ts'
import type { Category } from '../../../shared/pack.ts'
import { cleanSettings, type Settings } from '../../../shared/settings.ts'
import { offlineState, saveAll, type OfflineState } from '../lib/packs.ts'
import { load, save } from '../lib/store.ts'
import type { LocalSetupChoice } from '../lib/useLocalGame.ts'
import { Avatar } from '../ui/Avatars.tsx'
import { CategoryPicker } from '../ui/bits.tsx'
import { Back, Check, Download, Plus } from '../ui/Icons.tsx'
import { SettingsPanel } from '../ui/Settings.tsx'
import { NameField, nameOf, type NameValue } from '../ui/NameField.tsx'

function OfflineNote() {
  const [state, setState] = useState<OfflineState | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  const refresh = useCallback(() => { void offlineState().then(setState) }, [])
  useEffect(refresh, [refresh])
  if (!state) return null
  if (state.saved === state.total) return <p className="offline-note"><Check size={18} /> All categories are saved, so this mode works offline.</p>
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

export function LocalSetup({ onBack, onStart }: { onBack: () => void; onStart: (setup: LocalSetupChoice) => Promise<void> }) {
  const [names, setNames] = useState<NameValue[]>(() => load('local-names', [NOBODY, NOBODY]))
  const [category, setCategory] = useState<Category>(() => load('category', 'footballers'))
  const [settings, setSettings] = useState<Settings>(() => cleanSettings(load('settings', null)))
  const [checked, setChecked] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const chosen = names.map((n, i) => nameOf(n, `Guest ${i + 1}`))
  const change = (i: number, value: NameValue) => setNames((all) => all.map((n, at) => (at === i ? value : n)))

  const start = async () => {
    setChecked(true)
    const ready = chosen.filter((n) => n !== null)
    if (ready.length < names.length) return
    save('local-names', names)
    save('category', category)
    save('settings', settings)
    setBusy(true)
    setError(null)
    try {
      await onStart({ category, names: distinct(ready), settings })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not start the game.')
      setBusy(false)
    }
  }

  return (
    <main className="setup">
      <button type="button" className="link" onClick={onBack}><Back size={18} /> Main menu</button>
      <h1>Same screen</h1>
      <form className="panel setup-panel" onSubmit={(e) => { e.preventDefault(); void start() }}>
        <div className="setup-players">
          {names.map((name, i) => (
            <div key={i} className="setup-player">
              <Avatar seat={i as Seat} />
              <NameField
                id={`p${i + 1}`} label={`Player ${i + 1}${i === 0 ? ' (starts)' : ''}`} value={name} error={checked && !chosen[i]} onChange={(v) => change(i, v)}
                onRemove={i >= MIN_PLAYERS ? () => setNames((all) => all.filter((_, at) => at !== i)) : undefined}
              />
            </div>
          ))}
          {names.length < MAX_PLAYERS && (
            <button type="button" className="add-player" onClick={() => { setChecked(false); setNames((all) => [...all, NOBODY]) }}><Plus size={22} /> Add player {names.length + 1}</button>
          )}
        </div>
        <CategoryPicker value={category} onChange={setCategory} disabled={busy} />
        <SettingsPanel value={settings} onChange={setSettings} />
        {error && <p className="field-error" role="alert">{error}</p>}
        <button type="submit" className="button primary big" disabled={busy}>{busy ? `Loading ${CATEGORY_INFO[category].many}…` : 'Start game'}</button>
        <OfflineNote />
      </form>
    </main>
  )
}
