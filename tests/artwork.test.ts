import assert from 'node:assert/strict'
import { test } from 'node:test'

process.env.CACHE_DB = ':memory:'
const { artwork, currentLogo } = await import('../server/artwork.ts')

const logo = (value: string, { rank = 'normal', from, to }: { rank?: string; from?: string; to?: string } = {}) => {
  const year = (y: string) => [{ datavalue: { value: { time: `+${y}-00-00T00:00:00Z` } } }]
  return { rank, mainsnak: { datavalue: { value } }, qualifiers: { ...(from ? { P580: year(from) } : {}), ...(to ? { P582: year(to) } : {}) } }
}

test('the logo in use now is shown', () => {
  assert.equal(currentLogo([logo('Old.svg', { from: '1950', to: '1990' }), logo('Middle.svg', { from: '1990' }), logo('New.svg', { from: '2015' })]), 'New.svg')
  assert.equal(currentLogo([logo('New.svg', { from: '2015' }), logo('Chosen.svg', { rank: 'preferred' })]), 'Chosen.svg')
  assert.equal(currentLogo([logo('Only.svg', { to: '1990' })]), 'Only.svg')
  assert.equal(currentLogo(), undefined)
})

test('white logos would not show on a white card', () => {
  assert.equal(currentLogo([logo('Apple logo white.svg', { rank: 'preferred' }), logo('Apple logo black.svg')]), 'Apple logo black.svg')
  assert.equal(currentLogo([logo('Apple logo white.svg')]), undefined)
  assert.equal(currentLogo([logo('Whitehall logo.svg')]), 'Whitehall logo.svg')
})

test('a busy source is asked once more, and no oftener', async (t) => {
  const answer = (id: string) => ({ id, name: 'Test', fame: 1, meta: {} })
  const found = { entities: { Q1: { claims: { P18: [{ rank: 'normal', mainsnak: { datavalue: { value: 'Cat.jpg' } } }] } } } }
  let replies: Response[] = []
  const ask = t.mock.method(globalThis, 'fetch', async () => replies.shift()!)
  replies = [new Response('', { status: 429 }), Response.json(found)]
  assert.match((await artwork('animals', answer('Q1'))).url!, /Cat\.jpg/)
  assert.equal(ask.mock.callCount(), 2)
  replies = [new Response('', { status: 429 }), new Response('', { status: 429 })]
  assert.equal((await artwork('animals', answer('Q2'))).url, null)
  assert.equal(ask.mock.callCount(), 4)
  replies = [new Response('', { status: 429, headers: { 'retry-after': '600' } })]
  assert.equal((await artwork('animals', answer('Q3'))).url, null)
  assert.equal(ask.mock.callCount(), 5)
})
