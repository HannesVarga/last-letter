import type { GameView, LoseReason, Mode } from '../../../shared/engine.ts'
import type { Category } from '../../../shared/pack.ts'
import { load, save } from './store.ts'

export interface PastGame {
  id: string
  winner: string
  /** The last player to be knocked out. */
  loser: string
  /** Everyone who lost, best first. Missing in games saved by older versions. */
  beaten?: string[]
  category: Category
  mode: Mode
  at: number
  answers: number
  reason: LoseReason
  /** Played with the chaos wheel. */
  chaos?: boolean
}

export const KEEP_MS = 7 * 86_400_000

/** Results from the last seven days; older ones are deleted on the way. */
export function pastGames(now = Date.now()): PastGame[] {
  const all = load<PastGame[]>('history', [])
  const recent = all.filter((g) => now - g.at < KEEP_MS)
  if (recent.length !== all.length) save('history', recent)
  return recent
}

export function record(view: GameView) {
  if (!view.result) return
  const games = pastGames()
  if (games.some((g) => g.id === view.id)) return
  const { winner, loser, reason } = view.result
  const beaten = view.players.filter((p) => p.out).sort((a, b) => a.out!.place - b.out!.place).map((p) => p.name)
  save('history', [
    { id: view.id, winner: view.players[winner].name, loser: view.players[loser].name, beaten, category: view.category, mode: view.mode, at: Date.now(), answers: view.chain.length, reason, ...(view.settings.chaos ? { chaos: true } : {}) },
    ...games,
  ].slice(0, 200))
}

export function clearHistory() {
  save('history', [])
}
