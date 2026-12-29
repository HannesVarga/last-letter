import assert from 'node:assert/strict'
import { beforeEach, describe, test } from 'node:test'
import { Bot } from '../shared/bot.ts'
import { categoryOf, dailyGame, dayOf, FIRST_DAY, numberOf, rivalScore, seeded, shareText, untilTomorrow } from '../shared/daily.ts'
import { gainOf, LETTER_COST_MS, READY_MS, TOGETHER_MS } from '../shared/engine.ts'
import { CATEGORIES } from '../shared/pack.ts'
import { cleanSettings, settingsSummary, TOGETHER } from '../shared/settings.ts'
import { play, realBook, tinyBook } from './helpers.ts'

const countries = realBook('countries')
const team = (names = ['Ada', 'Bo'], more = {}) => play(countries, { settings: TOGETHER, names, first: 'S', ...more })
const alone = (more = {}) => team(['Ada'], { mode: 'solo', ...more })

describe('a shared clock', () => {
  test('starts at a minute after a moment to get ready, and every answer adds time', () => {
    const g = team()
    assert.equal(g.v.timer!.left, TOGETHER_MS + READY_MS)
    g.wait(READY_MS + 10_000)
    const v = g.say('Sweden')
    assert.deepEqual([v.timer!.left, v.chain[0].gain, v.turn, v.letter], [56_000, 6, 1, 'N'])
    assert.match(v.notice!.text, /Sweden! 6 seconds more/)
  })

  test('answering during the first moment gives no head start', () => {
    assert.equal(team().say('Sweden').timer!.left, TOGETHER_MS + 6_000)
  })

  test('adds less as the chain grows, and more for a rare answer', () => {
    assert.deepEqual([0, 9, 10, 25, 39, 40, 400].map((n) => gainOf(n, false)), [6, 6, 5, 4, 3, 2, 2])
    assert.equal(gainOf(0, true), 9)
    const g = play(tinyBook('footballers', [['Q1', 'Pelé', 160], ['Q2', 'Emil Nobody', 3], ['Q3', 'Yaya', 90]]), { settings: TOGETHER, first: 'P' })
    g.say('Pelé')
    assert.match(g.say('Emil Nobody').notice!.text, /A deep cut: 9 seconds more/)
  })

  test('ends for everyone when it runs out, without a winner', () => {
    const g = team(['Ada', 'Bo', 'Cy'])
    g.say('Sweden')
    g.wait(TOGETHER_MS + 6_000)
    const { result, phase, missed, players } = g.v
    assert.deepEqual([phase, result], ['over', { winner: null, loser: 1, reason: 'timeout' }])
    assert.equal(missed!.letter, 'N')
    assert.ok(players.every((p) => !p.out))
  })

  test('what is typed when it runs out still counts, and buys a few seconds', () => {
    const g = team()
    g.act({ type: 'draft', text: 'Sweden' })
    g.wait(TOGETHER_MS + READY_MS)
    assert.deepEqual([g.v.phase, g.v.chain.length, g.v.timer!.left], ['play', 1, 6_000])
  })

  test('wrong answers cost nothing but time', () => {
    const g = team()
    for (const t of ['Sxxxx', 'Syyyy', 'Szzzz', 'Swwww']) g.say(t)
    assert.deepEqual([g.v.timer!.penalty, g.v.timer!.left], [false, TOGETHER_MS + READY_MS])
  })

  test('a new letter costs ten seconds, if there are that many', () => {
    const g = team()
    assert.equal(g.act({ type: 'random' }).ok, true)
    assert.notEqual(g.v.letter, 'S')
    assert.equal(g.v.turn, 0, 'and it is still your turn')
    assert.equal(g.v.timer!.left, TOGETHER_MS + READY_MS - LETTER_COST_MS)
    g.wait(READY_MS + TOGETHER_MS - LETTER_COST_MS * 2)
    const { letter } = g.v
    assert.match((g.act({ type: 'random' }) as { error: string }).error, /10 seconds/)
    assert.equal(g.v.letter, letter)
  })

  test('nobody can give up for the team, but alone you can stop', () => {
    const g = team()
    assert.equal(g.act({ type: 'give-up' }).ok, false)
    assert.equal(g.v.phase, 'play')
    const h = alone()
    h.say('Sweden')
    h.act({ type: 'give-up' })
    assert.deepEqual(h.v.result, { winner: null, loser: 0, reason: 'gave-up' })
  })

  test('when someone leaves, the others carry on with the time that is left', () => {
    const g = team(['Ada', 'Bo', 'Cy'])
    g.say('Sweden')
    g.wait(20_000)
    g.game.leave(1)
    assert.deepEqual([g.v.phase, g.v.turn, g.v.letter, g.v.timer!.left], ['play', 2, 'N', 46_000])
    g.game.leave(0)
    g.say('Norway')
    assert.equal(g.v.turn, 2, 'the last one plays on alone')
    g.game.leave(2)
    assert.equal(g.v.result!.winner, null)
  })

  test('one player is enough only against the clock', () => {
    assert.equal(alone().say('Sweden').turn, 0)
    assert.throws(() => play(countries, { names: ['Ada'], mode: 'solo' }))
    assert.throws(() => team(['Ada'], { mode: 'online' }))
  })

  test('its settings leave no room for anything else', () => {
    const clean = cleanSettings({ ...TOGETHER, lives: 5, chaos: 1, time: 10, prove: true, helps: 3 })
    assert.deepEqual(clean, TOGETHER)
    assert.equal(cleanSettings({ time: 10 }).together, false)
    assert.ok(settingsSummary(clean).includes('Team up'))
  })
})

