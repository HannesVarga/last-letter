import type { AnswerBook } from './answers.ts'
import { Bot } from './bot.ts'
import { Game, type ChainEntry, type Level } from './engine.ts'
import { CATEGORIES, type Category } from './pack.ts'
import { TOGETHER } from './settings.ts'

/** Days since 1970 on this player's own calendar, so the challenge changes at their midnight. */
export const dayOf = (at: Date = new Date()): number => Date.UTC(at.getFullYear(), at.getMonth(), at.getDate()) / 86_400_000

/** The day of challenge number 1: 29 December 2026. */
export const FIRST_DAY = 20_816
export const numberOf = (day: number): number => day - FIRST_DAY + 1

/** Milliseconds until the next challenge. */
export function untilTomorrow(at: Date = new Date()): number {
  return new Date(at.getFullYear(), at.getMonth(), at.getDate() + 1).getTime() - at.getTime()
}

/** Small and seedable, so everyone gets the same "random" challenge. */
export function seeded(seed: number): () => number {
  let a = Math.imul(seed + 1, 0x9e3779b1) | 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296
  }
}

/** The challenge started with these six. The others join on 1 January 2027, at midnight rather than halfway through someone's day. */
const FIRST_SIX: readonly Category[] = ['footballers', 'actors', 'movies', 'countries', 'capitals', 'artists']
const ALL_FROM = FIRST_DAY + 3

/** Every category once per round, in a new order each time and never twice in a row. */
export function categoryOf(day: number): Category {
  const categories = day < ALL_FROM ? FIRST_SIX : CATEGORIES
  const size = categories.length
  const round = Math.floor(day / size)
  const order = (n: number) => {
    const random = seeded(n)
    return categories.map((c) => ({ c, at: random() })).sort((a, b) => a.at - b.at).map(({ c }) => c)
  }
  const list = order(round)
  if (list[0] === order(round - 1)[size - 1]) list.splice(0, 2, list[1], list[0])
  return list[day - round * size]
}

/** What everyone plays on this day. The game draws its first and any new letters from the same dice. */
export function dailyGame(book: AnswerBook, day: number, name: string, now?: () => number): Game {
  return new Game(book, { mode: 'solo', names: [name], settings: TOGETHER, random: seeded(day), now })
}

/** Seconds a computer spends typing one letter. */
const TYPING = 0.14

/** Lets a computer play the challenge in no time at all, and returns how far it got. */
export function rivalScore(book: AnswerBook, day: number, level: Level): number {
  let clock = 0
  const game = dailyGame(book, day, level, () => clock)
  const bot = new Bot(0, level, seeded(day * 7 + level.length))
  while (!game.over) {
    const move = bot.move(game)
    if (!move) break
    clock += move.wait + (move.action.type === 'submit' ? move.action.text.length * TYPING * 1_000 : 0)
    if (!game.tick()) game.act(0, move.action)
  }
  return game.view(0).chain.length
}

/** The result as others may see it: how it went, without giving any answers away. */
export function shareText({ day, category, chain, streak, beaten, url }: { day: number; category: string; chain: ChainEntry[]; streak: number; beaten: string | null; url: string }): string {
  const marks = chain.map((e) => (e.rare ? '💎' : (e.ms ?? 0) < 5_000 ? '🟩' : (e.ms ?? 0) < 10_000 ? '🟨' : '🟥'))
  const rows = Array.from({ length: Math.ceil(marks.length / 10) }, (_, i) => marks.slice(i * 10, i * 10 + 10).join(''))
  return [
    `Last Letter Daily #${numberOf(day)} · ${category}`,
    `🔗 ${chain.length} in a row${beaten ? ` · beat ${beaten}` : ''}${streak > 1 ? ` · 🔥 ${streak} days` : ''}`,
    ...rows,
    url,
  ].join('\n')
}
