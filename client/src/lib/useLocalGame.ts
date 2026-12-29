import { useCallback, useEffect, useRef, useState } from 'react'
import { Bot, BOTS, type BotMove } from '../../../shared/bot.ts'
import { Game, type Action, type Level, type Reply, type Seat } from '../../../shared/engine.ts'
import { SURPRISE, type Category, type Choice } from '../../../shared/pack.ts'
import { matchWon, type Settings } from '../../../shared/settings.ts'
import { MAX_SEED, type Challenge } from '../../../shared/challenge.ts'
import { dailyGame, seeded } from '../../../shared/daily.ts'
import { getBook, getDetours, getSurprise } from './packs.ts'
import { saveDaily } from './scores.ts'
import type { DailyInfo, Session } from './session.ts'

export interface LocalSetupChoice {
  category: Choice
  names: string[]
  settings: Settings
  /** Play alone against the computer. */
  bot?: Level
  /** The daily challenge, which has its own dice. */
  daily?: DailyInfo
  /** Someone else's run against the clock to repeat. */
  challenge?: Challenge
}

/** The computer always sits opposite. */
const BOT_SEAT: Seat = 1
/** It "types" for this long before it answers. */
const TYPING_MS = 1_100

/** Same-screen play and playing alone: the rules engine runs in the browser. */
export function useLocalGame() {
  const game = useRef<Game | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const bot = useRef<{ player: Bot; doing: string; timers: ReturnType<typeof setTimeout>[] } | null>(null)
  const [state, setState] = useState<Pick<Session, 'view' | 'at' | 'you' | 'wins' | 'daily' | 'run'> | null>(null)
  const [typing, setTyping] = useState(false)
  const last = useRef<{ setup: LocalSetupChoice; starter: number; category: Category; wins: number[]; counted: boolean; seed: number } | null>(null)

  const publish = useCallback(() => {
    clearTimeout(timer.current)
    const g = game.current
    if (!g || !last.current) return setState(null)
    const { daily, names } = last.current.setup
    const you = bot.current || names.length === 1 ? 0 : null
    const view = g.view(you)
    // Saved after every answer, because there is only one try.
    if (daily) saveDaily({ day: daily.day, category: view.category, chain: view.chain, rivals: daily.rivals, end: view.result && { reason: view.result.reason, letter: view.letter, missed: view.missed } })
    if (view.result && !last.current.counted) {
      last.current.counted = true
      last.current.wins = last.current.wins.map((n, seat) => n + Number(seat === view.result!.winner))
    }
    setState({ view, at: performance.now(), you, wins: last.current.wins, daily, run: names.length === 1 && !bot.current && !daily ? { seed: last.current.seed, rival: last.current.setup.challenge ?? null } : undefined })
    if (g.nextDeadline !== null) {
      timer.current = setTimeout(() => { g.tick(); publish() }, Math.max(0, g.nextDeadline - Date.now()) + 5)
    }
    think(g)
  }, [])

  /** Lets the computer plan its next move, once per situation. */
  const think = (g: Game) => {
    const b = bot.current
    if (!b) return
    const { turn, phase, chain, letter, notice, rule, players } = g.view(null)
    const now = `${turn}-${phase}-${chain.length}-${letter}-${notice?.n}-${rule?.id}-${players[BOT_SEAT].letters}`
    if (now === b.doing) return
    b.doing = now
    b.timers.forEach(clearTimeout)
    setTyping(false)
    const move: BotMove | null = b.player.move(g)
    if (!move) return
    const wait = Math.max(0, move.wait)
    b.timers = [setTimeout(() => {
      if (game.current !== g) return
      g.act(BOT_SEAT, move.action)
      // A refused action must not leave it staring at the same situation.
      b.doing = ''
      publish()
    }, wait)]
    if (move.action.type === 'submit') b.timers.push(setTimeout(() => setTyping(true), Math.max(0, wait - TYPING_MS)))
  }

  const start = useCallback(async (setup: LocalSetupChoice, starter = 0) => {
    const { settings, bot: level } = setup
    const before = last.current
    const book = setup.category === SURPRISE ? await getSurprise(before?.category ?? null) : await getBook(setup.category)
    const detours = await getDetours(book.category, settings)
    const names = level ? [setup.names[0], BOTS[level].name] : setup.names
    const seed = setup.challenge?.seed ?? Math.floor(Math.random() * MAX_SEED)
    last.current = { setup, starter, category: book.category, wins: before?.setup === setup && !matchWon(settings, before.wins) ? before.wins : names.map(() => 0), counted: false, seed }
    bot.current?.timers.forEach(clearTimeout)
    bot.current = level ? { player: new Bot(BOT_SEAT, level), doing: '', timers: [] } : null
    game.current = setup.daily ? dailyGame(book, setup.daily.day, names[0]) : new Game(book, { mode: names.length === 1 || level ? 'solo' : 'local', names, settings, detours, starter: starter as Seat, random: names.length === 1 ? seeded(seed) : undefined, bots: level ? [null, level] : undefined })
    publish()
  }, [publish])

  /** The same players and settings again, with the next player starting. */
  const again = useCallback(async () => {
    if (last.current) await start(last.current.setup, (last.current.starter + 1) % (last.current.wins.length))
  }, [start])

  const act = useCallback(async (action: Action): Promise<Reply> => {
    const g = game.current
    if (!g) return { ok: false, error: 'No game is running.' }
    // Everyone shares the device, so a review always comes from the others.
    const { turn } = g.view(null)
    const reply = g.act(bot.current ? 0 : action.type === 'review' ? g.standing.find((seat) => seat !== turn)! : turn, action)
    publish()
    return reply
  }, [publish])

  const draft = useCallback((text: string) => {
    const g = game.current
    if (g && !g.over) g.act(bot.current ? 0 : g.view(null).turn, { type: 'draft', text })
  }, [])

  const stop = useCallback(() => {
    game.current = null
    last.current = null
    bot.current?.timers.forEach(clearTimeout)
    bot.current = null
    publish()
  }, [publish])

  useEffect(() => () => {
    clearTimeout(timer.current)
    bot.current?.timers.forEach(clearTimeout)
  }, [])

  const session: Session | null = state && { ...state, act, draft, typing }
  return { session, start, again, stop }
}
