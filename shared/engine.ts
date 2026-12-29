import { AnswerBook, chainLetters, MIN_LISTENERS, type Answer, type Match } from './answers.ts'
import { CATEGORY_INFO } from './categories.ts'
import { firstLetter, isLatin, keyOf, lastLetter, sequelInfo, tidy } from './normalize.ts'
import type { Category } from './pack.ts'

export type Seat = 0 | 1
export type Mode = 'local' | 'online'
export type LoseReason = 'gave-up' | 'timeout'
export type ProposalKind = 'spelling' | 'niche' | 'listeners'

export const COUNTDOWN_MS = 10_000
export const MISSES_BEFORE_TIMER = 3
/** Online, an ignored review counts as accepted so nobody can stall the game. */
export const REVIEW_MS = 60_000
export const MAX_ANSWER_LENGTH = 100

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
  last: string
  /** Accepted by the opponent rather than found in the database. */
  approved?: boolean
  /** What was typed, when a spelling correction was used. */
  corrected?: string
  /** Set when no answers were left on `last`, so the next letter was re-rolled. */
  rerolled?: string
}

export interface PlayerState {
  name: string
  skipUsed: boolean
  randomUsed: boolean
  correctionUsed: boolean
}

export interface ProofInput {
  kind: ProposalKind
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
  by?: string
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
  /** Warns the reviewer that the spelling is one slip from a known answer. */
  suspicious: boolean
}

export interface Result {
  winner: Seat
  loser: Seat
  reason: LoseReason
}

export interface GameView {
  /** Identifies this game, so its result is saved once. */
  id: string
  category: Category
  mode: Mode
  players: [PlayerState, PlayerState]
  turn: Seat
  letter: string | null
  chain: ChainEntry[]
  misses: number
  phase: 'play' | 'choose' | 'review' | 'over'
  /** Milliseconds left when this view was made; paused during reviews. */
  timer: { left: number; paused: boolean } | null
  reviewLeft: number | null
  attempt: Attempt | null
  /** Filled in only for the player who has to choose. */
  options: Option[]
  proposal: Proposal | null
  notice: Notice | null
  result: Result | null
}

export type Action =
  | { type: 'submit'; text: string }
  | { type: 'choose'; id: string | null }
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
  names: [string, string]
  starter?: Seat
  now?: () => number
  random?: () => number
}

/** One game. Every rule lives here; the interface only sends actions. */
export class Game {
  readonly book: AnswerBook
  readonly mode: Mode
  readonly id: string
  private readonly now: () => number
  private readonly random: () => number
  private readonly players: [PlayerState, PlayerState]
  private turn: Seat
  private letter: string | null = null
  private chain: ChainEntry[] = []
  private misses = 0
  private phase: GameView['phase'] = 'play'
  private endsAt: number | null = null
  private pausedLeft: number | null = null
  private reviewEndsAt: number | null = null
  private attempt: Attempt | null = null
  private options: Match[] = []
  private proposal: Proposal | null = null
  private notice: Notice | null = null
  private noticeCount = 0
  private result: Result | null = null
  private readonly usedIds = new Set<string>()
  private readonly usedKeys = new Set<string>()
  private readonly usedFamilies = new Set<string>()

  constructor(book: AnswerBook, options: GameOptions) {
    this.book = book
    this.mode = options.mode
    this.now = options.now ?? Date.now
    this.random = options.random ?? Math.random
    this.turn = options.starter ?? 0
    this.id = `${this.now().toString(36)}-${Math.floor(this.random() * 1e9).toString(36)}`
    const player = (name: string): PlayerState => ({ name, skipUsed: false, randomUsed: false, correctionUsed: false })
    this.players = [player(options.names[0]), player(options.names[1])]
  }

  get over(): boolean {
    return this.phase === 'over'
  }

  /** When the game next changes by itself, so the host can schedule a tick. */
  get nextDeadline(): number | null {
    return this.phase === 'review' ? this.reviewEndsAt : this.endsAt
  }

  /** Applies any deadline that has passed. Returns true if something changed. */
  tick(): boolean {
    const now = this.now()
    if (this.phase === 'review' && this.reviewEndsAt !== null && now >= this.reviewEndsAt) {
      this.resolveReview(true)
      return true
    }
    if (this.phase !== 'over' && this.endsAt !== null && now >= this.endsAt) {
      this.finish(this.turn, 'timeout')
      return true
    }
    return false
  }

