import { KeyTable } from './keytable.ts'
import type { Category, Meta, Pack, PackEntry } from './pack.ts'
import { MISFITS } from './misfits.ts'
import { firstLetter, fold, isLatin, keyOf, umlautKeyOf } from './normalize.ts'
import { SongList } from './songlist.ts'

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
const SHORT = 60
/** Ids share the index; no typed answer can contain this character. */
const idKey = (id: string) => `#${id}`

/** "Swimming Pools (Drank)" can also be played as "Swimming Pools", and "Weird Fishes/Arpeggi" as "Weird Fishes". */
function shortTitle(name: string): string | null {
  if (!/[([/]/.test(name)) return null
  const short = name.replace(/\s*[([][^)\]]*[)\]]\s*/g, ' ').replace(/^(\S+ [^/]*?)\s*\/.*$/, '$1').trim()
  return short && short !== name ? short : null
}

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
  songs: { familiar: 14, rare: 6 },
  artists: { familiar: 3_300_000, rare: 700_000 },
}
/** Short words are one letter away from something too easily, unless that something is famous. */
const LONG_ENOUGH = 7

/** Hides versions of a song that are far less known than the best-known one. */
const SONG_CONTRAST = 4
/** Typing "ghost town" means Kanye West's "Ghost Town" before Madonna's "Ghosttown". */
const EXACT_WEIGHT = 2
const words = (text: string) => fold(text).replace(/[^\p{L}\p{N}\s]+/gu, '').trim()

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
  private readonly songs: SongList
  private readonly index: KeyTable
  /** Entries by first letter, best known first. */
  private readonly byLetter: Map<string, ArrayLike<number>>

  /** Filled by `known`, best known first. */
  private famous: Answer[] = []

  /** Indexing a large pack takes a while, so servers pass an index saved by `saveIndex`. */
  constructor(pack: Pack, saved?: Uint32Array) {
    this.category = pack.category
    this.built = pack.built
    this.entries = pack.entries
    this.songs = new SongList(pack.songs ?? [])
    if (saved) {
      const [capacity, count, ...sizes] = saved.subarray(0, HEADER)
      let at = HEADER
      const take = (length: number) => saved.subarray(at, (at += length))
      this.index = KeyTable.from([take(capacity), take(capacity), take(capacity)], count)
      this.byLetter = new Map()
      sizes.forEach((size, i) => { if (size) this.byLetter.set(ALPHABET[i].toUpperCase(), take(size)) })
      return
    }
    const byLetter = new Map<string, number[]>()
    this.byLetter = byLetter
    this.index = new KeyTable(pack.entries.length * 3 + this.songs.length)
    const surnames = this.category === 'footballers'
    const articles = this.category === 'movies' || this.category === 'songs' || this.category === 'artists'
    for (let i = 0; i < this.size; i++) {
      const e = i < this.entries.length ? this.entries.at(i)! : null
      const name = e ? e[1] : this.songs.title(i - this.entries.length)
      this.add(name, i, 0)
      if (articles && /^the ./i.test(name)) this.add(name.slice(4), i, NO_ARTICLE)
      const short = this.category === 'songs' && shortTitle(name)
      if (short) this.add(short, i, SHORT)
      if (e) {
        const [id, , fame, aliases] = e
        this.put(idKey(id), i * SLOTS + ID, i)
        if (aliases) aliases.forEach((a, n) => this.add(a, i, n + 1))
        if (surnames && fame >= SURNAME_FAME) {
          const surname = surnameOf(name)
          if (surname) this.add(surname, i, SURNAME)
        }
      }
      if (e && !this.eligible(e)) continue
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
    return this.entries.length + this.songs.length
  }

  private entry(i: number): PackEntry {
    return i < this.entries.length ? this.entries.at(i)! : this.songs.at(i - this.entries.length)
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
    else if (slot === SHORT) text = shortTitle(name)!
    else if (slot > 0) text = (aliases as string[])[slot - 1]
    const official = slot <= (meta.t ?? 0) || slot === SHORT
    const weight = this.category === 'artists' ? (meta.ml ?? 0) + fame : fame
    return { answer: { id, name, fame, meta }, text, official, score: (weight + 1) * (official ? OFFICIAL_WEIGHT : 1) }
  }

  private matches(key: string): Match[] {
    return this.index.get(key).map((r) => this.toMatch(r)).sort((a, b) => b.score - a.score)
  }

  /** Everything the typed text could mean, best known first. */
  lookup(text: string): Match[] {
    let all = this.matches(keyOf(text))
    if (this.category !== 'movies' && this.category !== 'songs') return all
    if (this.category === 'songs') {
      // Hundreds of songs are called "Home", and "Bohemian Rhapsody" has many covers.
      const artists = new Set<string>()
      const typed = words(text)
      all = all.map((m) => (words(m.answer.name) === typed ? { ...m, score: m.score * EXACT_WEIGHT } : m)).sort((a, b) => b.score - a.score)
      all = all.filter(({ score, answer: { meta } }) => {
        const by = keyOf(meta.by ?? '')
        return score * SONG_CONTRAST >= all[0].score && !artists.has(by) && artists.add(by)
      })
    }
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

  /** The best-known answers, leaving out anthems and people who are famous for something else. */
  known(count: number): Answer[] {
    if (this.famous.length >= count || (this.famous.length && this.entries.length <= this.famous.length * 2)) return this.famous.slice(0, count)
    const skip = MISFITS[this.category]
    const found: Answer[] = []
    // Packs are sorted by fame, which says little about how much an artist is played.
    const byPlays = this.category === 'artists'
    // Anthems have more Wikipedia articles than any hit, but nobody with an album.
    const singers = this.category === 'songs' && this.songs.length ? this.songs.artists() : null
    const isHit = ({ by = '', y = '' }: Meta) => !singers || (Number(y.slice(0, 4)) >= 1950 && (singers.has(by) || singers.has(by.split(/ & |, /)[0])))
    const end = Math.min(this.entries.length, byPlays ? ARTISTS_TO_COMPARE : Infinity)
    for (let i = 0; i < end && (byPlays || found.length < count); i++) {
      const e = this.entry(i)
      const [id, name, fame, , meta = {}] = e
      if (!this.eligible(e) || skip?.has(name) || !lettersOf(name) || !isHit(meta)) continue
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
    const song = ref === undefined ? this.songs.find(id) : -1
    if (ref === undefined && song < 0) return null
    const [, name, fame, , meta = {}] = ref === undefined ? this.songs.at(song) : this.entry(Math.floor(ref / SLOTS))
    return { id, name, fame, meta }
  }
}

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
