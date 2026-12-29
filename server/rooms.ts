import { randomBytes, randomInt } from 'node:crypto'
import type { AnswerBook } from '../shared/answers.ts'
import { Game, MAX_PLAYERS, MIN_PLAYERS, WATCHING, type Action, type Reply, type Seat } from '../shared/engine.ts'
import { CATEGORIES, isChoice, SURPRISE, type Category, type Choice } from '../shared/pack.ts'
import { CLASSIC, cleanSettings, detoursFor, matchWon, type Settings } from '../shared/settings.ts'
import { CODE_ALPHABET, CODE_LENGTH, REACTION_MS, REACTIONS, RECONNECT_MS, type RoomView, type Ticket } from '../shared/protocol.ts'

interface Player {
  name: string
  token: string
  connection: string | null
  dropTimer: NodeJS.Timeout | null
  /** Seat in the current game, or null for someone who joined after it started. */
  seat: Seat | null
  watching: boolean
  wins: number
  /** Wants another game. */
  rematch: boolean
  reactedAt: number
}

const OK: Reply = { ok: true }
const no = (error: string): Reply => ({ ok: false, error })

export interface RoomHooks {
  book: (category: Category) => Promise<AnswerBook>
  /** Sends the room to one connection. */
  send: (connection: string, view: RoomView) => void
  close: (connection: string, reason: string) => void
  typing: (connection: string) => void
  react: (connection: string, place: Seat, reaction: number) => void
  reconnectMs?: number
  /** For tests: the first letter, or null to let the first player choose. */
  first?: string | null
}

export class Room {
  readonly code: string
  touched = Date.now()
  private readonly hooks: RoomHooks
  /** Everyone in the room. The first one is the host. */
  private players: Player[] = []
  private category: Choice = 'footballers'
  /** What the last surprise was, so the next one is different. */
  private lastDrawn: Category | null = null
  private settings: Settings = CLASSIC
  private starter: Seat = 0
  private game: Game | null = null
  /** Whether the winner of this game already got their point. */
  private counted = false
  private typedAt = 0
  private starting = false
  private abandonedBy: string | null = null
  private timer: NodeJS.Timeout | null = null

  constructor(code: string, hooks: RoomHooks) {
    this.code = code
    this.hooks = hooks
  }

  get empty(): boolean {
    return !this.players.length
  }

  /** Adds someone to the room, or returns null when it is full. */
  join(name: string, connection: string): Ticket | null {
    if (this.players.length >= MAX_PLAYERS) return null
    const taken = new Set(this.players.map((p) => p.name))
    const free = (options: string[]) => options.find((n) => !taken.has(n))!
    const numbers = [1, 2, 3, 4]
    const shown = name
      ? free([name, ...numbers.slice(1).map((n) => `${name.slice(0, 16)} ${n}`)])
      : free([...numbers.slice(this.players.length), ...numbers].map((n) => `Guest ${n}`))
    const token = randomBytes(18).toString('base64url')
    this.players.push({ name: shown, token, connection, dropTimer: null, seat: null, watching: !!this.game && !this.game.over, wins: 0, rematch: false, reactedAt: 0 })
    this.abandonedBy = null
    this.broadcast()
    return { code: this.code, token }
  }

  /** Gives a returning player their seat back. Returns the connection it replaced. */
  resume(token: string, connection: string): { replaced: string | null } | null {
    const player = this.players.find((p) => p.token === token)
    if (!player) return null
    const replaced = player.connection !== connection ? player.connection : null
    if (player.dropTimer) clearTimeout(player.dropTimer)
    player.dropTimer = null
    player.connection = connection
    this.broadcast()
    return { replaced }
  }

  disconnected(connection: string) {
    const player = this.find(connection)
    if (!player) return
    player.connection = null
    // The countdown keeps running, so dropping out cannot be used to pause it.
    player.dropTimer = setTimeout(() => this.remove(player), this.hooks.reconnectMs ?? RECONNECT_MS)
    this.broadcast()
  }

  leave(connection: string) {
    const player = this.find(connection)
    if (player) this.remove(player)
  }

