import { useCallback, useEffect, useRef, useState } from 'react'
import { Game, type Action, type Reply, type Seat } from '../../../shared/engine.ts'
import type { Category } from '../../../shared/pack.ts'
import type { Settings } from '../../../shared/settings.ts'
import { getBook, getDetours } from './packs.ts'
import type { Session } from './session.ts'

export interface LocalSetupChoice {
  category: Category
  names: string[]
  settings: Settings
}

/** Same-screen play: the rules engine runs in the browser. */
export function useLocalGame() {
  const game = useRef<Game | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const [state, setState] = useState<Pick<Session, 'view' | 'at'> | null>(null)

  const publish = useCallback(() => {
    clearTimeout(timer.current)
    const g = game.current
    if (!g) return setState(null)
    setState({ view: g.view(null), at: performance.now() })
    if (g.nextDeadline !== null) {
      timer.current = setTimeout(() => { g.tick(); publish() }, Math.max(0, g.nextDeadline - Date.now()) + 5)
    }
  }, [])

  const last = useRef<{ setup: LocalSetupChoice; starter: number } | null>(null)
  const start = useCallback(async (setup: LocalSetupChoice, starter = 0) => {
    const { category, names, settings } = setup
    const [book, detours] = await Promise.all([getBook(category), settings.chaos ? getDetours(category) : []])
    last.current = { setup, starter }
    game.current = new Game(book, { mode: 'local', names, settings, detours, starter: starter as Seat })
    publish()
  }, [publish])

  /** The same players and settings again, with the next player starting. */
  const again = useCallback(async () => {
    if (last.current) await start(last.current.setup, (last.current.starter + 1) % last.current.setup.names.length)
  }, [start])

  const act = useCallback(async (action: Action): Promise<Reply> => {
    const g = game.current
    if (!g) return { ok: false, error: 'No game is running.' }
    // Everyone shares the device, so a review always comes from the others.
    const { turn } = g.view(null)
    const reply = g.act(action.type === 'review' ? g.standing.find((seat) => seat !== turn)! : turn, action)
    publish()
    return reply
  }, [publish])

  const stop = useCallback(() => {
    game.current = null
    publish()
  }, [publish])

  useEffect(() => () => clearTimeout(timer.current), [])

  const session: Session | null = state && { ...state, you: null, act }
  return { session, start, again, stop }
}
