import type { ChainEntry, GameView, Level, LoseReason, Missed } from '../../../shared/engine.ts'
import type { Category } from '../../../shared/pack.ts'
import { load, save } from './store.ts'

/** The longest chain on a shared clock, and the game it was made in. */
interface Best {
  n: number
  id: string
}

const bestKey = (category: Category, size: number) => `${category}-${size}`

/** Your record in a category, alone or with a team of this size. */
export const bestOf = (category: Category, size: number): Best => load<Record<string, Best>>('bests', {})[bestKey(category, size)] ?? { n: 0, id: '' }

export function saveBest(view: GameView) {
  const n = view.chain.length
  if (view.result?.winner !== null || n <= bestOf(view.category, view.players.length).n) return
  save('bests', { ...load('bests', {}), [bestKey(view.category, view.players.length)]: { n, id: view.id } })
}

/** How a daily challenge went. Only the latest one is kept in full. */
export interface DailyResult {
  day: number
  category: Category
  chain: ChainEntry[]
  /** Null while it is running, or if the page was closed halfway: there is only one try. */
  end: { reason: LoseReason; letter: string | null; missed: Missed | null } | null
  rivals: Record<Level, number>
}

export function dailyResult(day: number): DailyResult | null {
  const last = load<DailyResult | null>('daily', null)
  return last?.day === day ? last : null
}

const scores = () => load<Record<string, number>>('daily-scores', {})

export function saveDaily(result: DailyResult) {
  save('daily', result)
  save('daily-scores', { ...scores(), [result.day]: result.chain.length })
}

export interface DailyStats {
  played: number
  /** Days in a row, up to today or yesterday. */
  streak: number
  best: number
  average: number
}

export function dailyStats(day: number): DailyStats {
  const all = scores()
  const list = Object.values(all)
  let streak = 0
  for (let d = all[day] === undefined ? day - 1 : day; all[d] !== undefined; d--) streak++
  return { played: list.length, streak, best: Math.max(0, ...list), average: list.length ? list.reduce((a, b) => a + b, 0) / list.length : 0 }
}
