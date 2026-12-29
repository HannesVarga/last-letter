import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import type { Category } from '../shared/pack.ts'
import { play, realBook } from './helpers.ts'

/** Typed answer → accepted spelling, and the main name when it differs. */
const expected: Partial<Record<Category, [string, string, string?][]>> = {
  footballers: [
    ['Kante', 'Kanté', "N'Golo Kanté"], ['Ngolo Kante', "N'Golo Kanté"], ['Ibrahimovic', 'Ibrahimović', 'Zlatan Ibrahimović'], ['Zlatan', 'Zlatan', 'Zlatan Ibrahimović'],
    ['Mbappe', 'Mbappé', 'Kylian Mbappé'], ['Odegaard', 'Ødegaard', 'Martin Ødegaard'], ['Muller', 'Müller', 'Thomas Müller'], ['Messi', 'Messi', 'Lionel Messi'],
    ['Cristiano Ronaldo', 'Cristiano Ronaldo'], ['CR7', 'CR7', 'Cristiano Ronaldo'], ['Ronaldinho', 'Ronaldinho'], ['Neymar', 'Neymar'], ['Pele', 'Pelé'], ['R9', 'R9', 'Ronaldo'],
    ['Haaland', 'Haaland', 'Erling Haaland'], ['Salah', 'Salah', 'Mohamed Salah'], ['Omar Rekik', 'Omar Rekik'],
  ],
  actors: [['Tom Hanks', 'Tom Hanks'], ['Bill Skarsgard', 'Bill Skarsgård'], ['Shah Rukh Khan', 'Shah Rukh Khan'], ['The Rock', 'The Rock', 'Dwayne Johnson']],
  movies: [
    ['Ensam hemma', 'Ensam hemma', 'Home Alone'], ['La casa de papel', 'La casa de papel', 'Money Heist'], ['Gisaengchung', 'Gisaengchung', 'Parasite'],
    ['오징어 게임', '오징어 게임', 'Squid Game'], ['Cidade de Deus', 'Cidade de Deus', 'City of God'], ['Avengers Doomsday', 'Avengers: Doomsday'], ['Matrix', 'Matrix', 'The Matrix'],
  ],
  countries: [['Sverige', 'Sverige', 'Sweden'], ['Ivory Coast', 'Ivory Coast'], ['Holland', 'Holland', 'Netherlands'], ['Taiwan', 'Taiwan'], ['Çad', 'Çad', 'Chad']],
  capitals: [['Amsterdam', 'Amsterdam'], ['Köpenhamn', 'Köpenhamn', 'Copenhagen'], ['Yaren', 'Yaren'], ['La Paz', 'La Paz'], ['Kiev', 'Kiev', 'Kyiv'], ['Rom', 'Rom', 'Rome']],
  songs: [
    ['Die with a smile', 'Die with a Smile'], ['bella ciao', 'Bella ciao'], ['Bohemian Rhapsody', 'Bohemian Rhapsody'], ['astrothunder', 'ASTROTHUNDER'], ['everything i am', 'Everything I Am'],
    ['weird fishes', 'Weird Fishes', 'Weird Fishes/Arpeggi'],
  ],
  artists: [['Robyn', 'Robyn'], ['Beatles', 'Beatles', 'The Beatles'], ['Beyonce', 'Beyoncé'], ['Kent', 'Kent']],
}

const minimum: Record<Category, number> = { footballers: 100_000, actors: 60_000, movies: 150_000, countries: 195, capitals: 195, songs: 600_000, artists: 40_000 }

