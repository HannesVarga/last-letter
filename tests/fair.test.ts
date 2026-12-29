import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { lettersOf } from '../shared/answers.ts'
import { HANDOVER_MS, IDLE_MS, READ_MS, SPIN_MS, type GameOptions } from '../shared/engine.ts'
import type { PackEntry } from '../shared/pack.ts'
import type { Settings } from '../shared/settings.ts'
import { play, realBook, tinyBook } from './helpers.ts'

const land = (...names: string[]) => tinyBook('countries', names.map((n, i): PackEntry => [`Q${i}`, n, 1]))
const some = () => land('Sweden', 'Norway', 'Yemen', 'Nepal', 'Laos', 'Spain', 'Niger', 'Romania', 'Germany', 'Egypt', 'Mali', 'Albania')
const game = (settings: Partial<Settings> = {}, options: Partial<GameOptions> = {}) => play(some(), { settings, ...options })

describe('backing up a letter', () => {
  test('the winner has to answer the letter too', () => {
    const g = game()
    g.say('Germany')
    g.act({ type: 'give-up' })
    assert.deepEqual([g.v.phase, g.v.turn, g.v.letter, g.v.backup], ['play', 0, 'Y', { seat: 1, reason: 'gave-up' }])
    assert.match(g.v.notice!.text, /^Bo gave up on Y$/)
    g.say('Yemen')
    assert.deepEqual(g.v.result, { winner: 0, loser: 1, reason: 'gave-up', backed: 'Yemen' })
    assert.equal(g.v.chain.length, 2)
  })

  test('if they cannot, nobody is out and the letter comes from the last answer', () => {
    const g = game()
    g.say('Germany')
    g.act({ type: 'give-up' })
    g.act({ type: 'give-up' })
    assert.deepEqual([g.v.phase, g.v.turn, g.v.result, g.v.backup], ['play', 1, null, null])
    assert.ok('GERMAN'.includes(g.v.letter!))
    assert.deepEqual([g.v.chain[0].last, g.v.chain[0].rerolled, g.v.chain[0].at], ['Y', g.v.letter, 'GERMANY'.indexOf(g.v.letter!)])
    assert.match(g.v.notice!.text, /couldn’t answer it either\. Nobody goes out, and the new letter is . from Germany/)
    assert.deepEqual(g.v.players.map((p) => p.lives), [1, 1])
  })

  test('a letter that beat everyone does not come back for the same answer', () => {
    const g = play(land('Mali', 'Iran', 'Libya', 'Austria', 'Malta'), { random: () => 0.99 })
    g.say('Mali')
    const seen = ['I']
    for (let i = 0; i < 3; i++) {
      g.act({ type: 'give-up' })
      g.act({ type: 'give-up' })
      assert.equal(seen.includes(g.v.letter!), false, `${g.v.letter} again`)
      seen.push(g.v.letter!)
    }
    assert.deepEqual(seen.sort(), ['A', 'I', 'L', 'M'])
  })

  test('there is a clock for it, even without a time limit, and no way around it', () => {
    const g = game()
    g.say('Germany')
    g.act({ type: 'give-up' })
    assert.equal(g.clock!.left, 20_000)
    assert.equal(g.act({ type: 'skip' }).ok, false)
    assert.equal(g.act({ type: 'random' }).ok, false)
    g.wait(20_000)
    assert.deepEqual([g.v.turn, g.v.result], [1, null])
    assert.equal(game({ time: 45 }).clock!.left, 45_000)
  })

  test('walking away or giving up the game does not need a back-up', () => {
    const g = game()
    g.say('Germany')
    g.act({ type: 'give-up' }, 0)
    assert.deepEqual(g.v.result, { winner: 1, loser: 0, reason: 'gave-up' })
    const h = game()
    h.say('Germany')
    h.act({ type: 'give-up' })
    h.game.leave(1)
    assert.deepEqual(h.v.result, { winner: 0, loser: 1, reason: 'gave-up' }, 'the letter was already lost')
    const i = game()
    i.say('Germany')
    i.act({ type: 'give-up' })
    i.game.leave(0)
    assert.deepEqual(i.v.result, { winner: 1, loser: 0, reason: 'left' })
  })

  test('with three players, one letter cannot knock out two and win for free', () => {
    const g = game({}, { names: ['Ada', 'Bo', 'Cy'] })
    g.say('Germany')
    g.act({ type: 'give-up' })
    assert.equal(g.v.players[1].out!.place, 3)
    assert.equal(g.v.turn, 2)
    g.act({ type: 'give-up' })
    assert.deepEqual([g.v.turn, g.v.backup!.seat], [0, 2])
    g.act({ type: 'give-up' })
    assert.deepEqual(g.v.players.map((p) => p.out), [null, null, null], 'Bo is back, because nobody had an answer')
    assert.equal(g.v.turn, 1)
  })

  test('someone who already failed on the letter is not asked again', () => {
    const g = game({ lives: 2 })
    g.say('Germany')
    g.act({ type: 'give-up' })
    g.act({ type: 'skip' })
    g.act({ type: 'skip' })
    g.act({ type: 'give-up' })
    assert.deepEqual([g.v.players.map((p) => p.lives), g.v.backup], [[1, 1], null])
    assert.notEqual(g.v.letter, 'Y')
  })

  test('the bomb waits for a back-up and ticks on afterwards', () => {
    const g = game({ chaos: 1, wheel: ['bomb'] })
    g.wait(SPIN_MS + READ_MS)
    g.say('Germany')
    g.wait(10_000)
    g.act({ type: 'give-up' })
    g.wait(19_000)
    assert.equal(g.v.phase, 'play')
    g.act({ type: 'give-up' })
    g.wait(3_999)
    assert.equal(g.v.result, null)
    g.wait(1)
    assert.deepEqual(g.v.result, { winner: 0, loser: 1, reason: 'bomb' })
  })

  test('when nothing at all is left, the game still ends', () => {
    const g = play(land('Mali', 'Iran'))
    g.say('Mali')
    g.say('Iran')
    g.act({ type: 'give-up' })
    assert.deepEqual(g.v.result, { winner: 1, loser: 0, reason: 'gave-up' })
  })
})

