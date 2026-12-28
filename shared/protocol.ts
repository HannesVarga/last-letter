import type { Action, GameView, Reply, Seat } from './engine.ts'
import type { Category } from './pack.ts'

export const CODE_LENGTH = 8
/** No 0/O, 1/I/L: codes get read aloud. */
export const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
/** How long a disconnected player's seat is kept. */
export const RECONNECT_MS = 60_000

export interface RoomView {
  code: string
  you: Seat
  names: [string | null, string | null]
  connected: [boolean, boolean]
  category: Category
  /** Who makes the first move of the next game. */
  starter: Seat
  game: GameView | null
  /** Set when a player left mid-game; such games are not recorded. */
  abandonedBy: string | null
}

export interface Ticket {
  code: string
  /** Proves ownership of a seat when reconnecting. Never shown to the opponent. */
  token: string
}

export type JoinReply = { ok: true; ticket: Ticket } | { ok: false; error: string }

export interface ClientEvents {
  create: (name: string, reply: (r: JoinReply) => void) => void
  join: (code: string, name: string, reply: (r: JoinReply) => void) => void
  resume: (ticket: Ticket, reply: (r: JoinReply) => void) => void
  category: (category: Category, reply: (r: Reply) => void) => void
  start: (reply: (r: Reply) => void) => void
  act: (action: Action, reply: (r: Reply) => void) => void
  lobby: (reply: (r: Reply) => void) => void
  leave: () => void
}

export interface ServerEvents {
  room: (room: RoomView) => void
  /** The room no longer exists. */
  closed: (reason: string) => void
}

export interface Artwork {
  url: string | null
  /** Who to credit, and where the picture comes from. */
  credit?: string
  link?: string
}

export function cleanName(raw: unknown): string {
  return String(raw ?? '').replace(/[\p{C}]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 18)
}

export function cleanCode(raw: unknown): string {
  return String(raw ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, CODE_LENGTH)
}
