import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import type { PackEntry } from '../shared/pack.ts'
import { play, tinyBook } from './helpers.ts'

const players: PackEntry[] = [
  ['Q1', 'Zlatan Ibrahimović', 120, ['Zlatan']], ['Q2', 'Neymar', 150], ['Q3', 'Ronaldo', 125, ['R9']], ['Q4', 'Cristiano Ronaldo', 215, ['CR7', 'Ronaldo']],
  ['Q5', "N'Golo Kanté", 77], ['Q6', 'Erling Haaland', 99], ['Q7', 'Nani', 60], ['Q8', 'Roberto Carlos', 90], ['Q9', 'Arijon Ibrahimović', 18],
  ['Q10', 'David Silva', 77], ['Q11', 'Thiago Silva', 75], ['Q12', 'Andrea Pirlo', 86], ['Q13', 'Omar Rekik', 24], ['Q14', 'Kaká', 100],
]
const football = () => play(tinyBook('footballers', players))

const films: PackEntry[] = [
  ['M1', 'Home Alone', 82, ['Ensam hemma'], { k: 'f', y: '1990' }], ['M2', 'Home Alone 2: Lost in New York', 67, ['Home Alone 2'], { k: 'f', y: '1992', g: 'homealone' }],
  ['M3', 'Supernatural', 8, 0, { k: 'f', y: '1933' }], ['M4', 'Supernatural', 76, 0, { k: 's', y: '2005–2020', c: 'US' }], ['M5', 'Squid Game', 110, ['오징어 게임'], { k: 's', y: '2021–2025', t: 1 }],
  ['M6', 'Avengers: Endgame', 90, 0, { k: 'f' }], ['M7', 'Avengers: Doomsday', 55, 0, { k: 'f' }], ['M8', 'Elf', 50, 0, { k: 'f' }], ['M9', 'Elysium', 40, 0, { k: 'f' }], ['M10', 'Yesterday', 30, 0, { k: 'f' }],
]
const cinema = () => play(tinyBook('movies', films))

describe('answers', () => {
  test('the chain from the brief works', () => {
    const g = football()
    for (const t of ['Andrea Pirlo', 'Omar Rekik', 'Kante', 'Erling Haaland', 'David Silva']) g.say(t)
    assert.deepEqual(g.v.chain.map((e) => [e.text, e.player, e.last]), [['Andrea Pirlo', 0, 'O'], ['Omar Rekik', 1, 'K'], ['Kanté', 0, 'E'], ['Erling Haaland', 1, 'D'], ['David Silva', 0, 'A']])
    assert.equal(g.v.chain[2].aka, "N'Golo Kanté")
  })

  test('the name that was used decides the letter', () => {
    assert.equal(football().say('Zlatan').letter, 'N')
    assert.equal(football().say('Ibrahimovic').letter, 'C')
    assert.equal(football().say('CR7').letter, 'R')
  })

  test('a wrong first letter is refused without counting as a miss', () => {
    const g = football()
    g.say('Zlatan')
    assert.match(g.say('Haaland').notice!.text, /start with N/)
    assert.equal(g.v.misses, 0)
    assert.equal(g.v.chain.length, 1)
  })

  test('typing on from the letter on the screen works', () => {
    const g = football()
    g.say('Zlatan')
    assert.equal(g.say('eymar').chain[1].text, 'Neymar')
    assert.equal(g.v.chain[1].corrected, undefined)
    g.say('Roberto Carlos')
    // The rest of a word that nobody knows counts as one wrong answer, and can be proved as a whole.
    assert.equal(g.v.letter, 'R')
    assert.equal(g.say('undberg').attempt?.text, 'Rundberg')
    assert.equal(g.v.misses, 1)
  })

  test('typing on works for a double letter too, and for typos', () => {
    const g = play(tinyBook('artists', [['Q1', 'Aaliyah', 90, 0, { ml: 9e6 }], ['Q2', 'Shakira', 99, 0, { ml: 9e7 }], ['Q3', 'Nirvana', 99, 0, { ml: 9e7 }], ['Q4', 'Amy Winehouse', 99, 0, { ml: 9e7 }]]))
    g.say('Shakira')
    assert.equal(g.say('aliyah').chain[1].text, 'Aaliyah')
    const h = play(tinyBook('artists', [['Q2', 'Shakira', 99, 0, { ml: 9e7 }], ['Q4', 'Amy Winehouse', 99, 0, { ml: 9e7 }]]))
    h.say('Shakira')
    assert.equal(h.say('my winehose').chain[1].text, 'Amy Winehouse')
  })

  test('nicknames of one player count as the same answer', () => {
    const g = play(tinyBook('footballers', [['Q1', 'Zlatan Ibrahimović', 120, ['Zlatan']], ['Q9', 'Arijon Ibrahimović', 18], ['Q2', 'Nani', 60], ['Q3', 'Ivan Perišić', 60]]))
    g.say('Zlatan')
    g.say('Nani')
    assert.match(g.say('Ibrahimovic').notice!.text, /already been played|already played as Zlatan/)
    assert.equal(g.v.chain.length, 2)
  })

  test('a shared surname can mean the next well-known player', () => {
    const g = play(tinyBook('footballers', [['Q10', 'David Silva', 77], ['Q11', 'Thiago Silva', 75], ['Q12', 'Andres', 10], ['Q14', 'Sami', 5]]))
    g.say('David Silva')
    g.say('Andres')
    assert.equal(g.say('Silva').chain[2].aka, 'Thiago Silva')
  })

  test('a letter with nothing left is re-rolled', () => {
    const g = play(tinyBook('countries', [['Q1', 'Bangladesh', 1], ['Q2', 'Norway', 1], ['Q3', 'Nepal', 1]]))
    const v = g.say('Bangladesh')
    assert.equal(v.chain[0].rerolled, 'N')
    assert.equal(v.letter, 'N')
  })
})

