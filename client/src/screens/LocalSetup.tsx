import { useCallback, useEffect, useState } from 'react'
import { CATEGORY_INFO } from '../../../shared/categories.ts'
import type { Category } from '../../../shared/pack.ts'
import { offlineState, saveAll, type OfflineState } from '../lib/packs.ts'
import { load, save } from '../lib/store.ts'
import { Avatar } from '../ui/Avatars.tsx'
import { CategoryPicker } from '../ui/bits.tsx'
import { Back, Check, Download } from '../ui/Icons.tsx'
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

export function LocalSetup({ onBack, onStart }: { onBack: () => void; onStart: (category: Category, names: [string, string]) => Promise<void> }) {
  const [names, setNames] = useState<[NameValue, NameValue]>(() => load('local-names', [{ text: '', guest: false }, { text: '', guest: false }]))
  const [category, setCategory] = useState<Category>(() => load('category', 'footballers'))
  const [checked, setChecked] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const first = nameOf(names[0], 'Guest 1')
  const second = nameOf(names[1], 'Guest 2')

  const start = async () => {
    setChecked(true)
    if (!first || !second) return
    save('local-names', names)
    save('category', category)
    setBusy(true)
    setError(null)
    try {
      await onStart(category, [first, first === second ? `${second.slice(0, 16)} 2` : second])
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
          <div className="setup-player"><Avatar seat={0} /><NameField id="p1" label="Player 1 (starts)" value={names[0]} error={checked && !first} onChange={(v) => setNames([v, names[1]])} /></div>
          <div className="setup-player"><Avatar seat={1} /><NameField id="p2" label="Player 2" value={names[1]} error={checked && !second} onChange={(v) => setNames([names[0], v])} /></div>
        </div>
        <CategoryPicker value={category} onChange={setCategory} disabled={busy} />
        {error && <p className="field-error" role="alert">{error}</p>}
        <button type="submit" className="button primary big" disabled={busy}>{busy ? `Loading ${CATEGORY_INFO[category].many}…` : 'Start game'}</button>
        <OfflineNote />
      </form>
    </main>
  )
}
