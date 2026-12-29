import { AnswerBook, chainWord, lettersOf, MIN_LISTENERS, type Answer, type Match, type Special } from './answers.ts'
import { CATEGORY_INFO } from './categories.ts'
import { isLatin, keyOf, sequelInfo, tidy } from './normalize.ts'
import { NUMBERED, type Category } from './pack.ts'
import { cleanSettings, isMedley, LENGTHS, type ChaosId, type Rule, type Settings } from './settings.ts'

export type Seat = 0 | 1 | 2 | 3
export const MIN_PLAYERS = 2
export const MAX_PLAYERS = 4
/** Someone in the room who is not in this game. */
export const WATCHING = 'watching'
/** Around one device, over the internet, or alone against the computer. */
export type Mode = 'local' | 'online' | 'solo'
export type Level = 'easy' | 'medium' | 'hard'
export type LoseReason = 'gave-up' | 'timeout' | 'left' | 'bomb'
export type ProposalKind = 'niche' | 'listeners'

export const COUNTDOWN_MS = 10_000
export const MISSES_BEFORE_TIMER = 3
/** Online, votes that never come count as accepted so nobody can stall the game. */
export const REVIEW_MS = 60_000
/** Online without a time limit, a turn still has to end some time. The clock only shows near the end. */
export const IDLE_MS = 120_000
export const IDLE_SHOWN_MS = 30_000
/** Around one device, the clock waits while the next player takes over. */
export const HANDOVER_MS = 2_000
/** To back up a letter in a game without a time limit. */
export const BACKUP_SECONDS = 20
/** With "getting faster", the clock loses a tenth after this many answers, down to a minimum. */
export const SPEEDUP_EVERY = 5
export const FASTEST_SECONDS = 5
/** Time to write down a proof while the clock waits, once per turn. */
export const PROOF_MS = 30_000
/** How long the chaos wheel turns, and how long its result stays up unless the player goes on. */
export const SPIN_MS = 3_800
export const READ_MS = 7_000
/** The hidden bomb goes off somewhere between these. */
export const BOMB_MS = [14_000, 45_000] as const
export const MAX_ANSWER_LENGTH = 100
/** On a shared clock: where it starts, a moment to get ready, and what a new letter costs. */
export const TOGETHER_MS = 60_000
export const READY_MS = 3_000
export const LETTER_COST_MS = 10_000

/** Seconds an answer adds to the shared clock. It gets less generous, so every chain ends some time. */
export function gainOf(answers: number, rare: boolean): number {
  return Math.max(2, 6 - Math.floor(answers / 10)) + (rare ? 3 : 0)
}

export interface ChainEntry {
  n: number
  id: string
  text: string
  /** The main name, when the player used another one. */
  aka?: string
  by?: string
  year?: string
  kind?: 'f' | 's'
  country?: string
  player: Seat
  /** The letter the chain goes on with. */
  last: string
  /** Where that letter is among the answer's letters, unless it is the last one. */
  at?: number
  /** Set for answers given during a detour. */
  category?: Category
  /** Thinking time, for answers that needed no review. */
  ms?: number
  /** Accepted by the other players rather than found in the database. */
  approved?: boolean
  /** What was typed, when a small typo was forgiven. */
  corrected?: string
  /** The letter that replaced `last`, when that had no answers left or nobody could answer it. `at` then marks this one. */
  rerolled?: string
  /** How well known it is, where that differs between answers. */
  fame?: number
  /** An answer most players would never have thought of. */
  rare?: boolean
  /** Seconds it added to the shared clock. */
  gain?: number
}

export interface PlayerState {
  name: string
  lives: number
  /** Skips and random letters left. */
  skips: number
  letters: number
  /** Set for the computer. */
  bot?: Level
  /** Set once the player is knocked out. First out of four finishes in place 4. */
  out: { place: number; reason: LoseReason } | null
}

export interface ProofInput {
  proof: string
  listeners?: number
  spotify?: string
}

export interface Notice {
  /** Increases with every notice, so the interface can replay animations. */
  n: number
  tone: 'good' | 'info' | 'warn' | 'bad'
  text: string
}

export interface Option {
  id: string
  title: string
  year?: string
  kind?: 'f' | 's'
  country?: string
}

export interface Attempt {
  text: string
  /** Set when we know the artist but not their monthly listeners. */
  artist?: { name: string; url: string }
}

export interface Proposal extends ProofInput {
  by: Seat
  text: string
  kind: ProposalKind
  /** Who has voted so far; how they voted stays secret. */
  voted: Seat[]
}

export interface Result {
  /** Null when everyone played together. */
  winner: Seat | null
  /** The last player to be knocked out, or whose turn it was when the shared clock ran out. */
  loser: Seat
  reason: LoseReason
  /** The answer the winner had to give on the loser's letter. */
  backed?: string
}

/** What a player could have said on the letter that ended their game. */
export interface Missed {
  seat: Seat
  letter: string
  answers: { id: string; text: string; by?: string }[]
}

export interface GameView {
  /** Identifies this game, so its result is saved once. */
  id: string
  category: Category
  /** The category asked for right now, which a detour can change. */
  current: Category
  mode: Mode
  settings: Settings
  /** Two to four, by seat; one when playing against the clock. */
  players: PlayerState[]
  turn: Seat
  letter: string | null
  chain: ChainEntry[]
  misses: number
  phase: 'spin' | 'play' | 'choose' | 'prove' | 'review' | 'over'
  /**
   * Milliseconds left when this view was made; paused during reviews. It can be
   * more than `total` while the device changes hands. `penalty` marks the timer
   * after three misses, `quiet` one that only shows once it is nearly over.
   */
  timer: { left: number; total: number; paused: boolean; penalty: boolean; quiet: boolean } | null
  /** Who is out if the player whose turn it is can answer their letter. */
  backup: { seat: Seat; reason: LoseReason } | null
  /** The chaos mode in force. */
  rule: Rule | null
  /** Answers already given this turn, which only "Double trouble" asks more than one of. */
  given: number
  /** Turns until the wheel spins again; null without a wheel, or while a bomb decides that. */
  untilSpin: number | null
  spin: { rule: Rule; wheel: ChaosId[]; left: number } | null
  reviewLeft: number | null
  attempt: Attempt | null
  /** Filled in only for the player who has to choose. */
  options: Option[]
  proposal: Proposal | null
  notice: Notice | null
  result: Result | null
  /** Shown after the game: to a loser their own, to everyone else the last loser's. */
  missed: Missed | null
}

