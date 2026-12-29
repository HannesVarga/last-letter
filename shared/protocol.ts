import type { Action, GameView, Reply, Seat } from './engine.ts'
import type { Choice } from './pack.ts'
import type { Settings } from './settings.ts'

/** Short enough to say out loud. Guessing one of 17 million takes far longer than a room lives. */
export const CODE_LENGTH = 5
/** No 0/O or 1/I/L, because codes get read aloud, and no vowels, so they never spell a word. */
export const CODE_ALPHABET = 'BCDFGHJKMNPQRSTVWXYZ23456789'
/** How long a disconnected player's seat is kept. */
export const RECONNECT_MS = 60_000

export const REACTIONS = ['👏', '😂', '😮', '🔥', '😭', '😈'] as const
/** Between two reactions of the same player. */
export const REACTION_MS = 400

export interface RoomView {
  code: string
  /** Your place in the room. The first one is the host. */
  you: Seat
  /** One entry per place, null while it is free. */
  names: (string | null)[]
  connected: boolean[]
  category: Choice
  settings: Settings
  /** Who makes the first move of the next game. */
  starter: Seat
  game: GameView | null
  /** Your seat in that game, or null if you joined later and are watching. */
  playing: Seat | null
  /** Seats in that game whose player has lost connection. */
  away: Seat[]
  /** Games won in this room, by place. */
  wins: number[]
  /** Who has asked for another game, by place. */
  rematch: boolean[]
  /** The seat of each place in the current game. */
  seats: (Seat | null)[]
  /** Set when a game stopped because someone left; such games are not recorded. */
  abandonedBy: string | null
}

export interface Ticket {
  code: string
  /** Proves ownership of a seat when reconnecting. Never shown to the others. */
  token: string
}

export type JoinReply = { ok: true; ticket: Ticket } | { ok: false; error: string }

export interface ClientEvents {
  create: (name: string, reply: (r: JoinReply) => void) => void
  join: (code: string, name: string, reply: (r: JoinReply) => void) => void
  resume: (ticket: Ticket, reply: (r: JoinReply) => void) => void
  category: (category: Choice, reply: (r: Reply) => void) => void
  settings: (settings: Settings, reply: (r: Reply) => void) => void
  start: (reply: (r: Reply) => void) => void
  act: (action: Action, reply: (r: Reply) => void) => void
  lobby: (reply: (r: Reply) => void) => void
  /** Asks the host for another game. */
  rematch: (reply: (r: Reply) => void) => void
  /** What is in the text field of the player whose turn it is. The others only learn that they are typing. */
  draft: (text: string) => void
  react: (reaction: number) => void
  leave: () => void
}

export interface ServerEvents {
  room: (room: RoomView) => void
  /** The player on turn is typing. */
  typing: () => void
  /** Someone reacted: their place in the room and which of REACTIONS. */
  reaction: (place: Seat, reaction: number) => void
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
