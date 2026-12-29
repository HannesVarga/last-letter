import assert from 'node:assert/strict'
import { test } from 'node:test'
import { songTitle } from '../scripts/titles.ts'
import { AnswerBook } from '../shared/answers.ts'
import type { PackEntry } from '../shared/pack.ts'
import { SongList, packSongs } from '../shared/songlist.ts'

const songs = [
  { by: 'Ada', title: 'Second (Reply)', year: '2020', fame: 3 },
  { by: 'Bo', title: '=Equals', year: '', fame: 0 },
  { by: 'Ada', title: 'First', year: '1999', fame: 40 },
  { by: 'Ada', title: 'Also second', year: '2020', fame: 12 },
]

test('the compact song list gives back what went in', () => {
  const list = new SongList(packSongs(songs))
  const all = Array.from({ length: list.length }, (_, i) => list.at(i))
  assert.deepEqual(all.map(([, title, fame, , meta]) => [title, fame, meta]), [
    ['First', 35, { by: 'Ada', y: '1999' }],
    ['Also second', 12, { by: 'Ada', y: '2020' }],
    ['Second (Reply)', 3, { by: 'Ada', y: '2020' }],
    ['=Equals', 0, { by: 'Bo' }],
  ])
  all.forEach(([id], i) => assert.equal(list.find(id), i))
  assert.equal(list.find('m0-elsewhere'), -1)
  assert.equal(list.find('m99-x'), -1)
  assert.equal(list.find('Q1'), -1)
})

test('songs from both lists are found, by short title too', () => {
  const entries: PackEntry[] = [['Q1', 'Hello', 9, 0, { by: 'Cy' }]]
  const book = new AnswerBook({ category: 'songs', built: 'test', entries, songs: packSongs(songs) })
  assert.equal(book.size, 5)
  assert.equal(book.lookup('hello')[0].answer.id, 'Q1')
  const [hit] = book.lookup('second')
  assert.equal(hit.text, 'Second')
  assert.equal(hit.answer.name, 'Second (Reply)')
  assert.deepEqual(book.get(hit.answer.id), hit.answer)
  assert.deepEqual(book.openLetters(() => false), ['A', 'E', 'F', 'H', 'S'])
})

test('track names are cleaned up', () => {
  for (const [raw, title] of [
    ['Stronger (Remastered 2020) [feat. Someone]', 'Stronger'], ['Swimming Pools (Drank)', 'Swimming Pools (Drank)'], ['Fixing A Hole - Remastered 2009', 'Fixing A Hole'],
    ['Creep (live in Oxford)', null], ['Partition (Someone remix)', null], ['[untitled]', null], ['Intro', null], ['Married (Los Angeles, September 1994)', null],
    ['Symphony no. 5 in C minor, op. 67: II. Andante', null], ['Live Forever', 'Live Forever'], ['AC/DC', 'AC/DC'],
    ['Masques et Bergamasques, op. 112: Menuet', null], ['Chapter 30 - Lilo & Stitch', null], ['Track 8', null], ['Part II (On the Run)', 'Part II (On the Run)'],
    ['Keine Lust (Jazz remix) (by Clawfinger)', null], ['Sliver - Live At Del Mar B-Side', null], ['Creep (acústico)', 'Creep'], ['Happy Xmas (War Is Over)', 'Happy Xmas (War Is Over)'],
  ] as const) assert.equal(songTitle(raw), title, raw)
})
