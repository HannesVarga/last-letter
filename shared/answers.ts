import { KeyTable } from './keytable.ts'
import type { Category, Meta, Pack, PackEntry } from './pack.ts'
import { MISFITS } from './misfits.ts'
import { firstLetter, fold, isLatin, keyOf, tidy, umlautKeyOf } from './normalize.ts'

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

/** People at least this well known can be played by surname alone. The artists list has bands in it, so theirs are written by hand. */
const SURNAME_FAME: Partial<Record<Category, number>> = { footballers: 18, actors: 30 }
/** Where a leading "The" can be left out. */
const WITH_ARTICLE: ReadonlySet<Category> = new Set<Category>(['movies', 'artists', 'games', 'brands'])
const PARTICLES = new Set(['van', 'von', 'de', 'der', 'den', 'del', 'della', 'di', 'da', 'dos', 'das', 'do', 'la', 'le', 'el', 'al', 'ter', 'ten', 'mac', 'mc', 'ben', 'bin', 'st', 'saint'])
const SUFFIXES = new Set(['jr', 'junior', 'filho', 'neto', 'sr', 'senior', 'ii', 'iii', 'iv'])

export function surnameOf(name: string): string | null {
  const words = name.split(' ')
  // "Meghan, Duchess of Sussex", "50 Cent" and "Cardi B" have no surname to go by.
  if (words.length < 2 || /,|^\d| .$/.test(name)) return null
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

/**
 * Fame is the number of Wikipedia editions, or monthly listeners for artists.
 * `familiar` is about the 5,000th best-known answer and `rare` the 20,000th.
 * In the small categories everything is familiar.
 */
const FAME: Record<Category, { familiar: number; rare: number }> = {
  footballers: { familiar: 33, rare: 18 },
  actors: { familiar: 35, rare: 17 },
  movies: { familiar: 30, rare: 14 },
  countries: { familiar: 0, rare: 0 },
  capitals: { familiar: 0, rare: 0 },
  artists: { familiar: 3_300_000, rare: 700_000 },
  games: { familiar: 15, rare: 8 },
  brands: { familiar: 25, rare: 16 },
  animals: { familiar: 40, rare: 35 },
  cities: { familiar: 60, rare: 50 },
}
/** Short words are one letter away from something too easily, unless that something is famous. */
const LONG_ENOUGH = 7

const ALPHABET = 'abcdefghijklmnopqrstuvwxyz'
/** Table size, number of keys, and one count per letter. */
const HEADER = 2 + ALPHABET.length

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
  private readonly entries: Pack['entries']
  private readonly index: KeyTable
  /** Entries by first letter, best known first. */
  private readonly byLetter: Map<string, ArrayLike<number>>

  /** Filled by `known`, best known first. */
  private famous: Answer[] = []

  /** Indexing a large pack takes a while, so servers pass an index saved by `saveIndex` and browsers use `open`. */
  constructor(pack: Pack, saved?: Uint32Array | 'later') {
    this.category = pack.category
    this.built = pack.built
    this.entries = pack.entries
    if (saved && saved !== 'later') {
      const [capacity, count, ...sizes] = saved.subarray(0, HEADER)
      let at = HEADER
      const take = (length: number) => saved.subarray(at, (at += length))
      this.index = KeyTable.from([take(capacity), take(capacity), take(capacity)], count)
      this.byLetter = new Map()
      sizes.forEach((size, i) => { if (size) this.byLetter.set(ALPHABET[i].toUpperCase(), take(size)) })
      return
    }
    this.byLetter = new Map<string, number[]>()
    this.index = new KeyTable(pack.entries.length * 3)
    if (!saved) this.indexUpTo(0, this.size)
  }

  /** Indexes a pack in slices, so the page can go on drawing and reacting in between. */
  static async open(pack: Pack): Promise<AnswerBook> {
    const book = new AnswerBook(pack, 'later')
    for (let from = 0; from < book.size; from += SLICE) {
      if (from) await new Promise((resolve) => setTimeout(resolve))
      book.indexUpTo(from, Math.min(from + SLICE, book.size))
    }
    return book
  }

  private indexUpTo(from: number, to: number) {
    const byLetter = this.byLetter as Map<string, number[]>
    const surnames = SURNAME_FAME[this.category] ?? Infinity
    const articles = WITH_ARTICLE.has(this.category)
    for (let i = from; i < to; i++) {
      const e = this.entry(i)
      const [id, name, fame, aliases] = e
      this.add(name, i, 0)
      if (articles && /^the ./i.test(name)) this.add(name.slice(4), i, NO_ARTICLE)
      this.put(idKey(id), i * SLOTS + ID, i)
      if (aliases) aliases.forEach((a, n) => this.add(a, i, n + 1))
      if (fame >= surnames) {
        const surname = surnameOf(name)
        if (surname) this.add(surname, i, SURNAME)
      }
      if (!this.eligible(e)) continue
      const letter = firstLetter(name)
      if (!letter) continue
      const list = byLetter.get(letter)
      if (list) list.push(i)
      else byLetter.set(letter, [i])
    }
  }

  /** The finished index as plain numbers: table sizes, the tables, then entries by letter. */
  saveIndex(): Uint32Array {
    const lists = [...ALPHABET].map((l) => this.byLetter.get(l.toUpperCase()) ?? [])
    const tables = this.index.tables
    const parts: ArrayLike<number>[] = [[tables[0].length, this.index.size, ...lists.map((l) => l.length)], ...tables, ...lists]
    const saved = new Uint32Array(parts.reduce((sum, p) => sum + p.length, 0))
    let at = 0
    for (const p of parts) {
      saved.set(p, at)
      at += p.length
    }
    return saved
  }

  get size(): number {
    return this.entries.length
  }

  private entry(i: number): PackEntry {
    return this.entries.at(i)!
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
    const e = this.entry(Math.floor(ref / SLOTS))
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
    // Accents are optional, but whoever types them means them: Räka is a shrimp and Råka a rook.
    if (/[^\x20-\x7e]/.test(text)) {
      const typed = tidy(text).toLowerCase()
      const exact = (m: Match) => Number(tidy(m.text).toLowerCase() === typed)
      all.sort((a, b) => exact(b) - exact(a))
    }
    if (this.category !== 'movies') return all
    // Official titles beat translations, so an obscure film whose French title
    // happens to be the same does not clutter the picker. Better-known titles
    // stay in, so "Matrix" still offers The Matrix.
    const top = Math.max(-1, ...all.filter((m) => m.official).map((m) => m.answer.fame))
    return all.filter((m) => m.official || m.answer.fame > top)
  }

  /** How well known an answer is: Wikipedia editions, or monthly listeners for artists. */
  weigh({ fame, meta }: Pick<Answer, 'fame' | 'meta'>): number {
    return this.category === 'artists' ? (meta.ml ?? 0) : fame
  }

  /** Whether most players would never have thought of this answer. */
  isRare(answer: Answer): boolean {
    return this.weigh(answer) < FAME[this.category].rare
  }

  /** The best-known answers, leaving out people who are famous for something else. */
  known(count: number): Answer[] {
    if (this.famous.length >= count || (this.famous.length && this.entries.length <= this.famous.length * 2)) return this.famous.slice(0, count)
    const skip = MISFITS[this.category]
    const found: Answer[] = []
    // Packs are sorted by fame, which says little about how much an artist is played.
    const byPlays = this.category === 'artists'
    const end = Math.min(this.entries.length, byPlays ? ARTISTS_TO_COMPARE : Infinity)
    for (let i = 0; i < end && (byPlays || found.length < count); i++) {
      const e = this.entry(i)
      const [id, name, fame, , meta = {}] = e
      if (!this.eligible(e) || skip?.has(name) || !lettersOf(name)) continue
      found.push({ id, name, fame, meta })
    }
    if (byPlays) found.sort((a, b) => this.weigh(b) - this.weigh(a))
    this.famous = found
    return found.slice(0, count)
  }

  /** Letters with plenty of well-known answers, for a fair first move. */
  startLetters(special?: Special): string[] {
    const count = new Map<string, number>()
    for (const { name } of this.known(1_000)) {
      const word = lettersOf(name)
      if (special && !special.allows(word)) continue
      const letter = special?.backwards ? word.at(-1)! : word[0]
      count.set(letter, (count.get(letter) ?? 0) + 1)
    }
    return [...count].filter(([, n]) => n >= 3).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([letter]) => letter)
  }

  /** The best-known answers that could be played on a letter. */
  suggest(letter: string, blocked: (answer: Answer) => boolean, special: Special | undefined, count: number): Answer[] {
    const found = new Map<string, Answer>()
    const consider = (answer: Answer) => {
      const word = lettersOf(answer.name)
      if (word && (special?.backwards ? word.at(-1) : word[0]) === letter && (!special || special.allows(word)) && !blocked(answer)) found.set(answer.id, answer)
      return found.size >= count
    }
    if (this.known(1_500).some(consider) || special?.backwards) return [...found.values()]
    const list = this.byLetter.get(letter) ?? []
    for (let n = 0; n < Math.min(list.length, SEARCH); n++) {
      const [id, name, fame, , meta = {}] = this.entry(list[n])
      if (consider({ id, name, fame, meta })) break
    }
    return [...found.values()]
  }

  /**
   * The single clear answer one typing slip away that `fits`, or null. Short
   * words only match something familiar, because random ones often come close.
   */
  nearest(text: string, fits: (match: Match) => boolean = () => true): Match | null {
    const key = keyOf(text)
    if (key.length < 5) return null
    const best = new Map<string, Match>()
    for (const candidate of new Set(oneEditAway(key))) {
      const match = this.matches(candidate)[0]
      if (!match || !fits(match)) continue
      const same = best.get(match.answer.id)
      if (!same || match.score > same.score) best.set(match.answer.id, match)
    }
    const [top, second] = [...best.values()].sort((a, b) => b.score - a.score)
    if (!top || (key.length < LONG_ENOUGH && this.weigh(top.answer) < FAME[this.category].familiar)) return null
    return !second || top.score >= second.score * 3 ? top : null
  }

  /** Letters that still have a playable answer. */
  openLetters(blocked: (answer: Answer) => boolean, special?: Special): string[] {
    if (!special?.backwards) return [...this.byLetter.keys()].filter((l) => this.hasUnused(l, blocked, special)).sort()
    const found = new Set<string>()
    for (const list of this.byLetter.values()) this.search(list, blocked, special, (word) => { found.add(word.at(-1)!); return false })
    return [...found].sort()
  }

  hasUnused(letter: string, blocked: (answer: Answer) => boolean, special?: Special): boolean {
    if (special?.backwards) return [...this.byLetter.values()].some((list) => this.search(list, blocked, special, (word) => word.at(-1) === letter))
    const list = this.byLetter.get(letter) ?? []
    if (special) return this.search(list, blocked, special, () => true)
    return Array.prototype.some.call(list, (i: number) => {
      const [id, name, fame, , meta = {}] = this.entry(i)
      return !blocked({ id, name, fame, meta })
    })
  }

  /** Looks through the best-known entries of a list for one that a special rule allows. */
  private search(list: ArrayLike<number>, blocked: (answer: Answer) => boolean, special: Special, found: (word: string) => boolean): boolean {
    const end = Math.min(list.length, special.backwards ? SEARCH_BACKWARDS : SEARCH)
    for (let n = 0; n < end; n++) {
      const [id, name, fame, , meta = {}] = this.entry(list[n])
      const word = lettersOf(name)
      if (special.allows(word) && !blocked({ id, name, fame, meta }) && found(word)) return true
    }
    return false
  }

  get(id: string): Answer | null {
    const [ref] = this.index.get(idKey(id))
    if (ref === undefined) return null
    const [, name, fame, , meta = {}] = this.entry(Math.floor(ref / SLOTS))
    return { id, name, fame, meta }
  }
}

/** Few enough entries to index between two frames on most devices. */
const SLICE = 4_000

export const MIN_LISTENERS = 50_000
/** Nobody outside the best-known ones has the most listeners, so the rest need not be looked at. */
const ARTISTS_TO_COMPARE = 12_000

/** What a chaos mode asks of answers, when looking for letters that can still be played. */
export interface Special {
  /** Answers end with the letter instead of starting with it. */
  backwards: boolean
  allows: (word: string) => boolean
}
/**
 * How many entries per letter that search looks at. The best-known ones come
 * first, so a letter that fails has nothing left that players would know.
 */
const SEARCH = 3_000
const SEARCH_BACKWARDS = 300

/** Only the letters, in capitals: "CR7" becomes "CR" and "Kanté" becomes "KANTE". */
export function lettersOf(text: string): string {
  return fold(text).replace(/[^a-z]+/g, '').toUpperCase()
}

/**
 * The letters an accepted answer chains with. Titles in other scripts, such as
 * 오징어 게임, use the answer's main name ("Squid Game") instead.
 */
export function chainWord(match: Pick<Match, 'text' | 'answer'>): string {
  return (isLatin(match.text) && lettersOf(match.text)) || lettersOf(match.answer.name)
}
