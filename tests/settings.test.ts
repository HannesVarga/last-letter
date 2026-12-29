import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { PROOF_MS, READ_MS, SPIN_MS, type GameOptions } from '../shared/engine.ts'
import type { PackEntry } from '../shared/pack.ts'
import { CHAOS, CLASSIC, cleanSettings, detoursFor, matchWon, MEDLEY, PRESETS, ruleTitle, sameSettings, settingsSummary, type ChaosId, type Settings } from '../shared/settings.ts'
import { play, realBook, tinyBook } from './helpers.ts'

const names = ['Sweden', 'Norway', 'Yemen', 'Nepal', 'Laos', 'Spain', 'Niger', 'Romania', 'Angola', 'Austria', 'Albania', 'Armenia', 'Denmark', 'Kenya', 'Netherlands', 'Oman', 'Peru', 'Uruguay']
const book = () => tinyBook('countries', names.map((n, i): PackEntry => [`Q${i}`, n, 1]))
const capitals = () => tinyBook('capitals', ['Nairobi', 'Niamey', 'Stockholm', 'Madrid', 'Doha', 'Asmara', 'Accra'].map((n, i): PackEntry => [`C${i}`, n, 1]))
const game = (settings: Partial<Settings>, options: Partial<GameOptions> = {}) => play(book(), { settings, ...options })
/** A game in which only this mode can come up, past its first spin. */
const chaos = (id: ChaosId, settings: Partial<Settings> = {}, options: Partial<GameOptions> = {}) => {
  const g = game({ chaos: 1, wheel: [id], ...settings }, options)
  g.wait(SPIN_MS + READ_MS)
  return g
}

