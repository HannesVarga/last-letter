import assert from 'node:assert/strict'
import { test } from 'node:test'
import { KeyTable } from '../shared/keytable.ts'

test('agrees with a Map across growth, shared keys and missing keys', () => {
  const table = new KeyTable(10)
  const map = new Map<string, number[]>()
  for (let i = 0; i < 60_000; i++) {
    const key = `k${(i * 7919) % 41_000}`
    table.add(key, i, () => false)
    map.set(key, [...(map.get(key) ?? []), i])
  }
  for (const [key, values] of map) assert.deepEqual(table.get(key).sort((a, b) => a - b), values)
  assert.deepEqual(table.get('missing'), [])
  assert.deepEqual(table.get(''), [])
})

test('skips values that are already covered', () => {
  const table = new KeyTable(4)
  table.add('a', 0, () => true)
  table.add('a', 1, (v) => v === 0)
  assert.deepEqual(table.get('a'), [0])
})
