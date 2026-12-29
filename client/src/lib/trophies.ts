import { lettersOf } from '../../../shared/answers.ts'
import { WATCHING, type ChainEntry, type GameView } from '../../../shared/engine.ts'
import { CATEGORIES } from '../../../shared/pack.ts'
import { dailyStats } from './scores.ts'
import type { Session } from './session.ts'
import { load, save } from './store.ts'

/** A finished game, as far as trophies are concerned. */
interface Finished {
  view: GameView
  /** Answers given by the people this device belongs to: one player, or everyone around it. */
  mine: ChainEntry[]
  won: boolean
  daily?: Session['daily']
  /** Collected over all games. */
  categories: number
  letters: number
}

export interface Trophy {
  id: string
  name: string
  how: string
  earned: (g: Finished) => boolean
  /** For trophies that take several games. */
  of?: { goal: number; key: 'categories' | 'letters' }
}

const QUICK_MS = 2_000
const beat = (level: string) => ({ won, view }: Finished) => won && view.players.some((p) => p.bot === level)
const chain = (n: number) => ({ view, mine }: Finished) => mine.length > 0 && view.chain.length >= n
const streak = (days: number) => ({ daily }: Finished) => !!daily && dailyStats(daily.day).streak >= days

export const TROPHIES: Trophy[] = [
  { id: 'first', name: 'Off the mark', how: 'Finish a game with at least one answer', earned: ({ mine }) => mine.length > 0 },
  { id: 'rusty', name: 'Rust remover', how: 'Beat Rusty', earned: beat('easy') },
  { id: 'bolt', name: 'Bolt cutter', how: 'Beat Bolt', earned: beat('medium') },
  { id: 'turbo', name: 'Turbocharged', how: 'Beat Turbo', earned: beat('hard') },
  { id: 'online', name: 'Long distance', how: 'Win an online game', earned: ({ won, view }) => won && view.mode === 'online' },
  { id: 'crowd', name: 'Last one standing', how: 'Win against three others', earned: ({ won, view }) => won && view.players.length === 4 },
  { id: 'chain-10', name: 'Linked up', how: 'Build a chain of 10', earned: chain(10) },
  { id: 'chain-25', name: 'Chain gang', how: 'Build a chain of 25', earned: chain(25) },
  { id: 'chain-50', name: 'Unbreakable', how: 'Build a chain of 50', earned: chain(50) },
  { id: 'deep', name: 'Deep diver', how: 'Give three deep cuts in one game', earned: ({ mine }) => mine.filter((e) => e.rare).length >= 3 },
  { id: 'quick', name: 'Quick draw', how: `Answer within ${QUICK_MS / 1_000} seconds`, earned: ({ mine }) => mine.some((e) => e.ms !== undefined && e.ms <= QUICK_MS) },
  { id: 'long', name: 'Mouthful', how: 'Give an answer of 25 letters or more', earned: ({ mine }) => mine.some((e) => !e.approved && lettersOf(e.text).length >= 25) },
  { id: 'chaos', name: 'Born in chaos', how: 'Win with the chaos wheel on', earned: ({ won, view }) => won && !!view.settings.chaos },
  { id: 'edge', name: 'By a thread', how: 'Win on your last life, having started with three or more', earned: ({ won, view }) => won && view.settings.lives >= 3 && view.players[view.result!.winner!].lives === 1 },
  { id: 'team', name: 'Better together', how: 'Reach 20 in Team up with someone else', earned: ({ mine, view }) => mine.length > 0 && view.result?.winner === null && view.players.length > 1 && view.chain.length >= 20 },
  { id: 'daily-turbo', name: 'Head of the class', how: 'Beat Turbo in a daily challenge', earned: ({ daily, view }) => !!daily && view.chain.length > daily.rivals.hard },
  { id: 'streak-3', name: 'Warming up', how: 'Play the daily challenge three days in a row', earned: streak(3) },
  { id: 'streak-7', name: 'On fire', how: 'Play the daily challenge seven days in a row', earned: streak(7) },
  { id: 'all', name: 'All-rounder', how: 'Give an answer in every category', earned: ({ categories }) => categories >= CATEGORIES.length, of: { goal: CATEGORIES.length, key: 'categories' } },
  { id: 'alphabet', name: 'A to Z', how: 'Give an answer for every letter of the alphabet', earned: ({ letters }) => letters >= 26, of: { goal: 26, key: 'letters' } },
]

interface Shelf {
  /** When each trophy was earned, and in which game. */
  got: Record<string, { at: number; game: string }>
  categories: string[]
  letters: string[]
}

export const shelf = (): Shelf => ({ got: {}, categories: [], letters: [], ...load<Partial<Shelf>>('trophies', {}) })
/** Names a game on the shelf. The daily challenge outlives its game, so it goes by its day. */
export const gameKey = (id: string, day?: number) => (day === undefined ? id : `daily-${day}`)
export const earnedIn = (game: string): Trophy[] => {
  const { got } = shelf()
  return TROPHIES.filter((t) => got[t.id]?.game === game)
}

/** Fired after a game that earned something, for whatever is on the screen by then. */
export const TROPHY_EVENT = 'last-letter:trophies'

/** Hands out what this game earned. Doing it twice changes nothing. */
export function award(view: GameView, you: Session['you'], daily?: Session['daily']): Trophy[] {
  if (view.phase !== 'over' || !view.result || you === WATCHING) return []
  const { winner } = view.result
  const mine = view.chain.filter((e) => you === null || e.player === you)
  const before = shelf()
  // The category may have changed halfway, and answers from a detour belong to that one.
  const categories = [...new Set([...before.categories, ...mine.map((e) => e.category ?? view.category)])].filter((c) => (CATEGORIES as readonly string[]).includes(c))
  const letters = [...new Set([...before.letters, ...mine.filter((e) => !e.approved).map((e) => lettersOf(e.text)[0]).filter(Boolean)])]
  const game: Finished = { view, mine, won: winner !== null && (you === null || winner === you), daily, categories: categories.length, letters: letters.length }
  const fresh = TROPHIES.filter((t) => !before.got[t.id] && t.earned(game))
  if (fresh.length || categories.length > before.categories.length || letters.length > before.letters.length) {
    const at = Date.now()
    save('trophies', { got: { ...before.got, ...Object.fromEntries(fresh.map((t) => [t.id, { at, game: gameKey(view.id, daily?.day) }])) }, categories, letters })
  }
  if (fresh.length) globalThis.dispatchEvent?.(new Event(TROPHY_EVENT))
  return fresh
}
