import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'
import type { GameView } from '../shared/engine.ts'
import { play, tinyBook } from './helpers.ts'

const saved = new Map<string, string>()
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => void saved.set(k, v) },
})
const { KEEP_MS, pastGames, record } = await import('../client/src/lib/history.ts')

beforeEach(() => saved.clear())

function finished(): GameView {
  const g = play(tinyBook('countries', [['Q1', 'Sweden', 1], ['Q2', 'Norway', 1], ['Q3', 'Yemen', 1]]), { mode: 'local', random: Math.random })
  g.say('Sweden')
  g.act({ type: 'give-up' })
  g.say('Norway')
  return g.v
}

test('a finished game is saved once, with who won and why', () => {
  const view = finished()
  record(view)
  record(view)
  const games = pastGames()
  assert.equal(games.length, 1)
  assert.deepEqual([games[0].winner, games[0].loser, games[0].reason, games[0].answers], ['Ada', 'Bo', 'gave-up', 2])
})

test('bigger games list everyone who was beaten, best first', () => {
  const g = play(tinyBook('countries', [['Q1', 'Sweden', 1]]), { mode: 'local', names: ['Ada', 'Bo', 'Cy'], random: Math.random })
  g.act({ type: 'give-up' }, 1)
  g.act({ type: 'give-up' }, 0)
  record(g.v)
  assert.deepEqual([pastGames()[0].winner, pastGames()[0].beaten], ['Cy', ['Ada', 'Bo']])
})

test('unfinished games are not saved', () => {
  record({ ...finished(), result: null })
  assert.equal(pastGames().length, 0)
})

test('results disappear after seven days', () => {
  record(finished())
  assert.equal(pastGames(Date.now() + KEEP_MS - 60_000).length, 1)
  assert.equal(pastGames(Date.now() + KEEP_MS + 1).length, 0)
  assert.equal(JSON.parse(saved.get('last-letter:history')!).length, 0, 'and are deleted from storage')
})
