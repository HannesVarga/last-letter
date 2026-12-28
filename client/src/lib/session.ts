import type { Action, GameView, Reply, Seat } from '../../../shared/engine.ts'

/** A game as the interface sees it, whether it runs here or on the server. */
export interface Session {
  view: GameView
  /** performance.now() when the view arrived; countdowns run from here. */
  at: number
  /** This device's player, or null when both share it. */
  you: Seat | null
  act: (action: Action) => Promise<Reply>
}
