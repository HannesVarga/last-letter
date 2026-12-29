import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, test } from 'node:test'
import { touchUp } from '../scripts/touch-up.ts'
import { surnameOf } from '../shared/answers.ts'
import { oneScript } from '../shared/normalize.ts'
import { CATEGORIES, type Category, type PackEntry } from '../shared/pack.ts'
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

describe('what people really type', () => {
  const means = (category: Category, typed: Record<string, string>) => {
    const book = realBook(category)
    for (const [text, name] of Object.entries(typed)) assert.equal(book.lookup(text)[0]?.answer.name, name, text)
  }

  test('well-known actors by surname', () => {
    means('actors', { Clooney: 'George Clooney', 'De Niro': 'Robert De Niro', Skarsgård: 'Stellan Skarsgård' })
    assert.equal(surnameOf('50 Cent'), null)
    assert.equal(surnameOf('Cardi B'), null)
    assert.equal(surnameOf('Meghan, Duchess of Sussex'), null)
  })

  test('short names from extra.json', () => {
    means('artists', { Springsteen: 'Bruce Springsteen', Bieber: 'Justin Bieber' })
    means('games', { 'Vice City': 'Grand Theft Auto: Vice City', 'Pokemon Pearl': 'Pokémon Diamond and Pearl' })
    means('movies', { 'Goblet of Fire': 'Harry Potter and the Goblet of Fire', 'Tom och Jerry': 'Tom and Jerry' })
    means('footballers', { Matthäus: 'Lothar Matthäus' })
  })

  test('everyday animals in Swedish', () => {
    means('animals', { Räv: 'Red Fox', Groda: 'Frog', Bläckfisk: 'Octopus', Humla: 'Bumblebee' })
    means('animals', { Räka: 'Shrimp', Råka: 'Rook' })
  })
})

test('every pack contains what extra.json adds', () => {
  for (const category of CATEGORIES) {
    const { entries } = JSON.parse(readFileSync(`data/packs/${category}.json`, 'utf8')) as { entries: PackEntry[] }
    assert.deepEqual(touchUp(category, structuredClone(entries)), entries, `${category}: run "node scripts/touch-up.ts"`)
  }

  test('names that somebody changed on Wikidata as a joke are put right', () => {
    for (const [category, name] of [['actors', 'Tim Curry'], ['footballers', 'Djalma Santos'], ['footballers', 'Marc Cucurella']] as const) {
      assert.equal(realBook(category).lookup(name)[0]?.answer.name, name)
    }
    assert.equal(realBook('actors').lookup('Dj patata').length, 0)
  })
})
