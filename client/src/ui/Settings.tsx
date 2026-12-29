import { useId } from 'react'
import { TogetherNote } from '../screens/Together.tsx'
import { CHAOS, CHAOS_INFO, CHOICES, detoursFor, isMedley, PRESETS, sameSettings, settingsSummary, type ChaosId, type Settings } from '../../../shared/settings.ts'
import { CATEGORY_INFO } from '../../../shared/categories.ts'
import { CATEGORIES, type Category } from '../../../shared/pack.ts'
import { CATEGORY_ICONS, CHAOS_ICONS, Check } from './Icons.tsx'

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

const match = [{ value: 0, text: '1 game' }, ...CHOICES.match.map((value) => ({ value, text: `${value} wins` }))]

const speedup = [{ value: false, text: 'Steady' }, { value: true, text: 'Getting faster' }]
const trust = [{ value: true, text: 'Trust me' }, { value: false, text: 'Don’t count' }]

/** A few ready-made games in one tap, and every detail behind them. */
export function SettingsPanel({ value, onChange, solo = false }: { value: Settings; onChange: (s: Settings) => void; solo?: boolean }) {
  const name = useId()
  const set = (change: Partial<Settings>) => onChange({ ...value, ...change })
  const toggle = (id: ChaosId) => {
    const wheel = CHAOS.filter((c) => (c === id) !== value.wheel.includes(c))
    if (wheel.length) set({ wheel })
  }
  // How many games it takes says nothing about the rules, so it goes with every preset.
  const game = { ...value, match: undefined }
  const mix = detoursFor(value)
  const toggleMix = (id: Category) => {
    const next = CATEGORIES.filter((c) => (c === id) !== mix.includes(c))
    if (next.length > 1) set({ mix: next })
  }
  return (
    <section className="settings" aria-label="Game settings">
      <fieldset className="presets">
        <legend>Game settings</legend>
        {PRESETS.filter((p) => !solo || !p.settings.together).map((p) => {
          const on = sameSettings(p.settings, game)
          return <label key={p.id} className={on ? 'on' : ''}><input type="radio" name={name} checked={on} onChange={() => onChange(p.settings.together ? p.settings : { ...p.settings, match: value.match })} /><strong>{p.name}</strong><small>{p.blurb}</small></label>
        })}
      </fieldset>
      {!PRESETS.some((p) => sameSettings(p.settings, game)) && <SettingsTags value={value} />}
      {!value.together && <Row label="Match" hint={value.match ? `First to win ${value.match} games` : 'Every game stands on its own'} value={value.match ?? 0} options={match} onChange={(n) => set({ match: n || undefined })} />}
      {isMedley(value) && (
        <details className="modes-list mix">
          <summary>Categories in the medley <b className="count">{mix.length}</b></summary>
          <p>The category you pick always joins in.</p>
          <ul>
            {CATEGORIES.map((id) => {
              const Icon = CATEGORY_ICONS[id]
              const on = mix.includes(id)
              return (
                <li key={id}>
                  <button type="button" className={`mode-toggle ${on ? 'on' : ''}`} aria-pressed={on} disabled={on && mix.length === 2} onClick={() => toggleMix(id)}>
                    <Icon size={24} /><span><strong>{CATEGORY_INFO[id].label}</strong></span><i aria-hidden="true">{on && <Check size={16} />}</i>
                  </button>
                </li>
              )
            })}
          </ul>
        </details>
      )}
      {value.together ? <TogetherNote /> : <details className="fine-tune">
        <summary>Change the details</summary>
        <div>
      <Row label="Time per answer" hint={value.time ? (value.lives > 1 ? 'Too slow costs a life' : 'Too slow and you’re out') : 'Only three misses start a timer'} value={value.time} options={times} onChange={(time) => set({ time })} />
      {value.time > 0 && <Row label="Clock" hint={value.speedup ? 'A tenth less after every five answers' : 'The same time for every answer'} value={value.speedup} options={speedup} onChange={(on) => set({ speedup: on })} />}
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
      <Row label="Unknown answers" hint={!value.prove ? 'Only answers in our database' : solo ? 'You decide whether they count' : 'Prove them and the others decide'} value={value.prove} options={solo ? trust : prove} onChange={(on) => set({ prove: on })} />
        </div>
      </details>}
    </section>
  )
}

/** For players who can see the settings but not change them. */
export function SettingsTags({ value }: { value: Settings }) {
  return <ul className="tags" aria-label="Game settings">{settingsSummary(value).map((text) => <li key={text}>{text}</li>)}</ul>
}