describe('movies', () => {
  test('shared titles ask which one was meant, and only the active player sees it', () => {
    const g = cinema()
    const v = g.say('supernatural')
    assert.equal(v.phase, 'choose')
    assert.deepEqual(v.options.map((o) => o.year), ['2005–2020', '1933'])
    assert.equal(g.game.view(1).options.length, 0)
    assert.equal(g.act({ type: 'choose', id: 'M8' }).ok, false)
    assert.equal(g.act({ type: 'choose', id: 'M4' }, 1).ok, false)
    g.act({ type: 'choose', id: 'M4' })
    assert.equal(g.v.chain[0].year, '2005–2020')
  })

  test('numbered sequels block each other both ways', () => {
    for (const [first, second] of [['Home Alone', 'Home Alone 2'], ['Home Alone 2', 'Home Alone']]) {
      const g = play(tinyBook('movies', [...films.slice(0, 2), ['E1', 'Earth', 5, 0, { k: 'f' }]]))
      g.say(first)
      g.say('Earth')
      g.say(second)
      assert.equal(g.v.chain.length, 2, `${second} after ${first}`)
    }
  })

  test('subtitled films are separate, translations are not', () => {
    const h = play(tinyBook('movies', [films[0], ['A1', 'Alpha', 5, 0, { k: 'f' }], ['A2', 'Ate', 5, 0, { k: 'f' }]]))
    h.say('Ensam hemma')
    h.say('Alpha')
    h.say('Ate')
    assert.match(h.say('Ensam hemma').notice!.text, /already/)
    const k = play(tinyBook('movies', [films[5], films[6], ['A3', 'Era', 5, 0, { k: 'f' }]]))
    k.say('Avengers Endgame')
    k.say('Era')
    assert.equal(k.say('Avengers Doomsday').chain.length, 3)
  })

  test('titles in other scripts chain on the main name', () => {
    const v = cinema().say('오징어 게임')
    assert.equal(v.chain[0].text, '오징어 게임')
    assert.equal(v.letter, 'E')
  })
})