describe('daily challenge', () => {
  test('changes at midnight on the player’s own calendar', () => {
    assert.equal(dayOf(new Date(2026, 11, 29, 0, 0, 1)), FIRST_DAY)
    assert.equal(dayOf(new Date(2026, 11, 29, 23, 59)), FIRST_DAY)
    assert.equal(numberOf(dayOf(new Date(2027, 0, 1))), 4)
    assert.equal(untilTomorrow(new Date(2026, 11, 29, 22, 30)), 90 * 60_000)
  })

  test('every category comes by equally often, never twice in a row', () => {
    // From the first full round with all of them.
    const start = Math.ceil((FIRST_DAY + 3) / CATEGORIES.length) * CATEGORIES.length
    const days = Array.from({ length: CATEGORIES.length * 60 }, (_, i) => categoryOf(start + i))
    for (const c of CATEGORIES) assert.equal(days.filter((d) => d === c).length, 60, c)
    days.forEach((c, i) => assert.notEqual(c, days[i + 1], `day ${i}`))
  })

  test('the first days keep the six categories they started with', () => {
    assert.deepEqual([0, 1, 2].map((i) => categoryOf(FIRST_DAY + i)), ['actors', 'capitals', 'footballers'])
    for (let i = 0; i < 40; i++) assert.notEqual(categoryOf(FIRST_DAY + i), categoryOf(FIRST_DAY + i + 1), `day ${i}`)
  })

  test('is the same for everyone, down to the new letters', () => {
    const run = () => {
      let now = 0
      const g = dailyGame(countries, 20_900, 'You', () => now)
      const letters = [g.view(0).letter]
      for (let i = 0; i < 3; i++) { now += 1_000; g.act(0, { type: 'random' }); letters.push(g.view(0).letter) }
      return letters
    }
    assert.deepEqual(run(), run())
    assert.notEqual(new Set(Array.from({ length: 12 }, (_, i) => dailyGame(countries, 20_900 + i, 'You').view(0).letter)).size, 1)
  })

  test('the computers always get the same score, and better ones usually more', () => {
    const scores = (level: 'easy' | 'medium' | 'hard') => [1, 2, 3, 4].map((d) => rivalScore(countries, FIRST_DAY + d, level))
    assert.deepEqual(scores('easy'), scores('easy'))
    const sum = (list: number[]) => list.reduce((a, b) => a + b, 0)
    assert.ok(sum(scores('easy')) < sum(scores('medium')) && sum(scores('medium')) < sum(scores('hard')))
  })

  test('playing alone, Turbo does not leave itself the hard letters', () => {
    const animals = realBook('animals')
    const total = (level: 'medium' | 'hard') => [1, 2, 3, 4, 5].reduce((sum, d) => sum + rivalScore(animals, FIRST_DAY + d, level), 0)
    assert.ok(total('medium') < total('hard'))
  })

  test('a computer against the clock does run out of time', () => {
    let now = 0
    const game = dailyGame(countries, FIRST_DAY, 'Rusty', () => now)
    const bot = new Bot(0, 'easy', seeded(1))
    for (let i = 0; i < 500 && !game.over; i++) {
      const move = bot.move(game)!
      now += move.wait
      if (!game.tick()) game.act(0, move.action)
    }
    assert.equal(game.over, true)
  })

  test('the shared result shows how it went without giving answers away', () => {
    const g = alone()
    g.wait(2_000)
    for (const t of ['Sweden', 'Norway', 'Yemen']) { g.say(t); g.wait(t === 'Sweden' ? 7_000 : 12_000) }
    const text = shareText({ day: FIRST_DAY + 2, category: 'Countries', chain: g.v.chain, streak: 3, beaten: 'Rusty', url: 'https://example.test' })
    assert.equal(text, 'Last Letter Daily #3 · Countries\n🔗 3 in a row · beat Rusty · 🔥 3 days\n🟩🟨🟥\nhttps://example.test')
    assert.ok(!/Sweden|Norway|Yemen/.test(text))
  })
})