describe('settings', () => {
  test('odd values fall back to the classic rules', () => {
    assert.deepEqual(cleanSettings(null), CLASSIC)
    assert.deepEqual(cleanSettings({ time: 3, lives: '2', helps: -1, chaos: 99, prove: 'no', wheel: ['nonsense'] }), CLASSIC)
    assert.equal(cleanSettings({ speedup: true }).speedup, false, 'needs a time limit')
    assert.deepEqual(cleanSettings({ time: 30, speedup: true, lives: 3, helps: 0, chaos: 2, prove: false, wheel: ['dip', 'bomb', 'bomb'] }), { time: 30, speedup: true, lives: 3, helps: 0, chaos: 2, prove: false, wheel: ['bomb', 'dip'], together: false })
    assert.deepEqual(settingsSummary(CLASSIC), ['No time limit'])
  })

  test('presets survive being saved and are told apart', () => {
    for (const a of PRESETS) for (const b of PRESETS) assert.equal(sameSettings(cleanSettings(JSON.parse(JSON.stringify(a.settings))), b.settings), a === b, `${a.id} and ${b.id}`)
  })

  test('a time limit runs from the first answer and starts afresh each turn', () => {
    const g = game({ time: 15 })
    assert.deepEqual(g.v.timer, { left: 15_000, total: 15_000, paused: false, penalty: false, quiet: false })
    g.wait(9_000)
    g.say('Sweden')
    assert.equal(g.v.timer!.left, 15_000)
    assert.equal(g.v.chain[0].ms, 9_000)
    g.wait(15_000)
    assert.deepEqual([g.v.turn, g.v.backup], [0, { seat: 1, reason: 'timeout' }])
  })

  test('three misses cut a long clock to ten seconds and leave a short one alone', () => {
    const long = game({ time: 60 })
    for (const t of ['Qwerty one', 'Qwerty two']) long.say(t)
    assert.match(long.v.notice!.text, /down to 10 seconds/)
    assert.deepEqual(long.say('Qwerty three').timer, { left: 10_000, total: 10_000, paused: false, penalty: true, quiet: false })
    const short = game({ time: 20 })
    short.wait(13_000)
    for (const t of ['Qwerty one', 'Qwerty two', 'Qwerty three']) short.say(t)
    assert.equal(short.v.timer!.left, 7_000)
  })

  test('a life is lost first, and the next player gets the same letter', () => {
    const g = game({ time: 10, lives: 2 })
    g.say('Sweden')
    g.wait(10_000)
    assert.deepEqual([g.v.phase, g.v.turn, g.v.letter, g.v.players[1].lives], ['play', 0, 'N', 1])
    assert.match(g.v.notice!.text, /Bo ran out of time and loses a life\. Ada, the letter is still N/)
    g.say('Norway')
    g.wait(10_000)
    g.say('Yemen')
    assert.deepEqual(g.v.result, { winner: 0, loser: 1, reason: 'timeout', backed: 'Yemen' })
  })

  test('when nobody can answer, the letter changes', () => {
    const g = game({ lives: 3 })
    g.say('Sweden')
    g.act({ type: 'give-up' })
    assert.equal(g.v.letter, 'N')
    g.act({ type: 'give-up' })
    assert.notEqual(g.v.letter, 'N')
    assert.match(g.v.notice!.text, /new letter/)
    assert.deepEqual(g.v.players.map((p) => p.lives), [2, 2])
  })

  test('with lives to spare, giving up is for your own turn', () => {
    const g = game({ lives: 2 })
    assert.equal(g.act({ type: 'give-up' }, 1).ok, false)
    g.act({ type: 'give-up' }, 0)
    assert.equal(g.act({ type: 'give-up' }, 0).ok, true, 'the last life can go at any time')
    assert.equal(g.v.result!.winner, 1)
  })

  test('skips and random letters can be plenty or none', () => {
    const none = game({ helps: 0 })
    none.say('Sweden')
    assert.equal(none.act({ type: 'skip' }).ok, false)
    assert.equal(none.act({ type: 'random' }).ok, false)
    const two = game({ helps: 2 })
    two.say('Sweden')
    for (let i = 0; i < 4; i++) assert.equal(two.act({ type: 'skip' }).ok, true)
    assert.equal(two.act({ type: 'skip' }).ok, false)
  })

  test('without votes, only known answers count', () => {
    const g = game({ prove: false })
    g.say('Elbonia')
    assert.equal(g.act({ type: 'propose', proof: 'Mudville' }).ok, false)
    assert.equal(g.act({ type: 'prove', open: true }).ok, false)
    const artists = play(tinyBook('artists', [['A1', 'Nobody Known', 1, 0, { sp: 'x' }]]), { settings: { prove: false } })
    assert.match(artists.say('Nobody Known').notice!.text, /doesn’t count/)
    assert.equal(artists.v.attempt, null)
  })

  test('the clock waits while a proof is written, once per turn and not for ever', () => {
    const g = game({ time: 10 })
    g.wait(4_000)
    g.say('Elbonia')
    g.act({ type: 'prove', open: true })
    assert.deepEqual([g.v.phase, g.v.timer!.left], ['prove', PROOF_MS])
    g.wait(20_000)
    g.act({ type: 'prove', open: false })
    assert.deepEqual([g.v.phase, g.v.timer!.left], ['play', 6_000])
    g.act({ type: 'prove', open: true })
    assert.equal(g.v.phase, 'play', 'no second break')
    g.wait(5_000)
    assert.equal(g.act({ type: 'propose', proof: 'Mudville' }).ok, true)
    g.act({ type: 'review', accept: false }, 1)
    assert.equal(g.v.timer!.left, 1_000)

    const slow = game({ time: 10 })
    slow.say('Elbonia')
    slow.act({ type: 'prove', open: true })
    slow.wait(PROOF_MS)
    assert.deepEqual([slow.v.phase, slow.v.timer!.left], ['play', 10_000])
    slow.say('Sweden')
    assert.equal(slow.v.chain[0].ms, 0, 'waiting does not count as thinking')
  })

  test('typing on closes the proof form by itself', () => {
    const g = game({ time: 10 })
    g.say('Elbonia')
    g.act({ type: 'prove', open: true })
    g.say('Sweden')
    assert.deepEqual([g.v.phase, g.v.chain.length, g.v.timer!.left], ['play', 1, 10_000])
  })
})

