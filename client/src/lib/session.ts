import type { Action, GameView, Reply, Seat, WATCHING } from '../../../shared/engine.ts'

/** A game as the interface sees it, whether it runs here or on the server. */
export interface Session {
  view: GameView
  /** performance.now() when the view arrived; countdowns run from here. */
  at: number
  /** This device's player, 'watching' for a spectator, or null when everyone shares it. */
  you: Seat | typeof WATCHING | null
  act: (action: Action) => Promise<Reply>
}