  act(seat: Seat, action: Action): Reply {
    this.tick()
    if (this.phase === 'over') return no('The game is over.')
    if (action.type === 'give-up') {
      this.finish(seat, 'gave-up')
      return OK
    }
    if (action.type === 'review') {
      if (this.phase !== 'review' || !this.proposal) return no('There is nothing to review.')
      if (seat === this.proposal.by) return no('Only your opponent can review your answer.')
      this.resolveReview(action.accept)
      return OK
    }
    if (seat !== this.turn) return no('It is not your turn.')
    if (action.type === 'choose') return this.choose(action.id)
    if (this.phase !== 'play') return no('Finish the open popup first.')
    switch (action.type) {
      case 'submit': return this.submit(action.text)
      case 'propose': return this.propose(action)
      case 'skip': return this.skip()
      case 'random': return this.randomLetter()
      default: return no('Unknown action.')
    }
  }

  view(seat: Seat | null): GameView {
    const now = this.now()
    const running = this.endsAt !== null ? Math.max(0, this.endsAt - now) : null
    const mine = seat === null || seat === this.turn
    return {
      id: this.id,
      category: this.book.category,
      mode: this.mode,
      players: this.players,
      turn: this.turn,
      letter: this.letter,
      chain: this.chain,
      misses: this.misses,
      phase: this.phase,
      timer: running !== null ? { left: running, paused: false } : this.pausedLeft !== null ? { left: this.pausedLeft, paused: true } : null,
      reviewLeft: this.phase === 'review' && this.reviewEndsAt !== null ? Math.max(0, this.reviewEndsAt - now) : null,
      attempt: mine ? this.attempt : null,
      options: mine && this.phase === 'choose' ? this.options.map(toOption) : [],
      proposal: this.proposal,
      notice: this.notice,
      result: this.result,
    }
  }

  private say(tone: Notice['tone'], text: string) {
    this.notice = { n: ++this.noticeCount, tone, text }
  }

  private submit(raw: string): Reply {
    const text = tidy(raw).slice(0, MAX_ANSWER_LENGTH)
    const key = keyOf(text)
    if (!key) return no('Type an answer first.')
    const many = CATEGORY_INFO[this.book.category].many

    const typedFirst = isLatin(text) ? firstLetter(text) : null
    if (this.letter && typedFirst && typedFirst !== this.letter) {
      this.say('info', `Your answer has to start with ${this.letter}`)
      return OK
    }

    const all = this.book.lookup(text)
    const startsRight = all.filter((m) => {
      const { first } = chainLetters(m)
      return first && (!this.letter || first === this.letter)
    })
    if (all.length && !startsRight.length) {
      const first = chainLetters(all[0]).first
      this.say('info', first ? `That one counts as ${first}. You need ${this.letter}` : 'That title has no letters to continue from')
      return OK
    }

    if (startsRight.length) {
      if (this.usedKeys.has(key)) return this.duplicate(startsRight[0])
      const free = startsRight.filter((m) => !this.blocked(m.answer))
      if (!free.length) return this.duplicate(startsRight[0])
      if (this.picksOwnAnswer) {
        if (free.length > 1) {
          this.options = free.slice(0, 12)
          this.phase = 'choose'
          this.attempt = null
          return OK
        }
        this.commit(free[0])
        return OK
      }
      // "Ibrahimović" after "Zlatan" means the same man, not a lesser-known
      // namesake; "Silva" really can mean several players.
      if (this.blocked(startsRight[0].answer) && free[0].score < startsRight[0].score / 2) return this.duplicate(startsRight[0])
      const { answer } = free[0]
      if (this.book.category === 'artists' && (answer.meta.ml ?? 0) < MIN_LISTENERS) {
        this.attempt = { text: free[0].text, artist: { name: answer.name, url: `https://open.spotify.com/artist/${answer.meta.sp}` } }
        this.say('info', `${answer.name} isn’t in our listener ranking, so your opponent has to confirm 50,000+ monthly listeners`)
        return OK
      }
      this.commit(free[0])
      return OK
    }

    if (this.usedKeys.has(key)) {
      this.say('info', `${text} has already been played`)
      return OK
    }
    if (this.attempt && keyOf(this.attempt.text) === key) {
      this.say('info', `Still no match for “${text}”. You can prove it to your opponent`)
      return OK
    }
    this.attempt = { text }
    this.misses++
    if (this.misses === MISSES_BEFORE_TIMER && this.endsAt === null) {
      this.endsAt = this.now() + COUNTDOWN_MS
      this.say('bad', 'Three misses! 10 seconds to find a real answer')
    } else if (this.misses === MISSES_BEFORE_TIMER - 1) {
      this.say('warn', 'One more wrong answer and a timer starts')
    } else {
      this.say('warn', `Answer not found among our ${many}`)
    }
    return OK
  }

