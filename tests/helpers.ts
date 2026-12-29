import { readFileSync } from 'node:fs'
import { AnswerBook } from '../shared/answers.ts'
import { Game, type Action, type GameOptions, type Seat } from '../shared/engine.ts'
import type { Category, PackEntry } from '../shared/pack.ts'

export const realBook = (category: Category) => new AnswerBook(JSON.parse(readFileSync(`data/packs/${category}.json`, 'utf8')))
export const tinyBook = (category: Category, entries: PackEntry[]) => new AnswerBook({ category, built: 'test', entries })

/** A game with a hand-cranked clock. */
export function play(book: AnswerBook, options: Partial<GameOptions> = {}) {
  let clock = 1_000_000
  const game = new Game(book, { mode: 'online', names: ['Ada', 'Bo'], first: null, now: () => clock, random: () => 0, ...options })
  const act = (action: Action, seat: Seat = game.view(null).turn) => game.act(seat, action)
  return {
    game,
    act,
    say: (text: string) => { act({ type: 'submit', text }); return game.view(null) },
    wait: (ms: number) => { clock += ms; game.tick() },
    get v() { return game.view(null) },
    /** The clock players see; the one against stalling stays hidden until its last seconds. */
    get clock() { const { timer } = game.view(null); return timer?.quiet ? null : timer },
  }
}