export type Action =
  | { type: 'submit'; text: string }
  /** What is in the text field, so it still counts when time runs out. */
  | { type: 'draft'; text: string }
  | { type: 'choose'; id: string | null }
  /** Opens or closes the proof form; the clock waits meanwhile. */
  | { type: 'prove'; open: boolean }
  /** Goes on once the wheel has stopped. */
  | { type: 'ready' }
  | ({ type: 'propose' } & ProofInput)
  | { type: 'review'; accept: boolean }
  | { type: 'skip' }
  | { type: 'random' }
  | { type: 'give-up' }

export type Reply = { ok: true } | { ok: false; error: string }
const OK: Reply = { ok: true }
const no = (error: string): Reply => ({ ok: false, error })

export const SPOTIFY_ARTIST = /^(?:https?:\/\/)?open\.spotify\.com\/(?:intl-[a-z-]+\/)?artist\/([A-Za-z0-9]{22})(?:[/?#].*)?$/

export interface GameOptions {
  mode: Mode
  /** Two to four names, in playing order. One is enough against the clock. */
  names: string[]
  starter?: Seat
  settings?: Partial<Settings>
  /** Small categories the wheel can switch to. */
  detours?: AnswerBook[]
  /** The computer's level, by seat. */
  bots?: (Level | null)[]
  /** The first letter; null lets the first player choose. Drawn when left out. */
  first?: string | null
  now?: () => number
  random?: () => number
}

/** One game. Every rule lives here; the interface only sends actions. */
export class Game {
  /** The category in play; a detour swaps it for a while. */
  book: AnswerBook
  readonly mode: Mode
  readonly id: string
  readonly settings: Settings
  private readonly base: AnswerBook
  private readonly detours: AnswerBook[]
  private readonly now: () => number
  private readonly random: () => number
  private readonly players: PlayerState[]
  private turn: Seat
  private letter: string | null = null
  /** The letters of the last answer. */
  private word = ''
  private readonly first: string | null | undefined
  /** What was left on the shared clock when this turn began. */
  private bank = TOGETHER_MS
  private chain: ChainEntry[] = []
  private misses = 0
  private phase: GameView['phase'] = 'play'
  /** The clock of this turn: when it runs out, its full length, and whether three misses started it. */
  private endsAt: number | null = null
  private total = 0
  private penalty = false
  private quiet = false
  private bombAt: number | null = null
  /** What was left on both clocks while a proof is written or reviewed. */
  private paused: { since: number; turn: number | null; bomb: number | null } | null = null
  private proofEndsAt: number | null = null
  private proofUsed = false
  private reviewEndsAt: number | null = null
  private startedAt = 0
  /** Answers given in this turn, for double trouble. */
  private given = 0
  /** Who could not answer the current letter, and who was knocked out by it. */
  private readonly tried = new Set<Seat>()
  private fallen: Seat[] = []
  /** Letters nobody could answer since the last answer. */
  private readonly dropped = new Set<string>()
  private backup: { seat: Seat; reason: LoseReason } | null = null
  private draft = ''
  /** What is left on the bomb while a letter is backed up. */
  private held: number | null = null
  private rule: Rule | null = null
  private untilSpin = Infinity
  private spinning: { rule: Rule; wheel: ChaosId[]; endsAt: number } | null = null
  private lastChaos: ChaosId | null = null
  private lastDetour: Category | null = null
  private attempt: Attempt | null = null
  private options: Match[] = []
  private proposal: Omit<Proposal, 'voted'> | null = null
  private readonly votes = new Map<Seat, boolean>()
  private notice: Notice | null = null
  private noticeCount = 0
  private result: Result | null = null
  private readonly usedIds = new Set<string>()
  private readonly usedKeys = new Set<string>()
  private readonly usedFamilies = new Set<string>()
  private readonly declined = new Set<string>()
  private readonly missed = new Map<Seat, Missed>()
  /** What was typed, while the player picks which of several titles they meant. */
  private typo: string | undefined

  constructor(book: AnswerBook, options: GameOptions) {
    this.book = this.base = book
    this.mode = options.mode
    this.settings = cleanSettings(options.settings)
    this.detours = (options.detours ?? []).filter((d) => d.category !== book.category)
    this.now = options.now ?? Date.now
    this.random = options.random ?? Math.random
    const fewest = this.settings.together && options.mode === 'solo' ? 1 : MIN_PLAYERS
    if (options.names.length < fewest || options.names.length > MAX_PLAYERS) throw new Error('A game needs two to four players.')
    this.turn = options.starter ?? 0
    this.id = `${this.now().toString(36)}-${Math.floor(this.random() * 1e9).toString(36)}`
    this.first = options.first
    const { lives, helps } = this.settings
    this.players = options.names.map((name, seat) => ({ name, lives, skips: helps, letters: helps, ...(options.bots?.[seat] ? { bot: options.bots[seat] } : {}), out: null }))
    if (this.settings.chaos) this.spin()
    else {
      this.drawFirst()
      this.beginTurn()
    }
  }

  get over(): boolean {
    return this.phase === 'over'
  }

  /** Seats that are still in the game, in playing order. */
  get standing(): Seat[] {
    return this.players.flatMap((p, seat) => (p.out ? [] : [seat as Seat]))
  }

  /** When the game next changes by itself, so the host can schedule a tick. */
  get nextDeadline(): number | null {
    switch (this.phase) {
      case 'over': return null
      case 'review': return this.reviewEndsAt
      case 'prove': return this.proofEndsAt
      case 'spin': return this.spinning!.endsAt
      default: return this.endsAt === null ? this.bombAt : this.bombAt === null ? this.endsAt : Math.min(this.endsAt, this.bombAt)
    }
  }

  /** Applies any deadline that has passed. Returns true if something changed. */
  tick(): boolean {
    const at = this.nextDeadline
    const now = this.now()
    if (at === null || now < at) return false
    if (this.phase === 'review') this.resolveReview(true)
    else if (this.phase === 'prove') this.closeProof()
    else if (this.phase === 'spin') this.startRule()
    else if (this.bombAt !== null && now >= this.bombAt) this.fail('bomb')
    else if (!this.lastCall()) this.fail('timeout')
    return true
  }

  /** When time runs out, whatever has been typed still counts. */
  private lastCall(): boolean {
    const played = this.chain.length
    if (this.phase === 'play' && this.draft) this.submit(this.draft)
    if (this.phase === 'choose') this.commit(this.options[0], { corrected: this.typo })
    if (this.chain.length === played) return false
    if (!this.over) this.say('good', this.rule?.id === 'fog' ? 'Just in time!' : `Just in time: ${this.chain.at(-1)!.text}!`)
    return true
  }

  act(seat: Seat, action: Action): Reply {
    this.tick()
    if (this.phase === 'over') return no('The game is over.')
    const player = this.players[seat]
    if (!player || player.out) return no('You are not in this game any more.')
    if (action.type === 'draft') {
      if (seat === this.turn) this.draft = String(action.text ?? '').slice(0, MAX_ANSWER_LENGTH)
      return OK
    }
    if (action.type === 'give-up') {
      if (this.settings.together && this.standing.length > 1) return no('You’re in this together. Take a new letter instead.')
      // On your own turn, giving up is about the letter; otherwise it is about the game.
      if (seat === this.turn && this.phase === 'spin' && player.lives > 1) return no('Wait for the wheel to stop.')
      if (seat === this.turn && this.phase !== 'spin') this.fail('gave-up')
      else if (player.lives > 1) return no('It is not your turn.')
      else {
        this.missed.delete(seat)
        this.knockOut(seat, 'gave-up')
      }
      return OK
    }
    if (action.type === 'review') {
      if (this.phase !== 'review' || !this.proposal) return no('There is nothing to review.')
      if (seat === this.proposal.by) return no('Only the others can review your answer.')
      if (this.votes.has(seat)) return no('You already voted.')
      this.votes.set(seat, action.accept === true)
      // Around one device the others decide together, so one tap settles it.
      if (this.mode === 'local') this.resolveReview(action.accept)
      else this.countVotes()
      return OK
    }
    if (seat !== this.turn) return no('It is not your turn.')
    if (this.phase === 'spin') {
      if (action.type !== 'ready' || this.now() < this.spinning!.endsAt - READ_MS) return no('Wait for the wheel to stop.')
      this.startRule()
      return OK
    }
    if (action.type === 'choose') return this.choose(action.id)
    if (action.type === 'prove') return this.prove(action.open === true)
    if (action.type === 'propose' && (this.phase === 'play' || this.phase === 'prove')) return this.propose(action)
    if (this.phase === 'prove') this.closeProof()
    if (this.phase !== 'play') return no('Finish the open popup first.')
    switch (action.type) {
      case 'submit': return this.submit(action.text)
      case 'skip': return this.skip()
      case 'random': return this.randomLetter()
      default: return no('Unknown action.')
    }
  }

  /** Takes a player who left the room out of the game. */
  leave(seat: Seat) {
    this.tick()
    // Walking away does not undo a letter that was already lost.
    if (this.over || this.players[seat].out) return
    if (this.settings.together) return this.walkOut(seat)
    const lost = this.backup?.seat === seat
    if (!lost) this.missed.delete(seat)
    this.knockOut(seat, lost ? this.backup!.reason : 'left')
  }

  /** What one player may see; null is a device that everyone shares. */
  view(seat: Seat | typeof WATCHING | null): GameView {
    const now = this.now()
    const mine = seat === null || seat === this.turn
    return {
      id: this.id,
      category: this.base.category,
      current: this.book.category,
      mode: this.mode,
      settings: this.settings,
      players: this.players,
      turn: this.turn,
      letter: this.letter,
      chain: this.chain,
      misses: this.misses,
      phase: this.phase,
      timer: this.timer(now),
      rule: this.rule,
      given: this.given,
      untilSpin: Number.isFinite(this.untilSpin) ? this.untilSpin : null,
      spin: this.phase === 'spin' && this.spinning ? { rule: this.spinning.rule, wheel: this.spinning.wheel, left: Math.max(0, this.spinning.endsAt - now) } : null,
      reviewLeft: this.phase === 'review' && this.reviewEndsAt !== null ? Math.max(0, this.reviewEndsAt - now) : null,
      attempt: mine ? this.attempt : null,
      options: mine && this.phase === 'choose' ? this.options.map(toOption) : [],
      proposal: this.proposal && { ...this.proposal, voted: [...this.votes.keys()] },
      notice: this.notice,
      result: this.result,
      backup: this.backup,
      missed: this.missedBy(typeof seat === 'number' && this.players[seat].out ? seat : null),
    }
  }

  private missedBy(seat: Seat | null): Missed | null {
    if (!this.result) return null
    const missed = this.missed.get(seat ?? this.result.loser)
    const answers = missed?.answers.filter((a) => a.text !== this.result!.backed).slice(0, 3)
    return answers?.length ? { ...missed!, answers } : null
  }

  private timer(now: number): GameView['timer'] {
    if (this.phase === 'prove') return { left: Math.max(0, this.proofEndsAt! - now), total: PROOF_MS, paused: false, penalty: this.penalty, quiet: false }
    const left = this.endsAt !== null ? Math.max(0, this.endsAt - now) : (this.paused?.turn ?? null)
    return left === null ? null : { left, total: this.total, paused: this.endsAt === null, penalty: this.penalty, quiet: this.quiet }
  }

  private pick<T>(list: readonly T[]): T {
    return list[Math.floor(this.random() * list.length)]
  }

  private say(tone: Notice['tone'], text: string) {
    this.notice = { n: ++this.noticeCount, tone, text }
  }

  /** The other players still in the game, as the text calls them. */
  private get judges(): { who: string; have: string } {
    return this.standing.length > 2 ? { who: 'the others', have: 'have' } : { who: 'your opponent', have: 'has' }
  }

  /** The letter of an answer that has to match the one asked for. */
  private link(word: string): string {
    return this.rule?.id === 'rewind' ? word.at(-1)! : word[0]
  }

  /** Why these letters cannot be played now, or null when they can. */
  private fault(word: string): string | null {
    const { rule, letter } = this
    if (!word) return 'That title has no letters to continue from'
    if (letter && this.link(word) !== letter) {
      // Naming the letter would give it away.
      if (rule?.id === 'fog') return 'Wrong letter. Think back to the last answer'
      return `Your answer has to ${rule?.id === 'rewind' ? 'end' : 'start'} with ${letter}`
    }
    if (rule?.id === 'ban' && word.includes(rule.letter!)) return `That has ${/[AEFHILMNORSX]/.test(rule.letter!) ? 'an' : 'a'} ${rule.letter} in it, and ${rule.letter} is forbidden`
    if (rule?.id === 'long' && word.length < rule.length!) return `Too short: ${word.length} letters, and you need at least ${rule.length}`
    if (rule?.id === 'short' && word.length > rule.length!) return `Too long: ${word.length} letters, and ${rule.length} is the most`
    return null
  }

  private readonly fits = (match: Match): boolean => this.fault(chainWord(match)) === null
  private known(text: string): boolean {
    return this.book.lookup(text).some(this.fits)
  }

  /** The letter is already on the screen, so many type on from it: "arwhal" after an N. */
  private typedOn(text: string): string | null {
    const { letter, rule } = this
    // In the dark there is no letter to see.
    if (!letter || rule?.id === 'fog') return null
    return rule?.id === 'rewind' ? text + letter.toLowerCase() : letter + text
  }

  /** Plays what was typed. `typo` is what the player really wrote, once we worked out what they meant. */
  private submit(raw: string, typo?: string): Reply {
    const text = tidy(raw).slice(0, MAX_ANSWER_LENGTH)
    const key = keyOf(text)
    if (!key) return no('Type an answer first.')
    const many = CATEGORY_INFO[this.book.category].many

    const typed = isLatin(text) ? lettersOf(text) : ''
    if (typed && this.letter && this.link(typed) !== this.letter) {
      const whole = this.typedOn(text)
      // A real answer with another letter is a mix-up. Anything else is the rest of a word.
      if (whole && (this.known(whole) || (!this.book.lookup(text).length && !this.otherCategory(text)))) return this.submit(whole)
      this.say('info', this.fault(typed)!)
      return OK
    }

    if (this.declined.has(this.mark(key))) {
      this.attempt = null
      this.say('info', `“${text}” was already declined in this game`)
      return OK
    }

    const all = this.book.lookup(text)
    const startsRight = all.filter(this.fits)
    if (all.length && !startsRight.length) {
      const word = chainWord(all[0])
      const counts = word && this.letter && this.rule?.id !== 'fog' && this.link(word) !== this.letter
      this.say('info', counts ? `That one counts as ${this.link(word)}. You need ${this.letter}` : this.fault(word)!)
      return OK
    }

    if (startsRight.length) {
      if (this.usedKeys.has(this.mark(key))) return this.duplicate(startsRight[0])
      const free = startsRight.filter((m) => !this.blocked(m.answer))
      if (!free.length) return this.duplicate(startsRight[0])
      if (this.picksOwnAnswer) {
        if (free.length > 1) {
          this.options = free.slice(0, 12)
          this.phase = 'choose'
          this.attempt = null
          this.typo = typo
          return OK
        }
        this.commit(free[0], { corrected: typo })
        return OK
      }
      // "Ibrahimović" after "Zlatan" means the same man, not a lesser-known
      // namesake; "Silva" really can mean several players.
      if (this.blocked(startsRight[0].answer) && free[0].score < startsRight[0].score / 2) return this.duplicate(startsRight[0])
      const { answer } = free[0]
      if (this.book.category === 'artists' && (answer.meta.ml ?? 0) < MIN_LISTENERS) {
        if (!this.settings.prove) {
          this.say('info', `${answer.name} isn’t in our listener ranking, so it doesn’t count in this game`)
          return OK
        }
        this.attempt = { text: free[0].text, artist: { name: answer.name, url: `https://open.spotify.com/artist/${answer.meta.sp}` } }
        this.say('info', `${answer.name} isn’t in our listener ranking, so ${this.judges.who} ${this.judges.have} to confirm 50,000+ monthly listeners`)
        return OK
      }
      this.commit(free[0], { corrected: typo })
      return OK
    }

    if (this.usedKeys.has(this.mark(key))) {
      this.say('info', `${text} has already been played`)
      return OK
    }
    const mixedUp = this.otherCategory(text)
    if (this.attempt && keyOf(this.attempt.text) === key) {
      if (mixedUp) this.say('warn', mixedUp)
      else this.say('info', this.settings.prove ? `Still no match for “${text}”. You can prove it to ${this.judges.who}` : `Still no match for “${text}”`)
      return OK
    }
    // "aliyah" after an A may well be Aaliyah.
    const whole = typed && this.typedOn(text)
    if (whole && this.known(whole)) return this.submit(whole)
    const near = this.book.nearest(text, this.fits)
    if (near && typo === undefined && (this.book.category !== 'artists' || (near.answer.meta.ml ?? 0) >= MIN_LISTENERS)) return this.submit(near.text, text)
    this.attempt = { text }
    // Forgetting that the category changed is not a wrong answer.
    if (mixedUp) {
      this.say('warn', mixedUp)
      return OK
    }
    this.misses++
    const limited = this.endsAt !== null && !this.quiet
    // A bomb, or a clock with less time than that, is threat enough.
    const tight = this.settings.together || this.bombAt !== null || (this.endsAt !== null && this.endsAt! - this.now() <= COUNTDOWN_MS)
    if (!tight && this.misses === MISSES_BEFORE_TIMER) {
      this.endsAt = this.now() + COUNTDOWN_MS
      this.total = COUNTDOWN_MS
      this.penalty = true
      this.quiet = false
      this.say('bad', 'Three misses! 10 seconds to find a real answer')
    } else if (!tight && this.misses === MISSES_BEFORE_TIMER - 1) {
      this.say('warn', limited ? 'One more wrong answer and you’re down to 10 seconds' : 'One more wrong answer and a timer starts')
    } else {
      this.say('warn', `Answer not found among our ${many}`)
    }
    return OK
  }

  /** Around a detour: "Zlatan is a footballer, but you need a country now". */
  private otherCategory(text: string): string | null {
    if (this.chain.length === 0 && this.book === this.base) return null
    for (const book of [this.base, ...this.detours]) {
      if (book.category === this.book.category) continue
      const [match] = book.lookup(text)
      if (match && !book.isRare(match.answer)) return `${match.text} is ${CATEGORY_INFO[book.category].one}, but you need ${CATEGORY_INFO[this.book.category].one} now`
    }
    return null
  }

  /** Movies and series often share titles, so the player says which they meant. */
  private get picksOwnAnswer(): boolean {
    return this.book.category === 'movies'
  }

  /** The same word can be an answer in two categories, which matters after a detour. */
  private mark(key: string): string {
    return `${this.book.category}:${key}`
  }

  private duplicate(match: Match): Reply {
    const previous = this.chain.find((e) => e.id === match.answer.id)
    if (previous && keyOf(previous.text) !== keyOf(match.text)) {
      this.say('info', `${match.text} was already played as ${previous.text}`)
    } else if (!previous && this.usedFamilies.has(family(match.answer))) {
      this.say('info', `Another ${match.answer.name.replace(/[\s:,–-]*\d+.*$/, '') || match.answer.name} title was already played`)
    } else {
      this.say('info', `${match.text} has already been played`)
    }
    return OK
  }

  private choose(id: string | null): Reply {
    if (this.phase !== 'choose') return no('There is nothing to choose.')
    if (id === null) {
      this.phase = 'play'
      this.options = []
      return OK
    }
    const picked = this.options.find((m) => m.answer.id === id)
    if (!picked) return no('That is not one of the options.')
    this.commit(picked, { corrected: this.typo })
    return OK
  }

  /** Stops the clock while the player writes down a proof, once per turn and for a while. */
  private prove(open: boolean): Reply {
    if (!open) {
      if (this.phase === 'prove') this.closeProof()
      return OK
    }
    if (!this.settings.prove) return no('Only answers we know count in this game.')
    if (!this.attempt) return no('Try an answer first.')
    if (this.phase !== 'play' || this.proofUsed || (this.endsAt === null && this.bombAt === null)) return OK
    this.pause()
    this.proofUsed = true
    this.proofEndsAt = this.now() + PROOF_MS
    this.phase = 'prove'
    return OK
  }

  private closeProof() {
    this.phase = 'play'
    this.proofEndsAt = null
    this.resume()
  }

  private pause() {
    if (this.paused) return
    const now = this.now()
    const left = (at: number | null) => (at === null ? null : Math.max(0, at - now))
    this.paused = { since: now, turn: left(this.endsAt), bomb: left(this.bombAt) }
    this.endsAt = null
    this.bombAt = null
  }

  private resume() {
    if (!this.paused) return
    const now = this.now()
    const { since, turn, bomb } = this.paused
    this.endsAt = turn === null ? null : now + turn
    this.bombAt = bomb === null ? null : now + bomb
    this.startedAt += now - since
    this.paused = null
  }

  private propose(input: ProofInput): Reply {
    if (!this.settings.prove) return no('Only answers we know count in this game.')
    const attempt = this.attempt
    if (!attempt) return no('Try an answer first.')
    const proof = tidy(String(input.proof ?? '')).slice(0, MAX_ANSWER_LENGTH)
    // The computer cannot check a fact, so it takes the player's word for everything.
    const trusted = this.mode === 'solo'
    if (!trusted && keyOf(proof).length < 2) return no(`Fill in: ${CATEGORY_INFO[this.book.category].proof.label.toLowerCase()}.`)
    const proposal: Omit<Proposal, 'voted'> = { by: this.turn, text: attempt.text, kind: attempt.artist ? 'listeners' : 'niche', proof }

    const letters = isLatin(attempt.text) ? lettersOf(attempt.text) : ''
    if (!letters) return no('Write it with Latin letters so the chain can continue.')
    const fault = this.fault(letters)
    if (fault) return no(`${fault}.`)
    if (this.book.category === 'artists' && !trusted) {
      const listeners = Math.floor(Number(input.listeners))
      if (!Number.isFinite(listeners) || listeners <= 0) return no('Add their monthly listeners on Spotify.')
      if (listeners < MIN_LISTENERS) return no('Artists need at least 50,000 monthly listeners.')
      proposal.listeners = listeners
      const link = attempt.artist?.url ?? tidy(String(input.spotify ?? ''))
      const id = link.match(SPOTIFY_ARTIST)?.[1]
      if (!id) return no('Add a link to their Spotify artist page.')
      proposal.spotify = `https://open.spotify.com/artist/${id}`
    }

    this.proposal = proposal
    this.votes.clear()
    this.phase = 'review'
    this.proofEndsAt = null
    this.pause()
    this.reviewEndsAt = this.mode === 'online' ? this.now() + REVIEW_MS : null
    if (trusted) this.resolveReview(true)
    return OK
  }

  /** Settles a review as soon as the missing votes cannot change it. */
  private countVotes() {
    if (!this.proposal) return
    const voters = this.standing.filter((seat) => seat !== this.proposal!.by)
    const accepted = voters.filter((seat) => this.votes.get(seat) === true).length
    const declined = voters.filter((seat) => this.votes.get(seat) === false).length
    if (accepted * 2 >= voters.length) this.resolveReview(true)
    else if (declined * 2 > voters.length) this.resolveReview(false)
  }

  private resolveReview(accept: boolean) {
    const { proposal, attempt } = this
    if (!proposal || !attempt) return
    this.proposal = null
    this.reviewEndsAt = null
    this.phase = 'play'
    if (!accept) {
      this.resume()
      this.attempt = null
      this.declined.add(this.mark(keyOf(proposal.text)))
      const judges = this.standing.filter((seat) => seat !== proposal.by)
      this.say('bad', `${judges.length > 1 ? 'The others' : this.players[judges[0]].name} declined “${proposal.text}”. Try another answer`)
      return
    }
    const known = proposal.kind === 'listeners' ? this.book.lookup(proposal.text).find((m) => !this.blocked(m.answer)) : undefined
    const text = known?.text ?? polish(proposal.text)
    const answer = known?.answer ?? { id: `x:${keyOf(text)}`, name: text, fame: 0, meta: {} }
    this.commit({ answer, text, score: 0, official: true }, { approved: true })
  }

  private skip(): Reply {
    const me = this.players[this.turn]
    if (me.skips < 1) return no('You have no skips left.')
    if (!this.letter) return no('Play the first answer before skipping.')
    if (this.backup) return no('You have to back up this letter yourself.')
    me.skips--
    this.passTurn()
    this.say('info', `${me.name} skipped. ${this.sameLetter}`)
    return OK
  }

  private randomLetter(): Reply {
    const me = this.players[this.turn]
    const { together } = this.settings
    if (!together && me.letters < 1) return no('You have no random letters left.')
    if (together && this.endsAt! - this.now() <= LETTER_COST_MS) return no(`A new letter costs ${LETTER_COST_MS / 1000} seconds, and you don’t have them.`)
    if (!this.letter) return no('You can start with any letter.')
    if (this.backup) return no('You have to back up this very letter.')
    const next = this.rollLetter(this.letter)
    if (!next) return no('No other letter has answers left.')
    if (together) this.endsAt! -= LETTER_COST_MS
    else me.letters--
    this.letter = next
    this.tried.clear()
    this.fallen = []
    this.attempt = null
    this.say('info', this.rule?.id === 'fog' ? 'Here is your new letter' : `New letter: ${next}${together ? `. That took ${LETTER_COST_MS / 1000} seconds` : ''}`)
    return OK
  }

  /** "Bo, the letter is still N", without naming the letter when the lights are out. */
  private get sameLetter(): string {
    const { name } = this.players[this.turn]
    return this.rule?.id === 'fog' ? `${name}, it’s still the same letter` : `${name}, the letter is still ${this.letter}`
  }

  private rollLetter(except: string | null): string | null {
    const open = this.book.openLetters((a) => this.blocked(a), specialOf(this.rule)).filter((l) => l !== except && !this.dropped.has(l))
    return open.length ? this.pick(open) : null
  }

  /** Every game starts on a letter with plenty of well-known answers. */
  private drawFirst() {
    if (this.first !== undefined) return void (this.letter = this.first)
    const letters = this.book.startLetters(specialOf(this.rule))
    this.letter = letters.length ? this.pick(letters) : this.rollLetter(null)
  }

  /**
   * Replaces a letter that nobody can go on with by another one from the same
   * answer: after "Germany", that is one of G, E, R, M, A and N. Only when none
   * of those work either does it become any letter.
   */
  private swapLetter(): string | null {
    const old = this.letter!
    const special = specialOf(this.rule)
    const inWord = [...new Set(this.word)].filter((l) => l !== old && !this.dropped.has(l) && this.book.hasUnused(l, (a) => this.blocked(a), special))
    const next = inWord.length ? this.pick(inWord) : (this.rollLetter(old) ?? (this.dropped.clear(), this.rollLetter(old)))
    if (!next) return null
    this.letter = next
    this.tried.clear()
    this.fallen = []
    const last = this.chain.at(-1)
    if (last) {
      const { at: _, ...rest } = last
      this.chain = [...this.chain.slice(0, -1), { ...rest, rerolled: next, ...(inWord.length ? { at: this.word.indexOf(next) } : {}) }]
    }
    return next
  }

  /** " from Germany", when the new letter is one of its own. */
  private get source(): string {
    const last = this.chain.at(-1)
    return last?.at !== undefined ? ` from ${last.text}` : ''
  }

  /** "the new letter is R from Germany", without naming it when the lights are out. */
  private get newLetter(): string {
    return this.rule?.id === 'fog' ? 'there is a new letter' : `the new letter is ${this.letter}${this.source}`
  }

  /**
   * Makes sure the letter can be played. Without this, "Bangladesh" → H could
   * strand a player on a letter that has no answers left at all. Returns the
   * new letter when it had to change.
   */
  private settle(): string | null {
    if (!this.letter || this.book.hasUnused(this.letter, (a) => this.blocked(a), specialOf(this.rule))) return null
    const next = this.swapLetter()
    if (next) return next
    if (!this.rule || this.rule.id === 'bomb') return null
    // Nothing at all fits the special rule any more, so go on without it.
    this.endRule()
    return this.settle()
  }

  private blocked(answer: Answer): boolean {
    return this.usedIds.has(answer.id) || (NUMBERED.has(this.book.category) && this.usedFamilies.has(family(answer)))
  }

  private commit(match: Match, extra: Pick<ChainEntry, 'approved' | 'corrected'> = {}) {
    const { answer, text } = match
    const word = chainWord(match)
    const at = this.nextFrom(word)
    const before = this.seconds
    const last = word[at]
    this.resume()
    const entry: ChainEntry = { n: this.chain.length + 1, id: answer.id, text, player: this.turn, last, ...extra }
    if (at !== word.length - 1) entry.at = at
    if (this.book !== this.base) entry.category = this.book.category
    if (!entry.corrected) delete entry.corrected
    if (!extra.approved) {
      if (!extra.corrected) entry.ms = this.now() - this.startedAt
      if (!EVERYTHING_FAMILIAR.has(this.book.category)) entry.fame = this.book.weigh(answer)
      if (this.book.isRare(answer)) entry.rare = true
    }
    if (keyOf(answer.name) !== keyOf(text)) entry.aka = answer.name
    if (answer.meta.by) entry.by = answer.meta.by
    if (answer.meta.y) entry.year = answer.meta.y
    if (answer.meta.k) entry.kind = answer.meta.k
    if (answer.meta.c) entry.country = answer.meta.c
    this.usedIds.add(answer.id)
    this.usedKeys.add(this.mark(keyOf(text)))
    this.usedFamilies.add(family(answer))
    if (this.settings.together) {
      entry.gain = gainOf(this.chain.length, !!entry.rare)
      this.bank = Math.min(this.bank, Math.max(0, this.endsAt! - this.now())) + entry.gain * 1000
    }
    this.chain = [...this.chain, entry]
    if (this.backup) return this.finishBackup(text)
    this.letter = last
    this.word = word
    this.tried.clear()
    this.fallen = []
    this.dropped.clear()
    const rerolled = this.settle()
    const again = this.rule?.id === 'double' && this.given === 0
    if (again) {
      this.clear()
      this.given = 1
      this.beginTurn()
    } else this.passTurn()
    const faster = this.settings.speedup && !this.rule?.seconds && this.phase === 'play' && this.seconds > 0 && this.seconds < before
    const more = again ? '. Now one more' : entry.gain ? `!${entry.rare ? ' A deep cut:' : ''} ${entry.gain} seconds more` : entry.rare ? '! That’s a deep cut' : faster ? `! The clock is down to ${this.seconds} seconds` : ''
    // With the lights out, repeating the answer would spoil the fun.
    if (this.rule?.id === 'fog') this.say('good', rerolled ? 'Correct, but nothing is left on that letter. Look at the new one' : 'Correct!')
    else this.say('good', rerolled ? `Nothing left on ${last}, so the next letter is ${rerolled}${this.source}` : extra.corrected ? `Corrected to ${text}${more}` : `${text}${more || '!'}`)
  }

  /** Which letter of an answer the chain goes on with. */
  private nextFrom(word: string): number {
    switch (this.rule?.id) {
      case 'rewind': return 0
      case 'second': return Math.max(0, word.length - 2)
      case 'dip': return Math.floor(this.random() * word.length)
      default: return word.length - 1
    }
  }

  /** Forgets everything that belongs to one turn. */
  private clear() {
    this.resume()
    this.misses = 0
    this.endsAt = null
    this.penalty = false
    this.quiet = false
    this.draft = ''
    this.typo = undefined
    this.given = 0
    this.proofUsed = false
    this.proofEndsAt = null
    this.reviewEndsAt = null
    this.attempt = null
    this.options = []
    this.proposal = null
  }

  /** Seconds per answer right now; 0 means no limit. */
  private get seconds(): number {
    // The bomb is the only clock while it ticks.
    if (this.rule?.id === 'bomb' && !this.backup) return 0
    let { time } = this.settings
    if (time && this.settings.speedup) time = Math.max(FASTEST_SECONDS, Math.round(time * (1 - Math.floor(this.chain.length / SPEEDUP_EVERY) / 10)))
    if (this.rule?.seconds) time = time ? Math.min(time, this.rule.seconds) : this.rule.seconds
    return time || (this.backup ? BACKUP_SECONDS : 0)
  }

  private beginTurn() {
    this.phase = 'play'
    this.startedAt = this.now()
    if (this.settings.together) {
      // The ring starts full again whenever the clock holds more than it did at first.
      this.total = Math.max(TOGETHER_MS, this.bank)
      this.endsAt = this.startedAt + this.bank + (this.chain.length ? 0 : READY_MS)
      return
    }
    const { seconds } = this
    this.quiet = !seconds && this.mode === 'online' && this.rule?.id !== 'bomb'
    this.total = this.quiet ? IDLE_MS : seconds * 1000
    const handover = this.mode === 'local' && this.given === 0 ? HANDOVER_MS : 0
    this.endsAt = this.total ? this.startedAt + this.total + handover : null
  }

  private passTurn() {
    const others = this.standing.filter((seat) => seat !== this.turn)
    // Against the clock there is nobody else.
    if (others.length) this.turn = this.rule?.id === 'roulette' ? this.pick(others) : (others.find((seat) => seat > this.turn) ?? others[0])
    this.clear()
    // When a player leaves while the wheel turns, it keeps turning for the next one.
    if (this.phase === 'spin') return
    if (--this.untilSpin <= 0) this.spin()
    else this.beginTurn()
  }

  private endRule() {
    this.rule = null
    this.book = this.base
    this.bombAt = null
  }

  private spin() {
    this.endRule()
    const wheel = this.settings.wheel.filter((id) => (id === 'detour' ? this.detours.length > 0 : id === 'roulette' ? this.standing.length > 2 : true))
    if (!wheel.length) {
      this.untilSpin = Infinity
      return this.beginTurn()
    }
    const fresh = wheel.filter((id) => id !== this.lastChaos)
    const id = this.pick(fresh.length ? fresh : wheel)
    this.lastChaos = id
    this.spinning = { rule: this.draw(id), wheel, endsAt: this.now() + SPIN_MS + READ_MS }
    this.phase = 'spin'
  }

  /** Fills in the details of a mode. */
  private draw(id: ChaosId): Rule {
    const { category } = this.base
    if (id === 'long' || id === 'short') return { id, length: LENGTHS[category][id] }
    if (id === 'rush') return { id, seconds: this.seconds ? Math.max(FASTEST_SECONDS, Math.round(this.seconds / 2)) : 10 }
    if (id === 'detour') {
      // A medley can come back to the category it started from, but never stays where it is.
      const all = [...this.detours, ...(isMedley(this.settings) ? [this.base] : [])]
      const other = all.filter((b) => b.category !== this.lastDetour)
      this.lastDetour = this.pick(other.length ? other : all).category
      return { id, category: this.lastDetour }
    }
    if (id === 'ban') {
      const letters = [...'AEINORST'].filter((l) => l !== this.letter)
      const open = letters.filter((l) => this.base.openLetters((a) => this.blocked(a), specialOf({ id, letter: l })).length >= 18)
      return { id, letter: this.pick(open.length ? open : letters) }
    }
    return { id }
  }

  private startRule() {
    const { rule } = this.spinning!
    this.spinning = null
    this.rule = rule
    this.untilSpin = rule.id === 'bomb' ? Infinity : this.settings.chaos * this.standing.length
    if (rule.id === 'detour') this.book = this.detours.find((b) => b.category === rule.category) ?? this.base
    if (rule.id === 'jackpot') {
      for (const seat of this.standing) {
        this.players[seat].skips++
        this.players[seat].letters++
      }
    }
    if (this.letter === null) this.drawFirst()
    const before = this.letter
    const next = this.settle()
    if (next) this.say('info', `Nothing fits on ${before}, so the letter is now ${next}${this.source}`)
    if (rule.id === 'bomb') this.bombAt = this.now() + BOMB_MS[0] + Math.floor(this.random() * (BOMB_MS[1] - BOMB_MS[0]))
    this.beginTurn()
  }

  /** The player whose turn it is could not answer: that costs a life, or the game without any left. */
  private fail(reason: Exclude<LoseReason, 'left'>) {
    if (this.backup) return this.failBackup(reason)
    const seat = this.turn
    const player = this.players[seat]
    this.remember(seat)
    if (this.settings.together) return this.finish({ winner: null, loser: seat, reason })
    if (reason === 'bomb') {
      if (player.lives <= 1) return this.knockOut(seat, reason)
      player.lives--
      this.untilSpin = 0
      this.passTurn()
      this.say('bad', `${player.name} ${HOW[reason]} and loses a life${this.letter ? `. ${this.sameLetter}` : ''}`)
      return
    }
    this.tried.add(seat)
    const left = this.standing.filter((s) => !this.tried.has(s))
    const last = player.lives <= 1
    // With every other letter used up, there is nothing to go on with.
    const swappable = this.letter !== null && this.book.openLetters((a) => this.blocked(a), specialOf(this.rule)).some((l) => l !== this.letter)
    if (swappable && !left.length) {
      // Nobody is out over a letter that nobody can answer.
      if (!last) player.lives--
      const what = `${player.name} ${HOW[reason]}${last ? '' : ' and loses a life'}`
      this.giveUpLetter()
      const { newLetter } = this
      this.passTurn()
      this.say('bad', `${what}. Nobody had one, so ${last ? 'nobody goes out and ' : ''}${newLetter}`)
      return
    }
    if (last && swappable && this.standing.length === 2) return this.askBackup(left[0], reason)
    if (last) {
      this.knockOut(seat, reason)
      this.fallen.push(seat)
      return
    }
    player.lives--
    this.passTurn()
    const what = `${player.name} ${HOW[reason]} and loses a life`
    this.say('bad', this.letter ? `${what}. ${this.sameLetter}` : what)
  }

  /** Whoever is left has to answer the same letter to win. */
  private askBackup(seat: Seat, reason: LoseReason) {
    const loser = this.players[this.turn].name
    this.backup = { seat: this.turn, reason }
    this.turn = seat
    this.clear()
    // The bomb waits, so it cannot decide this.
    this.held = this.bombAt === null ? null : Math.max(0, this.bombAt - this.now())
    this.bombAt = null
    this.beginTurn()
    this.say('warn', `${loser} ${HOW[reason]}${this.rule?.id === 'fog' ? '' : ` on ${this.letter}`}`)
  }

  private finishBackup(text: string) {
    const { seat, reason } = this.backup!
    this.backup = null
    this.knockOut(seat, reason)
    this.result = { ...this.result!, backed: text }
  }

  private failBackup(reason: LoseReason) {
    const { name } = this.players[this.turn]
    this.backup = null
    this.giveUpLetter()
    const { newLetter } = this
    if (this.held !== null) this.bombAt = this.now() + this.held
    this.held = null
    this.passTurn()
    this.say('info', `${name} ${reason === 'timeout' ? 'ran out of time too' : 'couldn’t answer it either'}. Nobody goes out, and ${newLetter}`)
  }

  /** Drops a letter that beat everyone, and brings back whoever it knocked out. */
  private giveUpLetter() {
    for (const seat of this.fallen) Object.assign(this.players[seat], { out: null, lives: 1 })
    this.dropped.add(this.letter!)
    this.swapLetter()
  }

  /** Keeps a few answers to show to a player who is about to lose. */
  private remember(seat: Seat) {
    const { letter } = this
    if (!letter) return
    const answers = this.book.suggest(letter, (a) => this.blocked(a), specialOf(this.rule), 4)
    this.missed.set(seat, { seat, letter, answers: answers.map(({ id, name, meta }) => ({ id, text: name, ...(meta.by ? { by: meta.by } : {}) })) })
  }

  private finish(result: Result) {
    this.backup = null
    this.clear()
    this.bombAt = null
    this.phase = 'over'
    this.result = result
  }

  /** Someone leaves a team, and the others carry on with what is left on the clock. */
  private walkOut(seat: Seat) {
    const player = this.players[seat]
    player.out = { place: this.standing.length, reason: 'left' }
    if (!this.standing.length) return this.finish({ winner: null, loser: seat, reason: 'left' })
    if (seat === this.turn) {
      this.bank = Math.max(0, this.endsAt! - this.now())
      this.passTurn()
    }
    this.say('info', `${player.name} left. Keep the chain going!`)
  }

  /** The last player standing wins. With two players, that ends the game at once. */
  private knockOut(seat: Seat, reason: LoseReason) {
    const player = this.players[seat]
    player.out = { place: this.standing.length, reason }
    player.lives = 0
    const [winner, ...others] = this.standing
    if (!others.length) {
      return this.finish({ winner, loser: seat, reason })
    }
    const what = `${player.name} ${HOW[reason]} and is out`
    if (seat !== this.turn) {
      this.say('bad', what)
      // One voter fewer can settle a review.
      if (this.phase === 'review') this.countVotes()
      return
    }
    if (reason === 'bomb') this.untilSpin = 0
    this.passTurn()
    this.say('bad', this.letter ? `${what}. ${this.sameLetter}` : what)
  }
}

const HOW: Record<LoseReason, string> = { timeout: 'ran out of time', 'gave-up': 'gave up', left: 'left', bomb: 'was holding the bomb' }

/** What a chaos mode asks of the letters in an answer, or undefined when that is nothing special. */
export function specialOf(rule: Rule | null): Special | undefined {
  switch (rule?.id) {
    case 'rewind': return { backwards: true, allows: () => true }
    case 'ban': return { backwards: false, allows: (word) => !word.includes(rule.letter!) }
    case 'long': return { backwards: false, allows: (word) => word.length >= rule.length! }
    case 'short': return { backwards: false, allows: (word) => word.length <= rule.length! }
    default: return undefined
  }
}

/** Categories so small that no answer is worth calling the rarest. */
const EVERYTHING_FAMILIAR: ReadonlySet<Category> = new Set<Category>(['countries', 'capitals'])

/** Numbered sequels share a family, so only one of them can be played. */
function family(answer: Answer): string {
  const approved = answer.id.startsWith('x:') ? sequelInfo(answer.name)?.base : undefined
  return answer.meta.g ?? approved ?? keyOf(answer.name)
}

function toOption({ answer, text }: Match): Option {
  const { y, k, c } = answer.meta
  return { id: answer.id, title: keyOf(text) === keyOf(answer.name) ? answer.name : `${text} (${answer.name})`, year: y, kind: k, country: c }
}

/** Gives an all-lower-case answer capital letters. */
function polish(text: string): string {
  return text === text.toLowerCase() ? text.replace(/(^|[\s-])(\p{L})/gu, (_, gap, c) => gap + c.toUpperCase()) : text
}