describe('letters', () => {
  test('a used-up letter is replaced by another one of the same answer', () => {
    const g = play(land('Germany', 'Yemen', 'Norway', 'Mali', 'Estonia', 'Zambia'))
    g.say('Germany')
    g.say('Yemen')
    const v = g.say('Norway')
    assert.equal(v.chain[2].last, 'Y')
    assert.ok(['M', 'E', 'Z'].includes(v.letter!), 'none of its letters work, so it can be any')
    const h = play(land('Germany', 'Yemen', 'Norway', 'Romania', 'Zambia'))
    for (const t of ['Germany', 'Yemen', 'Norway']) h.say(t)
    assert.deepEqual([h.v.letter, h.v.chain[2].rerolled, h.v.chain[2].at], ['R', 'R', 2])
    assert.match(h.v.notice!.text, /Nothing left on Y, so the next letter is R from Norway/)
  })

  test('the first letter is drawn, and has plenty of well-known answers', () => {
    for (const category of ['countries', 'capitals', 'movies', 'songs', 'artists'] as const) {
      const book = realBook(category)
      const known = book.known(1_000).map((a) => lettersOf(a.name))
      for (const r of [0, 0.5, 0.999]) {
        const { letter } = play(book, { first: undefined, random: () => r }).v
        assert.ok(known.filter((w) => w[0] === letter).length >= 7, `${category}: ${letter}`)
      }
    }
  })

  test('the first letter fits the first chaos rule', () => {
    const g = play(realBook('countries'), { first: undefined, settings: { chaos: 1, wheel: ['rewind'] } })
    assert.equal(g.v.letter, null, 'not before the wheel has stopped')
    g.wait(SPIN_MS + READ_MS)
    assert.ok(['A', 'N', 'O', 'I', 'E', 'Y', 'S', 'D'].includes(g.v.letter!), g.v.letter!)
    const d = play(realBook('footballers'), { first: undefined, detours: [realBook('capitals')], settings: { chaos: 1, wheel: ['detour'] } })
    d.wait(SPIN_MS + READ_MS)
    assert.ok(realBook('capitals').startLetters().includes(d.v.letter!))
  })
})

