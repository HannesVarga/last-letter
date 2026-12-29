import type { AnswerBook, Answer, Special } from './answers.ts'
import { lettersOf } from './answers.ts'
import { LETTER_COST_MS, specialOf, type Action, type Game, type GameView, type Level, type Seat } from './engine.ts'

interface Skill {
  name: string
  blurb: string
  /** How many of the best-known answers it could know, and the share it really does. */
  range: number
  memory: number
  /** Thinking time in seconds. */
  pace: readonly [number, number]
  /** How often it looks for an answer that leaves you with a hard letter. */
  cunning: number
}

export const BOTS: Record<Level, Skill> = {
  easy: { name: 'Rusty', blurb: 'Slow, and only knows the famous ones', range: 250, memory: 0.5, pace: [3.5, 8], cunning: 0 },
  medium: { name: 'Bolt', blurb: 'Knows quite a lot', range: 900, memory: 0.7, pace: [2.5, 6], cunning: 0.15 },
  hard: { name: 'Turbo', blurb: 'Quick, and leaves you the hard letters', range: 3_000, memory: 0.92, pace: [1.5, 4], cunning: 0.6 },
}
export const LEVELS = Object.keys(BOTS) as Level[]

export interface BotMove {
  /** Milliseconds to think first. */
  wait: number
  action: Action
}

/** The computer opponent. It plays by the same rules as everyone, through the same actions. */
export class Bot {
  private readonly seat: Seat
  private readonly skill: Skill
  private readonly random: () => number
  private readonly seed: number
  /** Answers that were refused this turn, so it does not try them for ever. */
  private refused = new Set<string>()
  private turn = ''

  constructor(seat: Seat, level: Level, random: () => number = Math.random) {
    this.seat = seat
    this.skill = BOTS[level]
    this.random = random
    this.seed = Math.floor(random() * 2 ** 31)
  }

  /** What it does next, or null when it has nothing to do. */
  move(game: Game): BotMove | null {
    const view = game.view(this.seat)
    if (view.phase === 'over' || view.turn !== this.seat) return null
    // Leaves the player time to read what the wheel brought.
    if (view.phase === 'spin') return { wait: view.spin!.left - 3_500, action: { type: 'ready' } }
    if (view.phase === 'choose') return { wait: 0, action: { type: 'choose', id: view.options[0].id } }
    if (view.phase !== 'play') return null

    const turn = `${view.chain.length}-${view.letter}-${view.rule?.id}-${!!view.backup}`
    if (turn !== this.turn) this.refused.clear()
    this.turn = turn
    const [fast, slow] = this.skill.pace
    // Leaves some of a short clock unused, and never waits for a bomb.
    const { together } = view.settings
    // On a shared clock it thinks as long as it needs, or it would never run out of time.
    const limit = together ? Infinity : view.rule?.id === 'bomb' ? 4_000 : (view.timer?.left ?? Infinity) * 0.8
    const wait = Math.min(limit, (fast + this.random() * (slow - fast)) * 1_000)
    const answer = this.refused.size < 6 ? this.think(game, view) : null
    if (answer) {
      this.refused.add(answer.id)
      return { wait, action: { type: 'submit', text: answer.name } }
    }
    const me = view.players[this.seat]
    if (together && view.timer!.left > LETTER_COST_MS + wait && !this.refused.has('random')) {
      this.refused.add('random')
      return { wait, action: { type: 'random' } }
    }
    for (const [type, left] of [['random', me.letters], ['skip', me.skips]] as const) {
      // A random letter is refused when no other letter has answers left.
      if (!view.letter || view.backup || !left || this.refused.has(type)) continue
      this.refused.add(type)
      return { wait, action: { type } }
    }
    return { wait: Math.min(limit, slow * 1_200), action: { type: 'give-up' } }
  }

  private think(game: Game, view: GameView): Answer | null {
    const { book } = game
    const special = specialOf(view.rule)
    const used = new Set(view.chain.map((e) => e.id))
    const options = book.known(this.skill.range).filter((a) => this.knows(a) && !used.has(a.id) && !this.refused.has(a.id) && playable(a, view.letter, special))
    if (!options.length) return null
    // On a shared clock, the hard letter would be its own.
    if (!view.settings.together && this.random() < this.skill.cunning) {
      const follow = countStarts(book)
      const ways = (a: Answer) => follow.get(lettersOf(a.name).at(-1)!) ?? 0
      return options.reduce((best, a) => (ways(a) < ways(best) ? a : best))
    }
    // Usually something famous, not always the same.
    return options[Math.floor(this.random() ** 1.6 * options.length)]
  }

  /** Whether it has ever heard of an answer. Stays the same for a whole game. */
  private knows({ id }: Answer): boolean {
    let h = this.seed
    for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619)
    h ^= h >>> 15
    return ((Math.imul(h, 2246822519) >>> 0) % 1_000) / 1_000 < this.skill.memory
  }
}

function playable(answer: Answer, letter: string | null, special: Special | undefined): boolean {
  const word = lettersOf(answer.name)
  return !!word && (!letter || (special?.backwards ? word.at(-1) : word[0]) === letter) && (!special || special.allows(word))
}

const starts = new WeakMap<AnswerBook, Map<string, number>>()
/** How many well-known answers start with each letter. */
function countStarts(book: AnswerBook): Map<string, number> {
  let count = starts.get(book)
  if (!count) {
    count = new Map()
    for (const { name } of book.known(1_000)) count.set(lettersOf(name)[0], (count.get(lettersOf(name)[0]) ?? 0) + 1)
    starts.set(book, count)
  }
  return count
}
