import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { oneScript } from '../shared/normalize.ts'
import type { Category, PackEntry } from '../shared/pack.ts'
import { realBook } from './helpers.ts'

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

test('a Greek or Russian letter in a Latin name becomes the one it looks like', () => {
  assert.equal(oneScript('\u0391rda Güler'), 'Arda Güler')
  assert.equal(oneScript('Azercell Tele\u0441om'), 'Azercell Telecom')
  assert.equal(oneScript('Русе'), 'Русе')
  assert.equal(oneScript('機動戦士Ζガンダム'), '機動戦士Ζガンダム')
})

test('well-known names are not refused', () => {
  const known = { footballers: ['Arda Güler'], actors: ['Miley Cyrus'], brands: ['Stadium', 'Gina Tricot', 'Zoégas', 'Garmin', 'Midjourney'], cities: ['Saigon', 'Faro', 'Billund'], animals: ['Ray', 'Stick insect', 'Labradoodle'], games: ['Webkinz'] } as const
  for (const [category, names] of Object.entries(known)) for (const name of names) assert.ok(realBook(category as Category).lookup(name).length, `${name} in ${category}`)
})
