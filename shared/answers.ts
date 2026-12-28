import { KeyTable } from './keytable.ts'
import type { Category, Meta, Pack, PackEntry } from './pack.ts'
import { firstLetter, fold, isLatin, keyOf, umlautKeyOf } from './normalize.ts'

export interface Answer {
  id: string
  name: string
  fame: number
  meta: Meta
}

export interface Match {
  answer: Answer
  /** The accepted spelling of what the player typed, e.g. "Kanté". */
  text: string
  score: number
  /** Matched an official title or main name rather than an alias. */
  official: boolean
}

// A key maps to "refs": the entry's index and which of its names matched.
const SLOTS = 64
const SURNAME = 63
const NO_ARTICLE = 62
const ID = 61
/** Ids share the index; no typed answer can contain this character. */
const idKey = (id: string) => `#${id}`

/** Players at least this well known can be played by surname alone. */
const SURNAME_FAME = 18
const PARTICLES = new Set(['van', 'von', 'de', 'der', 'den', 'del', 'della', 'di', 'da', 'dos', 'das', 'do', 'la', 'le', 'el', 'al', 'ter', 'ten', 'mac', 'mc', 'ben', 'bin', 'st', 'saint'])
const SUFFIXES = new Set(['jr', 'junior', 'filho', 'neto', 'sr', 'senior', 'ii', 'iii', 'iv'])

export function surnameOf(name: string): string | null {
  const words = name.split(' ')
  if (words.length < 2) return null
  if (SUFFIXES.has(fold(words.at(-1)!).replace(/\W/g, ''))) return null
  let start = words.length - 1
  while (start > 1 && PARTICLES.has(fold(words[start - 1]))) start--
  return words.slice(start).join(' ')
}

/**
 * A main name outranks a surname or nickname, up to a point: "Ronaldo" is the
 * Brazilian striker, but "Müller" is Thomas rather than the lesser-known Müller.
 */
const OFFICIAL_WEIGHT = 1.8

const ALPHABET = 'abcdefghijklmnopqrstuvwxyz'

/** Every key one typing slip away: missing, extra, wrong or swapped letters. */
export function* oneEditAway(key: string): Generator<string> {
  for (let i = 0; i <= key.length; i++) {
    const head = key.slice(0, i)
    const tail = key.slice(i)
    for (const c of ALPHABET) {
      yield head + c + tail
      if (tail && tail[0] !== c) yield head + c + tail.slice(1)
    }
    if (tail) yield head + tail.slice(1)
    if (tail.length > 1 && tail[0] !== tail[1]) yield head + tail[1] + tail[0] + tail.slice(2)
  }
}

export class AnswerBook {
  readonly category: Category
  readonly built: string
  private readonly entries: PackEntry[]
  private readonly index: KeyTable
  private readonly byLetter = new Map<string, number[]>()

  constructor(pack: Pack) {
    this.category = pack.category
    this.built = pack.built
    this.entries = pack.entries
    this.index = new KeyTable(pack.entries.length * 3)
    const surnames = this.category === 'footballers'
    const articles = this.category === 'movies' || this.category === 'songs' || this.category === 'artists'
    this.entries.forEach((e, i) => {
      const [id, name, fame, aliases] = e
      this.put(idKey(id), i * SLOTS + ID, i)
      this.add(name, i, 0)
      if (aliases) aliases.forEach((a, n) => this.add(a, i, n + 1))
      if (surnames && fame >= SURNAME_FAME) {
        const surname = surnameOf(name)
        if (surname) this.add(surname, i, SURNAME)
      }
      if (articles && /^the ./i.test(name)) this.add(name.slice(4), i, NO_ARTICLE)
      if (!this.eligible(e)) return
      const letter = firstLetter(name)
      if (!letter) return
      const list = this.byLetter.get(letter)
      if (list) list.push(i)
      else this.byLetter.set(letter, [i])
    })
  }

  get size(): number {
    return this.entries.length
  }