  setCategory(connection: string, category: unknown): Reply {
    if (!this.isHost(connection)) return no('Only the host picks the category.')
    if (this.game && !this.game.over) return no('The game has already started.')
    if (!isChoice(category)) return no('Unknown category.')
    this.category = category
    // Load it now, so the game starts without a wait.
    if (this.category !== SURPRISE) void this.hooks.book(this.category).catch(() => {})
    this.broadcast()
    return OK
  }

  setSettings(connection: string, settings: unknown): Reply {
    if (!this.isHost(connection)) return no('Only the host changes the settings.')
    if (this.game && !this.game.over) return no('The game has already started.')
    const { match } = this.settings
    this.settings = cleanSettings(settings)
    // Wins from before were not part of this match.
    if (this.settings.match !== match) for (const p of this.players) p.wins = 0
    this.broadcast()
    return OK
  }

  async start(connection: string): Promise<Reply> {
    if (!this.isHost(connection)) return no('Only the host can start the game.')
    if (this.starting || (this.game && !this.game.over)) return no('The game has already started.')
    if (this.players.length < MIN_PLAYERS) return no('Wait for someone to join.')
    this.starting = true
    try {
      const { settings } = this
      const others = CATEGORIES.filter((c) => c !== this.lastDrawn)
      const category = this.category === SURPRISE ? others[randomInt(others.length)] : this.category
      this.lastDrawn = category
      const [book, ...detours] = await Promise.all([category, ...detoursFor(settings).filter((c) => c !== category)].map(this.hooks.book))
      if (this.players.length < MIN_PLAYERS) return no('Everyone else left.')
      this.players.forEach((p, i) => Object.assign(p, { seat: i, watching: false, rematch: false }))
      this.counted = false
      if (matchWon(settings, this.players.map((p) => p.wins))) for (const p of this.players) p.wins = 0
      this.game = new Game(book, { mode: 'online', names: this.players.map((p) => p.name), starter: this.starter, settings, detours, first: this.hooks.first })
      this.starter = ((this.starter + 1) % this.players.length) as Seat
      this.abandonedBy = null
    } finally {
      this.starting = false
    }
    this.broadcast()
    return OK
  }

  act(connection: string, action: Action): Reply {
    const player = this.find(connection)
    if (!player) return no('You are not in this room.')
    if (!this.game) return no('The game has not started.')
    if (player.seat === null) return no('You are watching this game. You can play in the next one.')
    const reply = this.game.act(player.seat, action)
    this.broadcast()
    return reply
  }

  /** Remembers what the player on turn has typed so far, and lets the others know that they are typing. */
  draft(connection: string, text: string) {
    const player = this.find(connection)
    if (!player || player.seat === null || !this.game || this.game.over || this.game.view(null).turn !== player.seat) return
    this.game.act(player.seat, { type: 'draft', text })
    const now = Date.now()
    if (!text || now - this.typedAt < 900) return
    this.typedAt = now
    for (const p of this.players) if (p !== player && p.connection) this.hooks.typing(p.connection)
  }

  react(connection: string, reaction: unknown) {
    const player = this.find(connection)
    if (!player || !this.game || !Number.isInteger(reaction) || !(REACTIONS[reaction as number])) return
    const now = Date.now()
    if (now - player.reactedAt < REACTION_MS) return
    player.reactedAt = now
    const place = this.players.indexOf(player) as Seat
    for (const p of this.players) if (p.connection) this.hooks.react(p.connection, place, reaction as number)
  }

  /** Tells the host that this player would like another game. */
  askRematch(connection: string): Reply {
    const player = this.find(connection)
    if (!player) return no('You are not in this room.')
    if (!this.game?.over) return no('The game is still running.')
    player.rematch = true
    this.broadcast()
    return OK
  }

  /** Back to the lobby after a finished game. */
  toLobby(connection: string): Reply {
    if (!this.find(connection)) return no('You are not in this room.')
    if (this.game && !this.game.over) return no('The game is still running.')
    this.endGame()
    this.broadcast()
    return OK
  }

