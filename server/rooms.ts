import { randomBytes, randomInt } from 'node:crypto'
import type { AnswerBook } from '../shared/answers.ts'
import { Game, other, type Action, type Reply, type Seat } from '../shared/engine.ts'
import { CATEGORIES, type Category } from '../shared/pack.ts'
import { CODE_ALPHABET, CODE_LENGTH, RECONNECT_MS, type RoomView, type Ticket } from '../shared/protocol.ts'

interface Player {
  name: string
  token: string
  connection: string | null
  dropTimer: NodeJS.Timeout | null
}

const OK: Reply = { ok: true }
const no = (error: string): Reply => ({ ok: false, error })

export interface RoomHooks {
  book: (category: Category) => Promise<AnswerBook>
  /** Sends the room to one connection. */
  send: (connection: string, view: RoomView) => void
  close: (connection: string, reason: string) => void
  reconnectMs?: number
}

export class Room {
  readonly code: string
  touched = Date.now()
  private readonly hooks: RoomHooks
  private players: [Player | null, Player | null] = [null, null]
  private category: Category = 'footballers'
  private starter: Seat = 0
  private game: Game | null = null
  private starting = false
  private abandonedBy: string | null = null
  private timer: NodeJS.Timeout | null = null

  constructor(code: string, hooks: RoomHooks) {
    this.code = code
    this.hooks = hooks
  }

  get empty(): boolean {
    return !this.players[0] && !this.players[1]
  }

  seat(name: string, connection: string): Ticket | null {
    const seat = this.players.findIndex((p) => !p)
    if (seat < 0) return null
    const token = randomBytes(18).toString('base64url')
    const opponent = this.players[seat === 0 ? 1 : 0]?.name
    let shown = name || (opponent === 'Guest 1' || (seat === 1 && opponent !== 'Guest 2') ? 'Guest 2' : 'Guest 1')
    if (shown === opponent) shown = `${shown.slice(0, 16)} 2`
    this.players[seat] = { name: shown, token, connection, dropTimer: null }
    this.abandonedBy = null
    this.broadcast()
    return { code: this.code, token }
  }

  /** Gives a returning player their seat back. Returns the connection it replaced. */
  resume(token: string, connection: string): { replaced: string | null } | null {
    const player = this.players.find((p) => p?.token === token)
    if (!player) return null
    const replaced = player.connection !== connection ? player.connection : null
    if (player.dropTimer) clearTimeout(player.dropTimer)
    player.dropTimer = null
    player.connection = connection
    this.broadcast()
    return { replaced }
  }

  disconnected(connection: string) {
    const seat = this.seatOf(connection)
    if (seat === null) return
    const player = this.players[seat]!
    player.connection = null
    // The countdown keeps running, so dropping out cannot be used to pause it.
    player.dropTimer = setTimeout(() => this.remove(seat), this.hooks.reconnectMs ?? RECONNECT_MS)
    this.broadcast()
  }

  leave(connection: string) {
    const seat = this.seatOf(connection)
    if (seat !== null) this.remove(seat)
  }

  setCategory(connection: string, category: unknown): Reply {
    if (this.seatOf(connection) !== 0) return no('Only the host picks the category.')
    if (this.game && !this.game.over) return no('The game has already started.')
    if (!CATEGORIES.includes(category as Category)) return no('Unknown category.')
    this.category = category as Category
    // Load it now, so the game starts without a wait.
    void this.hooks.book(this.category).catch(() => {})
    this.broadcast()
    return OK
  }

  async start(connection: string): Promise<Reply> {
    if (this.seatOf(connection) !== 0) return no('Only the host can start the game.')
    if (this.starting || (this.game && !this.game.over)) return no('The game has already started.')
    if (!this.players[0] || !this.players[1]) return no('Wait for your opponent to join.')
    this.starting = true
    try {
      const book = await this.hooks.book(this.category)
      const [a, b] = this.players
      if (!a || !b) return no('Your opponent left.')
      this.game = new Game(book, { mode: 'online', names: [a.name, b.name], starter: this.starter })
      this.starter = other(this.starter)
      this.abandonedBy = null
    } finally {
      this.starting = false
    }
    this.broadcast()
    return OK
  }

  act(connection: string, action: Action): Reply {
    const seat = this.seatOf(connection)
    if (seat === null) return no('You are not in this room.')
    if (!this.game) return no('The game has not started.')
    const reply = this.game.act(seat, action)
    this.broadcast()
    return reply
  }

  /** Back to the lobby after a finished game. */
  toLobby(connection: string): Reply {
    if (this.seatOf(connection) === null) return no('You are not in this room.')
    if (this.game && !this.game.over) return no('The game is still running.')
    this.game = null
    this.broadcast()
    return OK
  }

  dispose(reason: string) {
    if (this.timer) clearTimeout(this.timer)
    for (const p of this.players) {
      if (p?.dropTimer) clearTimeout(p.dropTimer)
      if (p?.connection) this.hooks.close(p.connection, reason)
    }
    this.players = [null, null]
  }

  private seatOf(connection: string): Seat | null {
    const seat = this.players.findIndex((p) => p?.connection === connection)
    return seat < 0 ? null : (seat as Seat)
  }

  private remove(seat: Seat) {
    const player = this.players[seat]
    if (!player) return
    if (player.dropTimer) clearTimeout(player.dropTimer)
    this.players[seat] = null
    if (this.game && !this.game.over) {
      this.abandonedBy = player.name
      this.game = null
    }
    // The remaining player becomes the host.
    if (seat === 0 && this.players[1]) this.players = [this.players[1], null]
    this.starter = 0
    this.broadcast()
  }

  private broadcast() {
    this.touched = Date.now()
    this.schedule()
    this.players.forEach((p, seat) => {
      if (p?.connection) this.hooks.send(p.connection, this.view(seat as Seat))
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

  private view(seat: Seat): RoomView {
    const [a, b] = this.players
    return {
      code: this.code,
      you: seat,
      names: [a?.name ?? null, b?.name ?? null],
      connected: [!!a?.connection, !!b?.connection],
      category: this.category,
      starter: this.starter,
      game: this.game?.view(seat) ?? null,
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
