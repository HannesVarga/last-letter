import assert from 'node:assert/strict'
import { test } from 'node:test'
import { previewTags } from '../server/preview.ts'
import { writeChallenge } from '../shared/challenge.ts'

const tags = (query: string, host: string | undefined = 'example.com') => previewTags(host, new URLSearchParams(query))

test('a shared link says what it is about', () => {
  assert.match(tags(''), /og:title" content="Last Letter"/)
  assert.match(tags(`challenge=${writeChallenge({ category: 'animals', seed: 5, score: 14, name: 'Ada' })}`), /Ada challenges you![^]*14 in a row in animals/)
  assert.match(tags('room=PVYM9'), /Join my Last Letter game[^]*PVYM9/)
  assert.match(tags(''), /og:image" content="https:\/\/example\.com\/preview\.png"/)
})

test('nothing in a link or a request can break out of the page', () => {
  const evil = tags(`challenge=${writeChallenge({ category: 'animals', seed: 5, score: 1, name: '"><script>x' })}`)
  assert.ok(!evil.includes('<script') && evil.includes('&quot;&gt;&lt;script&gt;'))
  assert.ok(!tags('', 'evil"><script>').includes('og:image'))
  assert.match(tags('room=%22%3E'), /content="Last Letter"/)
})
