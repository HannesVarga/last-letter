import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import type { GameOptions } from '../shared/engine.ts'
import type { PackEntry } from '../shared/pack.ts'
import { play, tinyBook } from './helpers.ts'

const countries: PackEntry[] = ['Sweden', 'Norway', 'Yemen', 'Nepal', 'Laos', 'Spain', 'Niger', 'Romania', 'Angola', 'Austria', 'Albania', 'Armenia'].map((n, i) => [`Q${i}`, n, 1])
const game = (names: string[], options: Partial<GameOptions> = {}) => play(tinyBook('countries', countries), { names, ...options })
const three = ['Ada', 'Bo', 'Cy']
const four = [...three, 'Di']

describe('three and four players', () => {
  test('turns go round the table', () => {
    const g = game(four)
    for (const t of ['Sweden', 'Norway', 'Yemen', 'Nepal', 'Laos']) g.say(t)
    assert.deepEqual(g.v.chain.map((e) => e.player), [0, 1, 2, 3, 0])
    assert.equal(g.v.turn, 1)
  })

  test('one player or five cannot start a game', () => {
    assert.throws(() => game(['Ada']))
    assert.throws(() => game([...four, 'Ed']))
  })

  test('running out of time knocks a player out and the next one gets the same letter', () => {
    const g = game(three)
    g.say('Sweden')
    for (const t of ['Nqw one', 'Nqw two', 'Nqw three']) g.say(t)
    g.wait(10_000)
    assert.equal(g.v.phase, 'play')
    assert.deepEqual(g.v.players[1].out, { place: 3, reason: 'timeout' })
    assert.deepEqual([g.v.turn, g.v.letter, g.v.misses, g.v.timer], [2, 'N', 0, null])
    assert.match(g.v.notice!.text, /Bo ran out of time and is out\. Cy, the letter is still N/)
    assert.equal(g.act({ type: 'submit', text: 'Norway' }, 1).ok, false, 'out means out')
    g.say('Norway')
    g.say('Yemen')
    assert.equal(g.v.turn, 2, 'the empty seat is skipped')
  })

  test('the last one standing wins, and places follow the order of leaving', () => {
    const g = game(four)
    g.say('Sweden')
    g.act({ type: 'give-up' }, 3)
    assert.equal(g.v.turn, 1, 'giving up out of turn does not move the turn')
    g.act({ type: 'give-up' }, 1)
    assert.equal(g.v.turn, 2)
    assert.equal(g.v.result, null)
    g.act({ type: 'give-up' }, 0)
    assert.deepEqual(g.v.result, { winner: 2, loser: 0, reason: 'gave-up' })
    assert.deepEqual(g.v.players.map((p) => p.out?.place ?? 1), [2, 3, 1, 4])
  })

  test('skipping hands the letter to the next player still in', () => {
    const g = game(three)
    g.say('Sweden')
    g.act({ type: 'give-up' }, 2)
    g.act({ type: 'skip' })
    assert.deepEqual([g.v.turn, g.v.letter], [0, 'N'])
  })

  const proposed = (names: string[], options?: Partial<GameOptions>) => {
    const g = game(names, options)
    g.say('Elbonia')
    assert.equal(g.act({ type: 'propose', kind: 'niche', proof: 'Mudville' }).ok, true)
    return g
  }

  test('with three players, one yes is enough and two noes refuse', () => {
    const yes = proposed(three)
    yes.act({ type: 'review', accept: false }, 1)
    assert.equal(yes.v.phase, 'review')
    assert.deepEqual(yes.v.proposal!.voted, [1])
    assert.deepEqual(Object.keys(yes.game.view(2).proposal!).sort(), ['by', 'kind', 'proof', 'suspicious', 'text', 'voted'], 'who voted is shown, not how')
    assert.equal(yes.act({ type: 'review', accept: false }, 1).ok, false, 'one vote each')
    yes.act({ type: 'review', accept: true }, 2)
    assert.equal(yes.v.chain.length, 1)

    const no = proposed(three)
    no.act({ type: 'review', accept: false }, 1)
    no.act({ type: 'review', accept: false }, 2)
    assert.equal(no.v.chain.length, 0)
    assert.match(no.v.notice!.text, /The others declined/)
    assert.equal(no.v.turn, 0)
  })

  test('with four players, two of three votes decide', () => {
    const g = proposed(four)
    g.act({ type: 'review', accept: true }, 3)
    assert.equal(g.v.phase, 'review')
    assert.equal(g.act({ type: 'review', accept: true }, 0).ok, false, 'not on your own answer')
    g.act({ type: 'review', accept: true }, 1)
    assert.equal(g.v.chain.length, 1)
  })

  test('votes start afresh for every answer', () => {
    const g = proposed(four)
    g.act({ type: 'review', accept: false }, 1)
    g.act({ type: 'review', accept: false }, 2)
    g.say('Atlantis')
    g.act({ type: 'propose', kind: 'niche', proof: 'Poseidon' })
    assert.deepEqual(g.v.proposal!.voted, [])
    g.act({ type: 'review', accept: false }, 3)
    assert.equal(g.v.phase, 'review')
  })

  test('a voter who leaves cannot block the vote', () => {
    const g = proposed(four)
    g.act({ type: 'review', accept: true }, 1)
    g.game.leave(2)
    assert.equal(g.v.chain.length, 1, 'one yes out of two voters')
    assert.equal(g.v.players[2].out!.reason, 'left')
  })

  test('a player who leaves during their own review takes it with them', () => {
    const g = proposed(three)
    g.game.leave(0)
    assert.deepEqual([g.v.phase, g.v.proposal, g.v.turn, g.v.chain.length], ['play', null, 1, 0])
    g.wait(60_000)
    assert.equal(g.v.turn, 1)
  })

  test('around one device, one tap settles it for everyone', () => {
    const g = proposed(four, { mode: 'local' })
    g.act({ type: 'review', accept: false }, 1)
    assert.equal(g.v.phase, 'play')
    assert.equal(g.v.chain.length, 0)
  })

  test('only the active player sees the options; spectators see the board', () => {
    const g = play(tinyBook('movies', [['M1', 'Dune', 9, 0, { k: 'f', y: '1984' }], ['M2', 'Dune', 20, 0, { k: 'f', y: '2021' }]]), { names: three })
    g.say('Dune')
    assert.equal(g.game.view(0).options.length, 2)
    for (const seat of [1, 2, 'watching'] as const) assert.equal(g.game.view(seat).options.length, 0)
  })
})