describe('records on this device', async () => {
  const saved = new Map<string, string>()
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => void saved.set(k, v) },
  })
  const { bestOf, dailyResult, dailyStats, saveBest, saveDaily } = await import('../client/src/lib/scores.ts')
  const { pastGames, record } = await import('../client/src/lib/history.ts')
  beforeEach(() => saved.clear())
  const rivals = { easy: 1, medium: 2, hard: 3 }

  test('the longest chain is kept for each category and team size', () => {
    const g = team()
    for (const t of ['Sweden', 'Norway']) g.say(t)
    saveBest(g.v)
    assert.equal(bestOf('countries', 2).n, 0, 'not before it is over')
    g.wait(200_000)
    saveBest(g.v)
    assert.deepEqual([bestOf('countries', 2), bestOf('countries', 1).n], [{ n: 2, id: g.v.id }, 0])
    const h = team()
    h.say('Sweden')
    h.wait(200_000)
    saveBest(h.v)
    assert.equal(bestOf('countries', 2).n, 2)
  })

  test('a duel sets no record, and a team shows up in the history', () => {
    const g = play(tinyBook('countries', [['Q1', 'Sweden', 1]]), { mode: 'local' })
    g.act({ type: 'give-up' })
    saveBest(g.v)
    assert.equal(saved.has('last-letter:bests'), false)
    const h = team(undefined, { mode: 'local', random: Math.random })
    h.say('Sweden')
    h.wait(200_000)
    record(h.v)
    assert.deepEqual([pastGames()[0].team, pastGames()[0].answers, pastGames()[0].beaten], [['Ada', 'Bo'], 1, []])
  })

  test('streaks count days in a row, up to yesterday or today', () => {
    const on = (day: number, n: number) => saveDaily({ day, category: 'countries', chain: Array.from({ length: n }, () => ({})) as never, end: null, rivals })
    assert.deepEqual(dailyStats(100), { played: 0, streak: 0, best: 0, average: 0 })
    on(95, 9)
    on(98, 4)
    on(99, 8)
    assert.equal(dailyStats(100).streak, 2)
    assert.equal(dailyStats(101).streak, 0)
    assert.equal(dailyResult(100), null)
    on(100, 3)
    assert.deepEqual(dailyStats(100), { played: 4, streak: 3, best: 9, average: 6 })
    assert.equal(dailyResult(100)!.chain.length, 3)
  })
})