describe('misses and countdown', () => {
  test('warning on the second miss, timer on the third, never restarted', () => {
    const g = football()
    g.say('Qwerty one')
    assert.match(g.v.notice!.text, /Answer not found/)
    assert.equal(g.say('Qwerty two').notice!.text, 'One more wrong answer and a timer starts')
    assert.equal(g.clock, null)
    assert.equal(g.say('Qwerty three').timer!.left, 10_000)
    g.wait(4_000)
    assert.equal(g.say('Qwerty four').timer!.left, 6_000)
    g.wait(5_999)
    assert.equal(g.v.phase, 'play')
    g.wait(1)
    assert.deepEqual(g.v.result, { winner: 1, loser: 0, reason: 'timeout' })
    assert.equal(g.act({ type: 'submit', text: 'Neymar' }).ok, false)
  })

  test('a valid answer clears the timer and the misses', () => {
    const g = football()
    for (const t of ['Qwerty one', 'Qwerty two', 'Qwerty three', 'Neymar']) g.say(t)
    assert.equal(g.clock, null)
    assert.equal(g.v.misses, 0)
    assert.equal(g.v.turn, 1)
  })

  test('sending the same unknown answer twice counts once', () => {
    const g = football()
    g.say('Qwerty')
    assert.equal(g.say('qwerty').misses, 1)
  })

  test('reviews pause the countdown and a decline resumes it', () => {
    const g = football()
    for (const t of ['Qwerty one', 'Qwerty two', 'Qwerty three']) g.say(t)
    g.wait(3_000)
    assert.equal(g.act({ type: 'propose', proof: 'Ajax' }).ok, true)
    g.wait(20_000)
    assert.deepEqual(g.v.timer, { left: 7_000, total: 10_000, paused: true, penalty: true, quiet: false })
    g.act({ type: 'review', accept: false }, 1)
    assert.deepEqual(g.v.timer, { left: 7_000, total: 10_000, paused: false, penalty: true, quiet: false })
    assert.equal(g.v.turn, 0)
  })
})

