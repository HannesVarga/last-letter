import assert from 'node:assert/strict'
import { test } from 'node:test'

process.env.CACHE_DB = ':memory:'
const { currentLogo } = await import('../server/artwork.ts')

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