  /** Movies and songs often share titles, so the player says which they meant. */
  private get picksOwnAnswer(): boolean {
    return this.book.category === 'movies' || this.book.category === 'songs'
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
    this.commit(picked)
    return OK
  }

  private propose(input: ProofInput): Reply {
    const attempt = this.attempt
    if (!attempt) return no('Try an answer first.')
    const proof = tidy(String(input.proof ?? '')).slice(0, MAX_ANSWER_LENGTH)
    if (keyOf(proof).length < 2) return no(`Fill in: ${CATEGORY_INFO[this.book.category].proof.label.toLowerCase()}.`)
    const kind: ProposalKind = attempt.artist ? 'listeners' : input.kind === 'spelling' ? 'spelling' : 'niche'
    const proposal: Proposal = { by: this.turn, text: attempt.text, kind, proof, suspicious: false }

    if (kind === 'spelling') {
      const problem = this.correctionProblem(attempt.text)
      if (problem) return no(problem)
    } else {
      const letters = isLatin(attempt.text) ? firstLetter(attempt.text) : null
      if (!letters) return no('Write it with Latin letters so the chain can continue.')
      if (this.letter && letters !== this.letter) return no(`Your answer has to start with ${this.letter}.`)
      // An artist we know by name is not a typo, however close another one is.
      const near = attempt.artist ? null : this.book.nearest(attempt.text, this.letter)
      if (near && this.blocked(near.answer)) return no('That is too close to an answer already in the chain.')
      proposal.suspicious = !!near
      if (this.book.category === 'artists') {
        const listeners = Math.floor(Number(input.listeners))
        if (!Number.isFinite(listeners) || listeners <= 0) return no('Add their monthly listeners on Spotify.')
        if (listeners < MIN_LISTENERS) return no('Artists need at least 50,000 monthly listeners.')
        proposal.listeners = listeners
        const link = attempt.artist?.url ?? tidy(String(input.spotify ?? ''))
        const id = link.match(SPOTIFY_ARTIST)?.[1]
        if (!id) return no('Add a link to their Spotify artist page.')
        proposal.spotify = `https://open.spotify.com/artist/${id}`
      }
    }

    this.proposal = proposal
    this.phase = 'review'
    if (this.endsAt !== null) {
      this.pausedLeft = Math.max(0, this.endsAt - this.now())
      this.endsAt = null
    }
    this.reviewEndsAt = this.mode === 'online' ? this.now() + REVIEW_MS : null
    return OK
  }

  /** Why this spelling cannot be corrected, or null when it can. */
  private correctionProblem(text: string): string | null {
    if (this.players[this.turn].correctionUsed) return 'You already used your one spelling correction.'
    if (this.endsAt !== null) return 'Spelling corrections are off once the timer has started.'
    if (keyOf(text).length < 5) return 'Only answers with five or more letters can be corrected.'
    const near = this.book.nearest(text, this.letter)
    const usable = near && !this.blocked(near.answer) && (this.book.category !== 'artists' || (near.answer.meta.ml ?? 0) >= MIN_LISTENERS)
    return usable ? null : 'We can’t find one clear match for that spelling. Try typing it again.'
  }

  private resolveReview(accept: boolean) {
    const { proposal, attempt } = this
    if (!proposal || !attempt) return
    this.proposal = null
    this.reviewEndsAt = null
    this.phase = 'play'
    if (!accept) {
      if (this.pausedLeft !== null) this.endsAt = this.now() + this.pausedLeft
      this.pausedLeft = null
      this.attempt = null
      this.say('bad', `${this.players[other(proposal.by)].name} declined “${proposal.text}”. Try another answer`)
      return
    }
    if (proposal.kind === 'spelling') {
      const near = this.book.nearest(proposal.text, this.letter)!
      this.players[proposal.by].correctionUsed = true
      this.commit(near, { corrected: proposal.text })
      return
    }
    const known = proposal.kind === 'listeners' ? this.book.lookup(proposal.text).find((m) => !this.blocked(m.answer)) : undefined
    const text = known?.text ?? polish(proposal.text)
    const answer = known?.answer ?? { id: `x:${keyOf(text)}`, name: text, fame: 0, meta: this.book.category === 'songs' ? { by: polish(proposal.proof) } : {} }
    this.commit({ answer, text, score: 0, official: true }, { approved: true })
  }

