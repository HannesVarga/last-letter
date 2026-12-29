import { useId } from 'react'
import { CHAOS, CHAOS_INFO, CHOICES, CLASSIC, settingsSummary, type ChaosId, type Settings } from '../../../shared/settings.ts'
import { CHAOS_ICONS, Check } from './Icons.tsx'

interface RowProps<T> {
  label: string
  hint: string
  value: T
  options: readonly { value: T; text: string }[]
  onChange: (value: T) => void
}

/** One setting as a row of buttons, built on radio inputs so arrow keys work. */
function Row<T extends number | boolean>({ label, hint, value, options, onChange }: RowProps<T>) {
  const id = useId()
  return (
    <div className="setting" role="radiogroup" aria-labelledby={id} aria-describedby={`${id}-hint`}>
      <div><strong id={id}>{label}</strong><small id={`${id}-hint`}>{hint}</small></div>
      <div className="segments">
        {options.map((o) => (
          <label key={String(o.value)} className={o.value === value ? 'on' : ''}>
            <input type="radio" name={id} checked={o.value === value} onChange={() => onChange(o.value)} />{o.text}
          </label>
        ))}
      </div>
    </div>
  )
}

const times = CHOICES.time.map((value) => ({ value, text: value ? `${value} s` : 'Off' }))
const lives = CHOICES.lives.map((value) => ({ value, text: String(value) }))
const helps = CHOICES.helps.map((value) => ({ value, text: value ? String(value) : 'None' }))
const chaos = CHOICES.chaos.map((value) => ({ value, text: ['Off', 'Every round', '2 rounds', '3 rounds'][value] }))
const prove = [{ value: true, text: 'Vote' }, { value: false, text: 'Don’t count' }]

const isClassic = (s: Settings) => JSON.stringify(s) === JSON.stringify(CLASSIC)

export function SettingsPanel({ value, onChange }: { value: Settings; onChange: (s: Settings) => void }) {
  const set = (change: Partial<Settings>) => onChange({ ...value, ...change })
  const toggle = (id: ChaosId) => {
    const wheel = CHAOS.filter((c) => (c === id) !== value.wheel.includes(c))
    if (wheel.length) set({ wheel })
  }
  return (
    <section className="settings" aria-label="Game settings">
      <header>
        <h2>Game settings</h2>
        {!isClassic(value) && <button type="button" className="link" onClick={() => onChange(CLASSIC)}>Back to classic rules</button>}
      </header>
      <Row label="Time per answer" hint={value.time ? (value.lives > 1 ? 'Too slow costs a life' : 'Too slow and you’re out') : 'Only three misses start a timer'} value={value.time} options={times} onChange={(time) => set({ time })} />
      <Row label="Chaos wheel" hint={value.chaos ? 'Spins at the start, then again and again' : 'Spins up a new special rule'} value={value.chaos} options={chaos} onChange={(n) => set({ chaos: n })} />
      {value.chaos > 0 && (
        <details className="modes-list">
          <summary>Modes on the wheel <b className="count">{value.wheel.length}</b></summary>
          <ul>
            {CHAOS.map((id) => {
              const Icon = CHAOS_ICONS[id]
              const on = value.wheel.includes(id)
              return (
                <li key={id}>
                  <button type="button" className={`mode-toggle ${on ? 'on' : ''}`} aria-pressed={on} disabled={on && value.wheel.length === 1} onClick={() => toggle(id)}>
                    <Icon size={24} /><span><strong>{CHAOS_INFO[id].name}</strong><small>{CHAOS_INFO[id].blurb}</small></span><i aria-hidden="true">{on && <Check size={16} />}</i>
                  </button>
                </li>
              )
            })}
          </ul>
        </details>
      )}
      <Row label="Lives" hint={value.lives > 1 ? 'Running out of time costs one' : 'One mistake and you’re out'} value={value.lives} options={lives} onChange={(n) => set({ lives: n })} />
      <Row label="Skips and random letters" hint="How many of each per player" value={value.helps} options={helps} onChange={(n) => set({ helps: n })} />
      <Row label="Unknown answers" hint={value.prove ? 'Back them up and the others decide' : 'Only answers in our database'} value={value.prove} options={prove} onChange={(on) => set({ prove: on })} />
    </section>
  )
}

/** For players who can see the settings but not change them. */
export function SettingsTags({ value }: { value: Settings }) {
  return <ul className="tags" aria-label="Game settings">{settingsSummary(value).map((text) => <li key={text}>{text}</li>)}</ul>
}
