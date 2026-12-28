import assert from 'node:assert/strict'
import { test } from 'node:test'
import { firstLetter, isLatin, keyOf, lastLetter, sequelInfo, umlautKeyOf } from '../shared/normalize.ts'

test('matching ignores capitals, spaces, accents and punctuation', () => {
  const same: [string, string][] = [
    ['Kante', 'Kanté'], ['Ngolo Kante', "N'Golo Kanté"], ['ibrahimovic', 'Ibrahimović'], ['Odegaard', 'Ødegaard'],
    ['Muller', 'Müller'], ['Avengers Doomsday', 'Avengers: Doomsday'], ['  simon   and garfunkel ', 'Simon & Garfunkel'], ['Lodz', 'Łódź'],
  ]
  for (const [a, b] of same) assert.equal(keyOf(a), keyOf(b), `${a} = ${b}`)
  assert.equal(umlautKeyOf('Müller'), 'mueller')
  assert.notEqual(keyOf('Home Alone'), keyOf('Home Alone 2'))
})

test('chain letters skip digits, punctuation and accents', () => {
  const last: [string, string | null][] = [['CR7', 'R'], ['Maroon 5', 'N'], ['Kanté', 'E'], ['Zlatan', 'N'], ['Ibrahimović', 'C'], ['Washington, D.C.', 'C'], ['Weiß', 'S'], ['1917', null]]
  for (const [text, letter] of last) assert.equal(lastLetter(text), letter, text)
  assert.equal(firstLetter('Ødegaard'), 'O')
  assert.equal(firstLetter('2 Fast 2 Furious'), 'F')
})

test('other scripts are recognised', () => {
  assert.equal(isLatin('오징어 게임'), false)
  assert.equal(isLatin('Señorita 2'), true)
})

test('numbered sequels are told apart from subtitles', () => {
  const base = (t: string) => sequelInfo(t)?.base ?? null
  assert.equal(base('Home Alone 2: Lost in New York'), 'homealone')
  assert.equal(base('Home Alone 3'), 'homealone')
  assert.equal(base('Rocky IV'), 'rocky')
  assert.equal(base('The Godfather Part II'), 'thegodfather')
  assert.equal(base('Dune: Part Two'), 'dune')
  assert.equal(base('Guardians of the Galaxy Vol. 2'), 'guardiansofthegalaxy')
  for (const t of ['Avengers: Endgame', 'Avengers: Doomsday', 'Blade Runner 2049', 'Apollo 13', 'Home Alone', 'The Vi family']) assert.equal(base(t), null, t)
})