for (const [category, cases] of Object.entries(expected) as [Category, [string, string, string?][]][]) {
  describe(category, () => {
    const book = realBook(category)
    test('is large enough', () => assert.ok(book.size >= minimum[category], `${book.size} answers`))
    test('recognises the examples', () => {
      for (const [typed, text, main = text] of cases) {
        const [hit] = book.lookup(typed)
        assert.ok(hit, `${typed} was not found`)
        assert.equal(hit.text.toLowerCase(), text.toLowerCase(), typed)
        assert.equal(hit.answer.name, main, typed)
      }
    })
    if (category === 'footballers') {
      test('finds one clear correction', () => {
        for (const [typed, right] of [['Zltaan', 'Zlatan'], ['Ibrahimovc', 'Ibrahimović'], ['Beckhamm', 'Beckham'], ['Andrea Prlo', 'Andrea Pirlo']]) assert.equal(book.nearest(typed, null)?.text, right)
      })
      test('plays the chain from the brief', () => {
        const g = play(book)
        for (const t of ['Andrea Pirlo', 'Omar Rekik', 'Kanté', 'Erling Haaland', 'David Beckham']) g.say(t)
        assert.equal(g.v.chain.length, 5)
        assert.equal(g.v.letter, 'M')
      })
    }
    if (category === 'movies') {
      test('offers all three Supernaturals', () => {
        const years = play(book).say('Supernatural').options.map((o) => o.year)
        for (const y of ['1933', '1977', '2005–2020']) assert.ok(years.includes(y), y)
      })
      test('knows reality and talk shows', () => {
        for (const t of ['Selling Sunset', 'Below Deck', 'Love Is Blind', 'RuPaul’s Drag Race', 'America’s Got Talent', 'Top Gear', 'Hot Ones', 'The Ellen DeGeneres Show']) assert.ok(book.lookup(t).length, t)
        assert.equal(book.lookup('91st Academy Awards').length, 0)
      })
      test('Home Alone blocks its sequels', () => {
        const g = play(book)
        const pick = (title: string) => { if (g.say(title).phase === 'choose') g.act({ type: 'choose', id: g.v.options[0].id }) }
        pick('Home Alone')
        assert.equal(g.v.chain[0].year, '1990')
        pick('Elf')
        assert.equal(g.v.letter, 'F')
        for (const e of ['Home Alone 2', 'Home Alone 3', 'Home Alone 4']) {
          const [hit] = book.lookup(e)
          assert.equal(hit?.answer.meta.g, 'homealone', e)
        }
      })
    }
    if (category === 'songs') {
      test('credits the performers in order', () => {
        assert.equal(book.lookup('Die with a smile')[0].answer.meta.by, 'Lady Gaga & Bruno Mars')
        assert.match(book.lookup('Birds of a feather')[0].answer.meta.by!, /^Billie Eilish/)
        assert.equal(book.lookup('Dancing Queen')[0].answer.meta.by, 'ABBA')
      })
      test('knows album tracks, not only singles', () => {
        const albums: Record<string, string[]> = {
          'Travis Scott': ['Astrothunder', 'R.I.P. Screw', '5% Tint', 'NC-17', 'Can’t Say', 'Houstonfornication', 'Coffee Bean', 'Antidote'],
          'Kanye West': ['Everything I Am', 'Barry Bonds', 'The Glory', 'Champion', 'Devil in a New Dress', 'Ghost Town'],
          'Frank Ocean': ['Nights', 'Self Control', 'Pyramids'],
          'Radiohead': ['Paranoid Android', 'Let Down', 'Weird Fishes'],
          'Kendrick Lamar': ['Swimming Pools', 'Money Trees'],
          'Kent': ['Musik non stop', 'Mannen i den vita hatten'],
        }
        for (const [by, titles] of Object.entries(albums)) for (const t of titles) assert.ok(book.lookup(t).slice(0, 12).some((m) => m.answer.meta.by?.includes(by)), `${t} by ${by}`)
      })
      test('offers each artist once and hides little-known covers', () => {
        const by = book.lookup('Stronger').map((m) => m.answer.meta.by)
        assert.equal(new Set(by).size, by.length)
        assert.ok(['Britney Spears', 'Kelly Clarkson', 'Kanye West'].every((a) => by.includes(a)))
        assert.equal(book.lookup('ghost town')[0].answer.meta.by, 'Kanye West')
        assert.equal(book.lookup('nights')[0].answer.meta.by, 'Frank Ocean')
        assert.deepEqual(book.lookup('Bohemian Rhapsody').map((m) => m.answer.meta.by), ['Queen'])
      })
    }
  })
}