describe('proving an answer', () => {
  test('a small typo counts, and says so', () => {
    const v = football().say('Zltaan')
    assert.deepEqual([v.chain[0].text, v.chain[0].corrected, v.letter, v.misses], ['Zlatan', 'Zltaan', 'N', 0])
    assert.match(v.notice!.text, /Corrected to Zlatan/)
  })

  test('two slips, tiny names and short names that are not famous do not count', () => {
    assert.equal(football().say('Zltaann').misses, 1)
    assert.equal(football().say('Nnai').misses, 1)
    assert.equal(play(tinyBook('footballers', [['Q1', 'Berti', 20]])).say('Berto').misses, 1)
    assert.equal(play(tinyBook('footballers', [['Q1', 'Berti', 90]])).say('Berto').chain.length, 1)
  })

  test('a typo of something already played is not a miss', () => {
    const g = play(tinyBook('footballers', [['Q1', 'Zlatan', 99], ['Q2', 'Nani Zoltan', 99], ['Q3', 'Nadir', 99]]))
    g.say('Nani Zoltan')
    g.say('Nadir')
    g.act({ type: 'random' })
    const h = play(tinyBook('footballers', [['Q1', 'Nathan', 99], ['Q2', 'Nadir', 99]]))
    h.say('Nathan')
    assert.match(h.say('Nahtan').notice!.text, /already been played/)
    assert.equal(h.v.misses, 0)
  })

  test('a typo in a shared title still asks which one was meant', () => {
    const g = cinema()
    assert.equal(g.say('supernaturl').phase, 'choose')
    g.act({ type: 'choose', id: 'M4' })
    assert.deepEqual([g.v.chain[0].text, g.v.chain[0].corrected], ['Supernatural', 'supernaturl'])
  })

  test('a niche answer still follows letters and duplicates', () => {
    const g = football()
    g.say('Zlatan')
    g.say('nils testsson')
    g.act({ type: 'propose', proof: 'Hammarby' })
    g.act({ type: 'review', accept: true }, 0)
    assert.equal(g.v.chain[1].text, 'Nils Testsson')
    assert.equal(g.v.chain[1].approved, true)
    assert.equal(g.v.letter, 'N')
    assert.match(g.say('Nils Testsson').notice!.text, /already been played/)
  })

  test('a declined answer cannot be sent again', () => {
    const g = football()
    g.say('Test Person')
    g.act({ type: 'propose', proof: 'Ajax' })
    g.act({ type: 'review', accept: false }, 1)
    assert.match(g.say('test person').notice!.text, /already declined/)
    assert.equal(g.v.attempt, null)
    assert.equal(g.act({ type: 'propose', proof: 'Ajax' }).ok, false)
  })

  test('online reviews that are ignored count as accepted', () => {
    const g = football()
    g.say('Test Person')
    g.act({ type: 'propose', proof: 'Ajax' })
    g.wait(60_000)
    assert.equal(g.v.chain.length, 1)
  })

  test('artists need 50,000 monthly listeners', () => {
    const link = 'https://open.spotify.com/artist/1uNFoZAHBGtllmzznpCI3s?si=x'
    const g = play(tinyBook('artists', [['A1', 'Robyn', 44, 0, { ml: 10_000_000 }], ['A4', 'Small Acts', 30, 0, { ml: 900_000 }], ['A2', 'Small Act', 3, 0, { sp: '1uNFoZAHBGtllmzznpCI3s' }], ['A3', 'Tove Lo', 40, 0, { ml: 9_000_000 }]]))
    g.say('Small Act')
    assert.equal(g.v.chain.length, 0)
    assert.equal(g.v.misses, 0)
    assert.equal(g.act({ type: 'propose', proof: 'A song', listeners: 49_999 }).ok, false)
    assert.equal(g.act({ type: 'propose', proof: 'A song', listeners: 50_000 }).ok, true)
    assert.equal(g.v.proposal!.kind, 'listeners', 'a known artist is not a typo')
    g.act({ type: 'review', accept: true }, 1)
    assert.equal(g.v.chain[0].id, 'A2')
    g.say('Totally New')
    assert.equal(g.act({ type: 'propose', proof: 'Song', listeners: 60_000 }).ok, false, 'needs a profile link')
    assert.equal(g.act({ type: 'propose', proof: 'Song', listeners: 60_000, spotify: 'https://evil.example/artist/1uNFoZAHBGtllmzznpCI3s' }).ok, false)
    assert.equal(g.act({ type: 'propose', proof: 'Song', listeners: 60_000, spotify: link }).ok, true)
  })
})

describe('lifelines and turns', () => {
  test('skip passes the same letter once', () => {
    const g = football()
    assert.equal(g.act({ type: 'skip' }).ok, false, 'no letter yet')
    g.say('Zlatan')
    g.act({ type: 'skip' })
    assert.equal(g.v.turn, 0)
    assert.equal(g.v.letter, 'N')
    assert.equal(g.v.chain.length, 1)
    g.say('Neymar')
    assert.equal(g.act({ type: 'skip' }).ok, false, 'already used')
  })

  test('random letter keeps the turn, the misses and the countdown', () => {
    const g = football()
    g.say('Zlatan')
    for (const t of ['Nqwerty one', 'Nqwerty two', 'Nqwerty three']) g.say(t)
    g.wait(2_000)
    g.act({ type: 'random' })
    assert.notEqual(g.v.letter, 'N')
    assert.equal(g.v.turn, 1)
    assert.equal(g.v.misses, 3)
    assert.equal(g.v.timer!.left, 8_000)
    assert.equal(g.act({ type: 'random' }).ok, false)
  })

  test('nobody can act out of turn or invent actions', () => {
    const g = football()
    assert.equal(g.act({ type: 'submit', text: 'Neymar' }, 1).ok, false)
    assert.equal(g.act({ type: 'review', accept: true }, 1).ok, false)
    assert.equal(g.act({ type: 'win' } as never).ok, false)
    assert.equal(g.v.chain.length, 0)
  })

  test('giving up loses the game', () => {
    const g = football()
    g.act({ type: 'give-up' })
    assert.deepEqual(g.v.result, { winner: 1, loser: 0, reason: 'gave-up' })
  })
})
