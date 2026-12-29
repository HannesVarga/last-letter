import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { Bot, LEVELS } from '../shared/bot.ts'
import { Game, type Level } from '../shared/engine.ts'
import { CATEGORIES, type Category } from '../shared/pack.ts'
import type { Settings } from '../shared/settings.ts'
import { realBook } from './helpers.ts'

const books = new Map<Category, ReturnType<typeof realBook>>()
const book = (c: Category) => books.get(c) ?? books.set(c, realBook(c)).get(c)!

/** Two computers play until one wins. */
function match(category: Category, levels: [Level, Level], settings: Partial<Settings> = {}, start = 1, limit = 4_000) {
  let seed = start * 7919
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647
  let now = 1_000_000
  const game = new Game(book(category), { mode: 'solo', names: ['A', 'B'], bots: levels, settings, detours: [book('countries'), book('capitals')], now: () => now, random })
  const bots = levels.map((level, seat) => new Bot(seat as 0 | 1, level, random))
  let refused = 0
  for (let steps = 0; !game.over && steps < limit; steps++) {
    const { turn } = game.view(null)
    const move = bots[turn].move(game)
    assert.ok(move, `nothing to do in ${game.view(null).phase}`)
    const until = now + Math.max(0, move.wait)
    while (!game.over && game.nextDeadline !== null && game.nextDeadline < until) {
      now = game.nextDeadline
      game.tick()
    }
    now = Math.max(now, until)
    if (!game.over && game.view(null).turn === turn && !game.act(turn, move.action).ok) refused++
  }
  return { view: game.view(null), refused }
}

describe('the computer', () => {
  test('finishes a game in every category at every level', () => {
    for (const category of CATEGORIES) for (const level of LEVELS) {
      const { view } = match(category, [level, 'easy'])
      assert.ok(view.result, `${category}, ${level}`)
      assert.equal(new Set(view.chain.map((e) => e.id)).size, view.chain.length, 'no answer twice')
      assert.equal(view.chain.some((e) => e.corrected || e.approved), false, 'and none misspelled')
    }
  })

  test('copes with every chaos mode, short clocks and several lives', () => {
    for (let i = 1; i <= 12; i++) assert.ok(match(i % 2 ? 'countries' : 'movies', ['medium', 'medium'], { chaos: 1, time: i % 3 ? 10 : 0, speedup: i % 3 > 0, lives: 1 + (i % 3) }, i).view.result, `game ${i}`)
  })

  test('better levels win', () => {
    const wins = (a: Level, b: Level) => Array.from({ length: 10 }, (_, i) => match('countries', [a, b], {}, i + 1).view.result!.winner).filter((w) => w === 1).length
    assert.ok(wins('easy', 'medium') >= 6)
    assert.ok(wins('medium', 'hard') >= 7)
  })

  test('two champions run out of countries, and the game still ends', () => {
    for (const start of [1, 2, 3]) assert.ok(match('countries', ['hard', 'hard'], {}, start).view.result)
  })

  test('takes the player’s word for an unknown answer', () => {
    const game = new Game(book('movies'), { mode: 'solo', names: ['Ada', 'Turbo'], bots: [null, 'hard'], first: null })
    game.act(0, { type: 'submit', text: 'My Own Garage Demo Qx' })
    assert.deepEqual(game.act(0, { type: 'propose', proof: '' }), { ok: true })
    const view = game.view(0)
    assert.deepEqual([view.phase, view.turn, view.chain[0].approved, view.players[1].bot], ['play', 1, true, 'hard'])
  })
})
