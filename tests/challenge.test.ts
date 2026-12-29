import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readChallenge, writeChallenge, MAX_SEED, type Challenge } from '../shared/challenge.ts'
import { seeded } from '../shared/daily.ts'
import { TOGETHER } from '../shared/settings.ts'
import { play, realBook } from './helpers.ts'

const link = (c: Challenge) => new URLSearchParams(`challenge=${writeChallenge(c)}`).get('challenge')

test('a challenge survives being sent as a link', () => {
  for (const name of ['Ada', 'J. R. Åström', 'a&b=c #1', '🦊 fox']) {
    const challenge: Challenge = { category: 'animals', seed: MAX_SEED - 1, score: 14, name }
    assert.deepEqual(readChallenge(link(challenge)), challenge)
  }
})

test('odd links are ignored', () => {
  for (const raw of [null, '', 'animals', 'songs.a.3.Ada', 'animals.zzzzzz.3.Ada', 'animals.a.-3.Ada', 'animals.a.99999.Ada', '__proto__.a.3.Ada']) assert.equal(readChallenge(raw), null, String(raw))
  assert.equal(readChallenge('animals.a.3.')!.name, 'A friend')
  assert.equal(readChallenge(`animals.a.3.${'x'.repeat(500)}`)!.name.length, 20)
})

test('both players get the same letters', () => {
  const book = realBook('countries')
  const letters = () => {
    const g = play(book, { mode: 'solo', names: ['Ada'], settings: TOGETHER, first: undefined, random: seeded(12_345) })
    const seen = [g.v.letter]
    for (let i = 0; i < 3; i++) { g.act({ type: 'random' }); seen.push(g.v.letter) }
    return seen
  }
  assert.ok(letters()[0])
  assert.deepEqual(letters(), letters())
})