  dispose(reason: string) {
    if (this.timer) clearTimeout(this.timer)
    for (const p of this.players) {
      if (p.dropTimer) clearTimeout(p.dropTimer)
      if (p.connection) this.hooks.close(p.connection, reason)
    }
    this.players = []
  }

  private find(connection: string): Player | undefined {
    return this.players.find((p) => p.connection === connection)
  }

  private isHost(connection: string): boolean {
    return this.players[0]?.connection === connection
  }

  private endGame() {
    this.game = null
    for (const p of this.players) Object.assign(p, { seat: null, watching: false, rematch: false })
  }

  private remove(player: Player) {
    const place = this.players.indexOf(player)
    if (place < 0) return
    if (player.dropTimer) clearTimeout(player.dropTimer)
    this.players.splice(place, 1)
    // Whoever was next keeps the first move, and the next in line becomes the host.
    if (place < this.starter) this.starter = (this.starter - 1) as Seat
    if (this.starter >= this.players.length) this.starter = 0
    if (this.game && !this.game.over && player.seat !== null && this.game.standing.includes(player.seat)) {
      this.game.leave(player.seat)
      // A win counts only if someone was beaten, not when everyone else just left.
      if (this.game.over && this.game.view(null).players.every((p) => !p.out || p.out.reason === 'left')) {
        this.abandonedBy = player.name
        this.endGame()
      }
    }
    this.broadcast()
  }

  /** The winner gets one point, however often the result is sent. */
  private count() {
    const result = this.game?.view(null).result
    if (!result || this.counted) return
    this.counted = true
    const winner = result.winner === null ? undefined : this.players.find((p) => p.seat === result.winner)
    if (winner) winner.wins++
  }

  private broadcast() {
    this.touched = Date.now()
    this.count()
    this.schedule()
    this.players.forEach((p, i) => {
      if (p.connection) this.hooks.send(p.connection, this.view(p, i as Seat))
    })
  }

  /** Wakes up exactly when the countdown or a review runs out. */
  private schedule() {
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
    const at = this.game?.nextDeadline ?? null
    if (at === null || this.game?.over) return
    this.timer = setTimeout(() => {
      this.game?.tick()
      this.broadcast()
    }, Math.max(0, at - Date.now()) + 5)
  }

  private view(player: Player, place: Seat): RoomView {
    const places = Array.from({ length: MAX_PLAYERS }, (_, i) => this.players[i])
    const shown = player.seat !== null || player.watching ? this.game : null
    return {
      code: this.code,
      you: place,
      names: places.map((p) => p?.name ?? null),
      connected: places.map((p) => !!p?.connection),
      category: this.category,
      settings: this.settings,
      starter: this.starter,
      game: shown?.view(player.seat ?? WATCHING) ?? null,
      playing: player.seat,
      away: this.players.flatMap((p) => (p.seat !== null && !p.connection ? [p.seat] : [])),
      wins: this.players.map((p) => p.wins),
      rematch: this.players.map((p) => p.rematch),
      seats: this.players.map((p) => p.seat),
      abandonedBy: this.abandonedBy,
    }
  }
}

const MAX_ROOMS = 5_000
const IDLE_MS = 2 * 60 * 60_000

export class Rooms {
  private readonly rooms = new Map<string, Room>()
  private readonly hooks: RoomHooks

  constructor(hooks: RoomHooks) {
    this.hooks = hooks
  }

  create(): Room | null {
    if (this.rooms.size >= MAX_ROOMS) return null
    let code: string
    do code = Array.from({ length: CODE_LENGTH }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('')
    while (this.rooms.has(code))
    const room = new Room(code, this.hooks)
    this.rooms.set(code, room)
    return room
  }

  get(code: string): Room | undefined {
    return this.rooms.get(code)
  }

  get size(): number {
    return this.rooms.size
  }

  sweep() {
    for (const [code, room] of this.rooms) {
      if (!room.empty && Date.now() - room.touched < IDLE_MS) continue
      room.dispose('This room was closed because nobody was playing.')
      this.rooms.delete(code)
    }
  }
}
