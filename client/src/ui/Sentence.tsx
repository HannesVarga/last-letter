import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react'

/** A word in a sentence that can be changed. Tapping it shows what else it could be. */
export interface Slot {
  id: string
  /** The word itself. */
  text: string
  /** What it stands for, for people who cannot see that it is underlined. */
  what: string
  panel: (close: () => void) => ReactNode
}
export type Part = string | Slot | { node: ReactNode; key: string } | false | null | undefined

export interface Line {
  id: string
  small?: boolean
  parts: Part[]
}

/** Setting up a game reads like saying it out loud. */
export function Sentences({ lines, start = null, disabled = false }: { lines: Line[]; start?: string | null; disabled?: boolean }) {
  const [open, setOpen] = useState<string | null>(start)
  const panel = useRef<HTMLElement>(null)
  const moved = useRef(false)
  const slot = lines.flatMap((l) => l.parts).find((p): p is Slot => !!p && typeof p === 'object' && 'panel' in p && p.id === open)
  const close = () => {
    const id = open
    setOpen(null)
    requestAnimationFrame(() => document.getElementById(`slot-${id}`)?.focus({ preventScroll: true }))
  }
  useEffect(() => {
    if (moved.current && open) panel.current?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
    moved.current = true
  }, [open])
  return (
    <div className="sentences" onKeyDown={(e) => { if (e.key === 'Escape' && open) { e.stopPropagation(); close() } }}>
      {lines.map((line) => (
        <Fragment key={line.id}>
          <p className={line.small ? 'say say-small' : 'say'}>
            {line.parts.map((part, i) => {
              if (!part) return null
              if (typeof part === 'string') return <Fragment key={i}>{part}</Fragment>
              if ('node' in part) return <Fragment key={part.key}>{part.node}</Fragment>
              return (
                <button key={part.id} id={`slot-${part.id}`} type="button" className="slot" disabled={disabled} aria-expanded={open === part.id} aria-label={`${part.what}: ${part.text}`} onClick={() => setOpen(open === part.id ? null : part.id)}>{part.text}</button>
              )
            })}
          </p>
          {slot && line.parts.includes(slot) && <section ref={panel} className="options" aria-label={slot.what} key={slot.id}>{slot.panel(close)}</section>}
        </Fragment>
      ))}
    </div>
  )
}

export interface Option<T> {
  value: T
  text: string
  /** For options that need explaining. */
  about?: string
}

/** What a word could be instead: a row of words, or a list if they need explaining. */
export function Options<T extends string | number | boolean>({ value, options, onPick }: { value: T | null; options: readonly Option<T>[]; onPick: (value: T) => void }) {
  const listed = options.some((o) => o.about)
  return (
    <ul className={listed ? 'choices listed' : 'choices'}>
      {options.map((o) => (
        <li key={String(o.value)}>
          <button type="button" aria-pressed={o.value === value} onClick={() => onPick(o.value)}><strong>{o.text}</strong>{o.about && <small>{o.about}</small>}</button>
        </li>
      ))}
    </ul>
  )
}

/** Several of these can be on at once. */
export function Toggles<T extends string>({ on, options, least, onToggle, onDone, note }: { on: readonly T[]; options: readonly Option<T>[]; least: number; onToggle: (value: T) => void; onDone: () => void; note?: string }) {
  return (
    <>
      {note && <p className="note">{note}</p>}
      <ul className="choices listed toggles">
        {options.map((o) => {
          const active = on.includes(o.value)
          return <li key={o.value}><button type="button" aria-pressed={active} disabled={active && on.length === least} onClick={() => onToggle(o.value)}><strong>{o.text}</strong>{o.about && <small>{o.about}</small>}</button></li>
        })}
      </ul>
      <button type="button" className="block" onClick={onDone}>Done</button>
    </>
  )
}

/** A name, typed right where it stands. It is as wide as what is in it. */
export function NameWord({ id, label, value, placeholder, onChange, onRemove }: { id: string; label: string; value: string; placeholder: string; onChange: (text: string) => void; onRemove?: () => void }) {
  return (
    <span className="name-word">
      <span className="name-size" data-text={value || placeholder}>
        <input id={id} value={value} placeholder={placeholder} aria-label={label} maxLength={18} size={1} autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="done" onChange={(e) => onChange(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur() } }} />
      </span>
      {onRemove && <button type="button" className="name-remove" aria-label={`Remove ${label.toLowerCase()}`} title="Remove" onClick={onRemove}><i className="plus" /></button>}
    </span>
  )
}