describe('chaos wheel', () => {
  test('spins first, blocks play, and can be left early once it has stopped', () => {
    const g = game({ chaos: 1, time: 10, wheel: ['double', 'dip'] })
    assert.equal(g.v.phase, 'spin')
    assert.deepEqual([g.v.spin!.rule.id, g.v.spin!.wheel, g.v.timer, g.v.rule], ['double', ['double', 'dip'], null, null])
    assert.equal(g.act({ type: 'submit', text: 'Sweden' }).ok, false)
    assert.equal(g.act({ type: 'ready' }).ok, false, 'still turning')
    g.wait(SPIN_MS)
    assert.equal(g.act({ type: 'ready' }, 1).ok, false, 'not their turn')
    assert.equal(g.act({ type: 'ready' }).ok, true)
    assert.deepEqual([g.v.phase, g.v.rule!.id, g.v.timer!.left], ['play', 'double', 10_000])
  })

  test('comes back after the chosen number of rounds with another mode', () => {
    const g = game({ chaos: 2, wheel: ['jackpot', 'dip'] })
    g.wait(SPIN_MS + READ_MS)
    const seen = [g.v.rule!.id]
    for (const [i, t] of ['Sweden', 'Norway', 'Yemen', 'Nepal'].entries()) {
      assert.equal(g.v.untilSpin, 4 - i)
      g.say(t)
    }
    assert.equal(g.v.phase, 'spin')
    g.wait(SPIN_MS + READ_MS)
    seen.push(g.v.rule!.id)
    assert.deepEqual(seen, ['jackpot', 'dip'])
  })

  test('hot potato: whoever holds the bomb pays, and the wheel turns again', () => {
    const g = chaos('bomb', { time: 10, lives: 2 })
    assert.equal(g.v.timer, null, 'nobody sees how long is left')
    assert.equal(g.v.untilSpin, null)
    g.say('Sweden')
    g.wait(13_999)
    assert.equal(g.v.phase, 'play')
    g.wait(1)
    assert.equal(g.v.players[1].lives, 1)
    assert.match(g.v.notice!.text, /Bo was holding the bomb/)
    assert.equal(g.v.phase, 'spin')
    const out = chaos('bomb')
    out.wait(14_000)
    assert.deepEqual(out.v.result, { winner: 1, loser: 0, reason: 'bomb' })
  })

  test('hot potato: reviews stop the bomb', () => {
    const g = chaos('bomb')
    g.wait(10_000)
    g.say('Elbonia')
    g.act({ type: 'propose', proof: 'Mudville' })
    g.wait(50_000)
    g.act({ type: 'review', accept: true }, 1)
    assert.deepEqual([g.v.phase, g.v.turn], ['play', 1])
    g.wait(3_999)
    assert.equal(g.v.phase, 'play')
    g.wait(1)
    assert.equal(g.v.result!.loser, 1)
  })

  test('rush hour halves the clock, or sets one', () => {
    assert.equal(chaos('rush', { time: 30 }).v.timer!.left, 15_000)
    assert.equal(chaos('rush').v.timer!.left, 10_000)
  })

  test('rewind: answers end with the letter, and the first one is next', () => {
    const g = chaos('rewind', { chaos: 3 })
    g.say('Norway')
    assert.deepEqual([g.v.letter, g.v.chain[0].at], ['N', 0])
    assert.match(g.say('Nepal').notice!.text, /has to end with N/)
    assert.equal(g.say('Sweden').letter, 'S')
    assert.equal(g.say('Laos').letter, 'L')
  })

  test('almost last and lucky dip pick other letters', () => {
    const second = chaos('second', { chaos: 3 })
    assert.deepEqual([second.say('Kenya').letter, second.v.chain[0].at], ['Y', 3])
    const dip = chaos('dip', { chaos: 3 }).say('Norway').chain[0]
    assert.deepEqual([dip.last, dip.at], ['N', 0])
  })

  test('go long, keep it short and the forbidden letter refuse without a miss', () => {
    const long = chaos('long')
    assert.match(long.say('Peru').notice!.text, /Too short: 4 letters, and you need at least 8/)
    assert.equal(long.v.misses, 0)
    assert.equal(long.say('Netherlands').chain.length, 1)
    const short = chaos('short')
    assert.match(short.say('Netherlands').notice!.text, /Too long/)
    assert.equal(short.say('Peru').chain.length, 1)
    const ban = chaos('ban')
    const { letter } = ban.v.rule!
    const bad = names.find((n) => n.toUpperCase().includes(letter!))!
    assert.match(ban.say(bad).notice!.text, /forbidden/)
    assert.equal(ban.v.chain.length, 0)
    assert.equal(ban.say(names.find((n) => !n.toUpperCase().includes(letter!))!).chain.length, 1)
  })

  test('the others cannot approve an answer that breaks the rule', () => {
    const g = chaos('long')
    g.say('Elboni')
    assert.match((g.act({ type: 'propose', proof: 'Mudville' }) as { error: string }).error, /Too short/)
  })

  test('letters that no answer fits are replaced, and a rule nothing fits is dropped', () => {
    const more: PackEntry[] = [['L1', 'Netherlands', 1], ['L2', 'Sweden', 1], ['L3', 'Mauritania', 1]]
    const g = play(tinyBook('countries', more), { settings: { chaos: 3, wheel: ['long'] } })
    g.wait(SPIN_MS + READ_MS)
    g.say('Netherlands')
    assert.deepEqual([g.v.chain[0].last, g.v.chain[0].rerolled, g.v.rule!.id], ['S', 'M', 'long'])
    const last = chaos('long', { chaos: 3 })
    last.say('Netherlands')
    assert.deepEqual([last.v.letter, last.v.rule, last.v.untilSpin], ['S', null, 5])
  })

  test('double trouble takes two answers per turn, each with its own time', () => {
    const g = chaos('double', { time: 10 })
    g.wait(6_000)
    g.say('Sweden')
    assert.deepEqual([g.v.turn, g.v.timer!.left], [0, 10_000])
    assert.match(g.v.notice!.text, /one more/)
    assert.equal(g.v.given, 1)
    g.say('Norway')
    assert.equal(g.v.turn, 1)
  })

  test('jackpot hands out extras, even in a game without any', () => {
    const g = chaos('jackpot', { helps: 0 })
    assert.deepEqual(g.v.players.map((p) => [p.skips, p.letters]), [[1, 1], [1, 1]])
  })

  test('detour switches the category and comes back', () => {
    const g = chaos('detour', {}, { detours: [book(), capitals()] })
    assert.deepEqual([g.v.category, g.v.current, g.v.rule!.category], ['countries', 'capitals', 'capitals'])
    assert.equal(g.say('Sweden').chain.length, 0)
    g.say('Stockholm')
    assert.equal(g.v.chain[0].category, 'capitals')
    g.say('Madrid')
    assert.equal(g.v.phase, 'spin')
    assert.equal(g.v.current, 'countries')
  })

  test('an answer from the category before a detour is explained and costs nothing', () => {
    const known = (category: 'countries' | 'capitals', list: string[]) => tinyBook(category, list.map((n, i): PackEntry => [`${category}${i}`, n, 200]))
    const g = play(known('countries', names), { settings: { chaos: 1, wheel: ['detour'] }, detours: [known('capitals', ['Stockholm', 'Madrid', 'Doha', 'Asmara'])] })
    g.wait(SPIN_MS + READ_MS)
    for (let i = 0; i < 3; i++) g.say('Sweden')
    assert.equal(g.v.notice!.text, 'Sweden is a country, but you need a capital city now')
    assert.deepEqual([g.v.misses, g.v.timer!.penalty], [0, false])
    g.say('Qwxz')
    assert.equal(g.v.misses, 1)
  })

  test('the name of a rule says what matters most', () => {
    assert.equal(ruleTitle({ id: 'detour', category: 'capitals' }), 'Detour: capital cities')
    assert.equal(ruleTitle({ id: 'ban', letter: 'O' }), 'Forbidden letter: O')
    assert.equal(ruleTitle({ id: 'rewind' }), 'Rewind')
  })

  test('a medley changes the category every round and comes back to the first one', () => {
    let n = 0
    const g = game({ chaos: 1, lives: 5, wheel: ['detour'] }, { detours: [capitals()], random: () => [0.1, 0.7, 0.4][n++ % 3] })
    const seen: string[] = []
    for (let round = 0; round < 4; round++) {
      seen.push(g.v.spin!.rule.category!)
      g.wait(60_000)
      assert.equal(g.v.current, seen.at(-1))
      g.act({ type: 'give-up' })
      while (g.v.phase !== 'spin') g.act({ type: 'give-up' })
    }
    assert.deepEqual(seen, ['capitals', 'countries', 'capitals', 'countries'])
  })

  test('a match needs a fair number of wins, and is over once someone has them', () => {
    assert.equal(cleanSettings({ match: 3 }).match, 3)
    for (const match of [0, 1, 4, -2, '3', null]) assert.ok(!('match' in cleanSettings({ match })), String(match))
    assert.ok(!('match' in cleanSettings({ together: true, match: 3 })), 'nobody wins when teaming up')
    assert.equal(matchWon({ ...CLASSIC, match: 2 }, [1, 1]), false)
    assert.equal(matchWon({ ...CLASSIC, match: 2 }, [1, 2]), true)
    assert.equal(matchWon(CLASSIC, [9, 0]), false)
    assert.equal(settingsSummary(cleanSettings({ match: 3 }))[0], 'First to 3 wins')
  })

  test('the players choose what is in a medley', () => {
    const medley = PRESETS.find((p) => p.id === 'medley')!.settings
    const mix = (list: unknown, change: Partial<Settings> = {}) => cleanSettings({ ...medley, mix: list, ...change }).mix
    assert.deepEqual(mix(['movies', 'nonsense', 'footballers', 'movies']), ['footballers', 'movies'])
    assert.equal(mix(['movies']), undefined, 'one category is no medley')
    assert.equal(mix([...MEDLEY].reverse()), undefined, 'the usual ones need no list')
    assert.equal(mix(['movies', 'actors'], { wheel: ['detour', 'bomb'] }), undefined, 'only a medley has a mix')
    assert.deepEqual(detoursFor(cleanSettings({ ...medley, mix: ['movies', 'actors'] })), ['actors', 'movies'])
    assert.deepEqual(detoursFor(medley), MEDLEY)
    assert.ok(settingsSummary(cleanSettings({ ...medley, mix: ['movies', 'actors'] })).includes('Actors & actresses, Movies & series'))
  })

  test('without small categories at hand there is no detour, and no empty wheel', () => {
    const g = game({ chaos: 1, wheel: ['detour'] })
    assert.deepEqual([g.v.phase, g.v.rule, g.v.untilSpin], ['play', null, null])
  })

  test('who’s next needs three players and never picks the same one twice', () => {
    assert.equal(game({ chaos: 1, wheel: ['roulette'] }).v.phase, 'play')
    let n = 0
    const g = chaos('roulette', { chaos: 3 }, { names: ['Ada', 'Bo', 'Cy'], random: () => [0.1, 0.9, 0.4, 0.7][n++ % 4] })
    for (const t of ['Sweden', 'Norway', 'Yemen', 'Nepal', 'Laos', 'Spain']) {
      const { turn } = g.v
      g.say(t)
      assert.notEqual(g.v.turn, turn)
    }
  })

  test('lights out never names the letter', () => {
    const g = chaos('fog', { chaos: 3, lives: 2 })
    assert.equal(g.say('Sweden').notice!.text, 'Correct!')
    assert.equal(g.say('Peru').notice!.text, 'Wrong letter. Think back to the last answer')
    g.act({ type: 'skip' })
    assert.doesNotMatch(g.v.notice!.text, /N$/)
  })

  test('a player who leaves while the wheel turns hands it to the next one', () => {
    const g = game({ chaos: 1, wheel: ['double'] }, { names: ['Ada', 'Bo', 'Cy'] })
    g.wait(1_000)
    g.game.leave(0)
    assert.deepEqual([g.v.phase, g.v.turn], ['spin', 1])
    g.wait(SPIN_MS + READ_MS - 1_000)
    assert.deepEqual([g.v.phase, g.v.turn], ['play', 1])
  })
})