  private skip(): Reply {
    const me = this.players[this.turn]
    if (me.skipUsed) return no('You already used your skip.')
    if (!this.letter) return no('Play the first answer before skipping.')
    me.skipUsed = true
    this.passTurn()
    this.say('info', `${me.name} skipped. ${this.players[this.turn].name}, the letter is still ${this.letter}`)
    return OK
  }

  private randomLetter(): Reply {
    const me = this.players[this.turn]
    if (me.randomUsed) return no('You already used your random letter.')
    if (!this.letter) return no('You can start with any letter.')
    const next = this.rollLetter(this.letter)
    if (!next) return no('No other letter has answers left.')
    me.randomUsed = true
    this.letter = next
    this.attempt = null
    this.say('info', `New letter: ${next}`)
    return OK
  }

  private rollLetter(except: string): string | null {
    const open = this.book.openLetters((a) => this.blocked(a)).filter((l) => l !== except)
    return open[Math.floor(this.random() * open.length)] ?? null
  }

  private blocked(answer: Answer): boolean {
    return this.usedIds.has(answer.id) || (this.book.category === 'movies' && this.usedFamilies.has(family(answer)))
  }

  private commit(match: Match, extra: Pick<ChainEntry, 'approved' | 'corrected'> = {}) {
    const { answer, text } = match
    const last = chainLetters(match).last ?? lastLetter(answer.name)!
    const entry: ChainEntry = { n: this.chain.length + 1, id: answer.id, text, player: this.turn, last, ...extra }
    if (keyOf(answer.name) !== keyOf(text)) entry.aka = answer.name
    if (answer.meta.by) entry.by = answer.meta.by
    if (answer.meta.y) entry.year = answer.meta.y
    if (answer.meta.k) entry.kind = answer.meta.k
    if (answer.meta.c) entry.country = answer.meta.c
    this.usedIds.add(answer.id)
    this.usedKeys.add(keyOf(text))
    this.usedFamilies.add(family(answer))
    this.letter = last
    // Without this, "Bangladesh" → H could strand a player on a letter that
    // has no answers left at all.
    if (!this.book.hasUnused(last, (a) => this.blocked(a))) {
      const next = this.rollLetter(last)
      if (next) {
        entry.rerolled = next
        this.letter = next
      }
    }
    this.chain = [...this.chain, entry]
    this.passTurn()
    this.say('good', entry.rerolled ? `Nothing left on ${last}, so the next letter is ${entry.rerolled}` : extra.corrected ? `Corrected to ${text}` : `${text}!`)
  }

  private passTurn() {
    this.turn = other(this.turn)
    this.phase = 'play'
    this.misses = 0
    this.endsAt = null
    this.pausedLeft = null
    this.attempt = null
    this.options = []
  }

  private finish(loser: Seat, reason: LoseReason) {
    this.phase = 'over'
    this.endsAt = null
    this.pausedLeft = null
    this.reviewEndsAt = null
    this.proposal = null
    this.options = []
    this.result = { winner: other(loser), loser, reason }
  }
}

export const other = (seat: Seat): Seat => (seat === 0 ? 1 : 0)

/** Numbered sequels share a family, so only one of them can be played. */
function family(answer: Answer): string {
  const approved = answer.id.startsWith('x:') ? sequelInfo(answer.name)?.base : undefined
  return answer.meta.g ?? approved ?? keyOf(answer.name)
}

function toOption({ answer, text }: Match): Option {
  const { by, y, k, c } = answer.meta
  return { id: answer.id, title: keyOf(text) === keyOf(answer.name) ? answer.name : `${text} (${answer.name})`, by, year: y, kind: k, country: c }
}

/** Gives an all-lower-case answer capital letters. */
function polish(text: string): string {
  return text === text.toLowerCase() ? text.replace(/(^|[\s-])(\p{L})/gu, (_, gap, c) => gap + c.toUpperCase()) : text
}
