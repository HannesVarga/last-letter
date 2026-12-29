import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { AnswerBook } from '../shared/answers.ts'
import { CATEGORIES } from '../shared/pack.ts'
import { PackLines } from '../server/packlines.ts'
import { loadBook } from '../server/packs.ts'

for (const category of CATEGORIES) {
  test(`${category}: a saved index answers exactly like a fresh one`, () => {
    const pack = JSON.parse(readFileSync(`data/packs/${category}.json`, 'utf8'))
    const fresh = new AnswerBook(pack)
    // The server reads the file line by line instead of parsing it whole.
    const saved = new AnswerBook(new PackLines(readFileSync(`data/packs/${category}.json`)), fresh.saveIndex())
    assert.equal(saved.size, fresh.size)
    const step = Math.max(1, Math.floor(pack.entries.length / 1500))
    for (let i = 0; i < pack.entries.length; i += step) {
      const [id, name, , aliases] = pack.entries[i]
      assert.deepEqual(saved.get(id), fresh.get(id))
      for (const text of [name, ...(aliases || [])]) assert.deepEqual(saved.lookup(text), fresh.lookup(text), text)
    }
    assert.equal(saved.lookup('zzqx not an answer').length, 0)
    assert.deepEqual(saved.openLetters(() => false), fresh.openLetters(() => false))
    assert.deepEqual(saved.openLetters((a) => a.name > 'C'), fresh.openLetters((a) => a.name > 'C'))
  })
}

// Fails when data/ready is out of date: run `npm run build`.
test('the server loads what the build prepared', async () => {
  const pack = JSON.parse(readFileSync('data/packs/countries.json', 'utf8'))
  assert.deepEqual((await loadBook('countries')).saveIndex(), new AnswerBook(pack).saveIndex())
})

test('indexing in slices gives the same index', async () => {
  const pack = JSON.parse(readFileSync('data/packs/cities.json', 'utf8'))
  assert.deepEqual((await AnswerBook.open(pack)).saveIndex(), new AnswerBook(pack).saveIndex())
})
