import type { Action, GameView, Level, Reply, Seat, WATCHING } from '../../../shared/engine.ts'

import type { Challenge } from '../../../shared/challenge.ts'

export interface Reaction {
  id: number
  name: string
  /** Their seat in the game, or null for someone who is watching. */
  seat: Seat | null
  emoji: string
}

export interface DailyInfo {
  day: number
  rivals: Record<Level, number>
}

/** A game as the interface sees it, whether it runs here or on the server. */
export interface Session {
  view: GameView
  /** performance.now() when the view arrived; countdowns run from here. */
  at: number
  /** This device's player, 'watching' for a spectator, or null when everyone shares it. */
  you: Seat | typeof WATCHING | null
  act: (action: Action) => Promise<Reply>
  /** Passes on what is in the text field, so it still counts when time runs out. */
  draft: (text: string) => void
  /** Games won by each seat since these players started. */
  wins: number[]
  /** Someone else is typing. */
  typing: boolean
  /** Set in the daily challenge: which day, and how far the computers got. */
  daily?: DailyInfo
  /** Set against the clock: the dice, so a friend can get the same game, and the score to beat if there is one. */
  run?: { seed: number; rival: Challenge | null }
  /** Online only. */
  reactions?: { list: Reaction[]; send: (reaction: number) => void }
}
