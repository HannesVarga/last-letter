import type { ChainEntry } from '../../../shared/engine.ts'
import { firstLetter, fold, isLatin } from '../../../shared/normalize.ts'
import { CATEGORIES, type Category } from '../../../shared/pack.ts'
import { CATEGORY_INFO } from '../../../shared/categories.ts'
import { CATEGORY_ICONS } from './Icons.tsx'

export function Logo({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" className="logo" onClick={onClick} aria-label="Last Letter, main menu">
      <span className="logo-tiles" aria-hidden="true"><i>A</i><i>Z</i></span>
      <span className="logo-text">Last Letter</span>
    </button>
  )
}

/** A name with its first and last chain letters picked out. `at` marks another letter than the last one. */
export function Linked({ text, first = false, last = true, at }: { text: string; first?: boolean; last?: boolean; at?: number }) {
  if (!isLatin(text)) return <>{text}</>
  const chars = [...text]
  const isLetter = (c: string) => /[a-z]/.test(fold(c))
  const a = first ? chars.findIndex(isLetter) : -1
  const upTo = (i: number) => fold(chars.slice(0, i + 1).join('')).replace(/[^a-z]/g, '').length
  const z = at !== undefined ? chars.findIndex((c, i) => isLetter(c) && upTo(i) > at) : last ? chars.findLastIndex(isLetter) : -1
  return <>{chars.map((c, i) => (i === z ? <mark key={i} className="hit out">{c}</mark> : i === a ? <mark key={i} className="hit in">{c}</mark> : c))}</>
}

export function CategoryPicker({ value, onChange, disabled }: { value: Category; onChange: (c: Category) => void; disabled?: boolean }) {
  return (
    <fieldset className="categories" disabled={disabled}>
      <legend>Category</legend>
      {CATEGORIES.map((c) => {
        const Icon = CATEGORY_ICONS[c]
        return (
          <label key={c} className={`category ${c === value ? 'on' : ''}`}>
            <input type="radio" name="category" value={c} checked={c === value} onChange={() => onChange(c)} />
            <Icon size={26} />
            <span><strong>{CATEGORY_INFO[c].label}</strong><small>{CATEGORY_INFO[c].blurb}</small></span>
          </label>
        )
      })}
    </fieldset>
  )
}

const KIND = { f: 'Film', s: 'Series' }
let regions: Intl.DisplayNames | null = null
export function regionName(code: string): string {
  try {
    regions ??= new Intl.DisplayNames(['en'], { type: 'region' })
    return regions.of(code) ?? code
  } catch {
    return code
  }
}

/** The line under an answer: performer, year, or what it is also called. */
export function detail(e: Pick<ChainEntry, 'by' | 'year' | 'kind' | 'aka' | 'corrected'>): string {
  return [e.aka, e.by, e.kind && KIND[e.kind], e.year].filter(Boolean).join(' · ')
}

/** "Ada", "Ada and Bo" or "Ada, Bo and Cy". */
export function listNames(names: string[]): string {
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : (names[0] ?? '')
}

export function initial(name: string): string {
  return firstLetter(name) ?? '?'
}
