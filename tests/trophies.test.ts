import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'
import type { PackEntry } from '../shared/pack.ts'
import { WATCHING } from '../shared/engine.ts'
import { play, tinyBook } from './helpers.ts'

const saved = new Map<string, string>()
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => void saved.set(k, v) },
})
const { award, earnedIn, shelf, TROPHIES } = await import('../client/src/lib/trophies.ts')
beforeEach(() => saved.clear())

const ids = (list: { id: string }[]) => list.map((t) => t.id)
const entries: PackEntry[] = [['Q1', 'Sweden', 1], ['Q2', 'Norway', 1], ['Q3', 'Yemen', 1]]

function duel() {
  const g = play(tinyBook('countries', entries), { mode: 'local', random: Math.random })
  g.wait(5_000)
  g.say('Sweden')
  g.act({ type: 'give-up' })
  g.wait(5_000)
  g.say('Norway')
  return g.v
}

test('ids are unique', () => assert.equal(new Set(ids(TROPHIES)).size, TROPHIES.length))

test('a trophy is handed out once, and remembers its game', () => {
  const view = duel()
  assert.deepEqual(ids(award(view, null)), ['first'])
  assert.deepEqual(ids(award(view, null)), [])
  assert.deepEqual(ids(earnedIn(view.id)), ['first'])
  assert.deepEqual(ids(award(duel(), null)), [])
})

test('spectators, unfinished games and losers do not win trophies for winning', () => {
  const view = duel()
  assert.deepEqual(award(view, WATCHING), [])
  assert.deepEqual(award({ ...view, phase: 'play', result: null }, null), [])
  const online = { ...view, mode: 'online' as const }
  assert.ok(!ids(award(online, online.result!.loser)).includes('online'))
  assert.ok(ids(award(online, online.result!.winner!)).includes('online'))
})

test('only the computer that was beaten counts', () => {
  const view = duel()
  const { winner, loser } = view.result!
  view.players[loser].bot = 'medium'
  const got = ids(award(view, winner!))
  assert.ok(got.includes('bolt') && !got.includes('rusty') && !got.includes('turbo'))
})

test('letters and categories are collected over games, and only your own', () => {
  const view = duel()
  award(view, view.chain[0].player)
  const mine = view.chain.filter((e) => e.player === view.chain[0].player).map((e) => e.text[0])
  assert.deepEqual(shelf().letters, [...new Set(mine)])
  assert.deepEqual(shelf().categories, ['countries'])
  award(view, null)
  assert.deepEqual([...shelf().letters].sort(), ['N', 'S'])
})