describe('clocks', () => {
  test('what is typed when time runs out still counts', () => {
    const g = game({ time: 10 })
    g.say('Sweden')
    g.act({ type: 'draft', text: 'Norw' })
    g.act({ type: 'draft', text: 'norway' })
    g.wait(10_000)
    assert.deepEqual([g.v.chain.at(-1)!.text, g.v.turn], ['Norway', 0])
    assert.match(g.v.notice!.text, /Just in time: Norway/)
    g.act({ type: 'draft', text: 'Yem' })
    g.wait(10_000)
    assert.equal(g.v.backup!.seat, 0, 'half an answer is none')
    g.wait(1)
    assert.equal(g.v.chain.length, 2)
  })

  test('a draft belongs to one turn and one player', () => {
    const g = game({ time: 10 })
    g.act({ type: 'draft', text: 'Norway' })
    g.act({ type: 'draft', text: 'Mali' }, 1)
    g.say('Sweden')
    g.wait(10_000)
    assert.equal(g.v.chain.length, 1)
  })

  test('time running out while picking a title takes the best-known one', () => {
    const g = play(tinyBook('movies', [['M1', 'Dune', 9, 0, { k: 'f', y: '1984' }], ['M2', 'Dune', 20, 0, { k: 'f', y: '2021' }], ['M3', 'Elf', 20]]), { settings: { time: 10 } })
    g.say('Dune')
    g.wait(10_000)
    assert.equal(g.v.chain[0].year, '2021')
  })

  test('around one device, the clock waits while it changes hands', () => {
    const g = game({ time: 10 }, { mode: 'local' })
    g.say('Sweden')
    assert.deepEqual([g.clock!.left, g.clock!.total], [10_000 + HANDOVER_MS, 10_000])
    g.wait(10_000 + HANDOVER_MS - 1)
    assert.equal(g.v.turn, 1)
    g.wait(1)
    assert.equal(g.v.turn, 0)
    assert.equal(game({ time: 10 }).clock!.left, 10_000, 'not online')
  })

  test('online, nobody can sit on a turn for ever', () => {
    const g = game()
    assert.deepEqual(g.v.timer, { left: IDLE_MS, total: IDLE_MS, paused: false, penalty: false, quiet: true })
    for (const t of ['Qwerty one', 'Qwerty two', 'Qwerty three']) g.say(t)
    assert.deepEqual(g.clock, { left: 10_000, total: 10_000, paused: false, penalty: true, quiet: false })
    const h = game()
    h.say('Sweden')
    h.wait(IDLE_MS)
    assert.equal(h.v.backup!.reason, 'timeout')
    for (const mode of ['local', 'solo'] as const) assert.equal(game({}, { mode }).v.timer, null)
  })

  test('getting faster: a tenth less after every five answers, never under five seconds', () => {
    const g = play(realBook('countries'), { settings: { time: 30, speedup: true } })
    for (const t of ['Sweden', 'Norway', 'Yemen', 'Nepal']) g.say(t)
    assert.equal(g.clock!.total, 30_000)
    g.say('Laos')
    assert.equal(g.clock!.total, 27_000)
    assert.match(g.v.notice!.text, /down to 27 seconds/)
    const h = play(land(...Array.from({ length: 80 }, (_, i) => `A${'bcdefghijk'[i % 10]}${'lmnpqrst'[i >> 3 & 7]}${'aeiou'[i % 5]}${'vwxz'[i & 3]}a`)), { settings: { time: 10, speedup: true } })
    for (let i = 0; i < 60; i++) h.say(h.game.book.suggest(h.v.letter ?? 'A', (a) => h.v.chain.some((e) => e.id === a.id), undefined, 1)[0].name)
    assert.ok(h.v.chain.length > 25)
    assert.equal(h.clock!.total, 5_000)
  })
})

describe('after the game', () => {
  test('the loser sees what would have worked, best known first', () => {
    const g = play(realBook('countries'))
    g.say('Japan')
    g.act({ type: 'give-up' })
    assert.equal(g.v.missed, null, 'not while the letter is still open')
    g.say('Norway')
    const missed = g.v.missed!
    assert.deepEqual([missed.seat, missed.letter, missed.answers.length], [1, 'N', 3])
    for (const { text } of missed.answers) assert.ok(text.startsWith('N') && text !== 'Norway', text)
  })

  test('famous people from elsewhere and anthems are not suggested', () => {
    const names = (c: 'footballers' | 'songs' | 'actors') => realBook(c).known(60).map((a) => a.name)
    assert.ok(names('footballers').includes('Lionel Messi') && !names('footballers').includes('Niels Bohr'))
    assert.ok(names('songs').includes('Bohemian Rhapsody') && !names('songs').includes('La Marseillaise'))
    assert.ok(!names('actors').includes('Fidel Castro'))
  })

  test('rare answers are marked as deep cuts', () => {
    const g = play(tinyBook('footballers', [['Q1', 'Pelé', 160], ['Q2', 'Emil Nobody', 3], ['Q3', 'Yaya', 90]]))
    assert.equal(g.say('Pelé').chain[0].rare, undefined)
    const v = g.say('Emil Nobody')
    assert.deepEqual([v.chain[1].rare, v.chain[1].fame], [true, 3])
    assert.match(v.notice!.text, /deep cut/)
    assert.equal(game().say('Mali').chain[0].rare, undefined, 'every country is known')
  })
})
