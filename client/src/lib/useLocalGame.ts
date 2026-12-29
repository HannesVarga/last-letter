import { useCallback, useEffect, useRef, useState } from 'react'
import { Game, type Action, type Reply } from '../../../shared/engine.ts'
import type { Category } from '../../../shared/pack.ts'
import { getBook } from './packs.ts'
import type { Session } from './session.ts'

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

  const start = useCallback(async (category: Category, names: string[]) => {
    game.current = new Game(await getBook(category), { mode: 'local', names })
    publish()
  }, [publish])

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
  return { session, start, stop }
}
