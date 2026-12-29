import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import type { Category, PackEntry } from '../shared/pack.ts'

const names = (c: Category) => (JSON.parse(readFileSync(`data/packs/${c}.json`, 'utf8')) as { entries: PackEntry[] }).entries.map((e) => e[1])

test('animals are names, without notes from an encyclopedia', () => {
  assert.deepEqual(names('animals').filter((n) => /[([{]|^".*"$/.test(n)), [])
})

test('cities are cities, not camps or provinces', () => {
  assert.deepEqual(names('cities').filter((n) => / (camp|Province|County|Municipality)$/.test(n)), [])
})

test('brands are companies, not cartels or villages', () => {
  const brands = names('brands')
  assert.deepEqual(brands.filter((n) => /\bCartel\b|\bOblast\b|khutor/i.test(n)), [])
  for (const n of ['Enron', 'Apple', 'Toyota', 'IKEA']) assert.ok(brands.includes(n), n)
})

test('titles and people carry no notes, which would change their last letter', () => {
  for (const c of ['footballers', 'actors', 'movies', 'artists'] as const) {
    assert.deepEqual(names(c).filter((n) => / \([^()]*\b(film|series|singer|footballer|born)\b[^()]*\)$|^Category:\S|^lists? of /i.test(n)), [], c)
  }
})

test('everyday brands and places are there', () => {
  const brands = new Set(names('brands'))
  for (const n of ['Discord', 'Steam', 'Monopoly', 'iPhone', 'Sephora', 'Ahlgrens bilar', 'Hemköp']) assert.ok(brands.has(n), n)
  assert.ok(names('cities').includes('Visby'))
})
