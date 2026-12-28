import { cleanName } from '../../../shared/protocol.ts'

export interface NameValue {
  text: string
  guest: boolean
}

/** The name to play under, or null when the player has not decided yet. */
export const nameOf = (v: NameValue, guestName: string): string | null => (v.guest ? guestName : cleanName(v.text) || null)

export function NameField({ id, label, value, onChange, error }: { id: string; label: string; value: NameValue; onChange: (v: NameValue) => void; error?: boolean }) {
  return (
    <div className="name-field">
      <label htmlFor={id}>{label}</label>
      <div className="name-row">
        <input
          id={id} className="input" value={value.guest ? '' : value.text} disabled={value.guest} maxLength={18} autoComplete="off" spellCheck={false}
          placeholder={value.guest ? 'Playing as guest' : 'Your name'} aria-invalid={error} aria-describedby={error ? `${id}-error` : undefined}
          onChange={(e) => onChange({ ...value, text: e.target.value })}
        />
        <button type="button" className={`chip ${value.guest ? 'on' : ''}`} aria-pressed={value.guest} onClick={() => onChange({ ...value, guest: !value.guest })}>Play as guest</button>
      </div>
      {error && <p id={`${id}-error`} className="field-error">Type a name or choose Play as guest.</p>}
    </div>
  )
}