/** Bots play whole games with every mode, which finds dead ends no single case would. */
describe('whole games', () => {
  for (const category of ['countries', 'capitals'] as const) {
    test(`${category}: 150 random chaos games all finish`, () => {
      const packs = { countries: realBook('countries'), capitals: realBook('capitals') }
      const all = Object.fromEntries(Object.entries(packs).map(([c, b]) => [c, [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].flatMap((l) => {
        const found: string[] = []
        b.hasUnused(l, () => false, { backwards: false, allows: () => true })
        b.hasUnused(l, (a) => { found.push(a.name); return true })
        return found
      })]))
      const seen = new Set<string>()
      for (let round = 0; round < 150; round++) {
        let seed = round * 7919 + 1
        const random = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647 }
        const g = play(packs[category], { settings: { chaos: 1 + (round % 2), lives: 1 + (round % 3), time: [0, 10, 30][round % 3] }, names: ['Ada', 'Bo', 'Cy', 'Di'].slice(0, 2 + (round % 3)), detours: Object.values(packs), random })
        let steps = 0
        while (!g.game.over) {
          assert.ok(++steps < 3_000, `stuck in ${JSON.stringify({ rule: g.v.rule, letter: g.v.letter, phase: g.v.phase })}`)
          const v = g.v
          if (v.rule) seen.add(v.rule.id)
          if (v.phase === 'spin') { g.wait(SPIN_MS + READ_MS); continue }
          const words = all[v.current]
          const before = v.chain.length
          for (let tries = 0; tries < 60 && g.v.chain.length === before && g.v.phase === 'play' && g.v.turn === v.turn; tries++) {
            const letter = v.letter
            const fit = letter ? words.filter((w) => (v.rule?.id === 'rewind' ? w.toUpperCase().endsWith(letter) : w.toUpperCase().startsWith(letter))) : words
            if (!fit.length) break
            g.say(fit[Math.floor(random() * fit.length)])
          }
          g.wait(Math.floor(random() * 4_000))
          if (g.v.chain.length === before && !g.game.over && g.v.phase === 'play' && g.v.turn === v.turn) g.act({ type: 'give-up' })
        }
        assert.ok(g.v.result)
        assert.equal(new Set(g.v.chain.map((e) => e.id)).size, g.v.chain.length, 'no answer twice')
      }
      assert.ok(seen.size >= CHAOS.length - 1, `modes seen: ${[...seen]}`)
    })
  }
})