  private add(text: string, entry: number, slot: number) {
    this.put(keyOf(text), entry * SLOTS + slot, entry)
    const alternative = umlautKeyOf(text)
    if (alternative) this.put(alternative, entry * SLOTS + slot, entry)
  }

  private put(key: string, ref: number, entry: number) {
    if (!key) return
    this.index.add(key, ref, (existing) => Math.floor(existing / SLOTS) === entry)
  }

  /** Music artists count only with a known monthly-listener figure. */
  private eligible(e: PackEntry): boolean {
    return this.category !== 'artists' || (e[4]?.ml ?? 0) >= MIN_LISTENERS
  }

  private toMatch(ref: number): Match {
    const e = this.entries[Math.floor(ref / SLOTS)]
    const slot = ref % SLOTS
    const [id, name, fame, aliases, meta = {}] = e
    let text = name
    if (slot === SURNAME) text = surnameOf(name)!
    else if (slot === NO_ARTICLE) text = name.slice(4)
    else if (slot > 0) text = (aliases as string[])[slot - 1]
    const official = slot <= (meta.t ?? 0)
    const weight = this.category === 'artists' ? (meta.ml ?? 0) + fame : fame
    return { answer: { id, name, fame, meta }, text, official, score: (weight + 1) * (official ? OFFICIAL_WEIGHT : 1) }
  }

  private matches(key: string): Match[] {
    return this.index.get(key).map((r) => this.toMatch(r)).sort((a, b) => b.score - a.score)
  }

  /** Everything the typed text could mean, best known first. */
  lookup(text: string): Match[] {
    const all = this.matches(keyOf(text))
    if (this.category !== 'movies' && this.category !== 'songs') return all
    // Official titles beat translations, so an obscure film whose French title
    // happens to be the same does not clutter the picker. Better-known titles
    // stay in, so "Matrix" still offers The Matrix.
    const top = Math.max(-1, ...all.filter((m) => m.official).map((m) => m.answer.fame))
    return all.filter((m) => m.official || m.answer.fame > top)
  }

  /** The single clear answer one typing slip away, or null. */
  nearest(text: string, letter: string | null): Match | null {
    const key = keyOf(text)
    if (key.length < 5) return null
    const best = new Map<string, Match>()
    for (const candidate of new Set(oneEditAway(key))) {
      const match = this.matches(candidate)[0]
      if (!match || (letter && chainLetters(match).first !== letter)) continue
      const same = best.get(match.answer.id)
      if (!same || match.score > same.score) best.set(match.answer.id, match)
    }
    const [top, second] = [...best.values()].sort((a, b) => b.score - a.score)
    if (!top) return null
    return !second || top.score >= second.score * 3 ? top : null
  }

  /** Letters that still have a playable answer. */
  openLetters(blocked: (answer: Answer) => boolean): string[] {
    return [...this.byLetter.keys()].filter((l) => this.hasUnused(l, blocked)).sort()
  }

  hasUnused(letter: string, blocked: (answer: Answer) => boolean): boolean {
    return (this.byLetter.get(letter) ?? []).some((i) => {
      const [id, name, fame, , meta = {}] = this.entries[i]
      return !blocked({ id, name, fame, meta })
    })
  }

  get(id: string): Answer | null {
    const [ref] = this.index.get(idKey(id))
    if (ref === undefined) return null
    const i = Math.floor(ref / SLOTS)
    const [, name, fame, , meta = {}] = this.entries[i]
    return { id, name, fame, meta }
  }
}

export const MIN_LISTENERS = 50_000

/**
 * The letters an accepted answer chains with. Titles in other scripts, such as
 * 오징어 게임, use the answer's main name ("Squid Game") instead.
 */
export function chainLetters(match: Pick<Match, 'text' | 'answer'>): { first: string | null; last: string | null } {
  const text = isLatin(match.text) && firstLetter(match.text) ? match.text : match.answer.name
  const letters = fold(text).match(/[a-z]/g)
  return { first: letters?.[0].toUpperCase() ?? null, last: letters?.at(-1)!.toUpperCase() ?? null }
}
