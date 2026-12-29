/**
 * Builds data/packs/*.json from Wikidata and MusicBrainz (both CC0) and
 * kworb.net listener counts.
 *
 *   npm run data              refresh everything (downloads are cached in .cache/)
 *   npm run data -- --fresh   ignore the download cache
 *   npm run data -- songs     rebuild one category
 */
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { CATEGORIES, type Category, type Meta, type PackEntry } from '../shared/pack.ts'
import { oneEditAway } from '../shared/answers.ts'
import { firstLetter, isLatin, keyOf, sequelInfo, tidy } from '../shared/normalize.ts'
import { packSongs, type Song } from '../shared/songlist.ts'
import { monthlyListeners, musicbrainzIds, sparql, tracks } from './sources.ts'
import { songTitle } from './titles.ts'

const args = process.argv.slice(2)
if (args.includes('--fresh')) await rm('.cache/sources', { recursive: true, force: true })
const wanted = CATEGORIES.filter((c) => args.includes(c))
const built = new Date().toISOString().slice(0, 10)

const TITLE_LANGS = ['sv', 'de', 'fr', 'es', 'it', 'pt', 'da', 'nb', 'fi', 'nl', 'pl', 'tr']
/** Lesser-known films only carry these translations, to keep the pack small. */
const CORE_LANGS = ['sv', 'es', 'fr', 'de']
const MORE_LANGS = TITLE_LANGS.filter((l) => !CORE_LANGS.includes(l))
/** Placeholders used as performers: "group of humans", "various artists", "anonymous", "unknown". */
const GENERIC = new Set(['Q16334295', 'Q3108914', 'Q4233718', 'Q24238356'])
/** Filled in by the songs builder. */
let albumSongs: Song[] = []
const inLangs = (langs: string[]) => `FILTER(LANG(?l) IN (${langs.map((l) => `"${l}"`).join(',')}))`

type Multi = Map<string, string[]>
function group(rows: string[][]): Multi {
  const map: Multi = new Map()
  for (const [id, value] of rows) {
    if (!value) continue
    const list = map.get(id)
    if (list) list.push(value)
    else map.set(id, [value])
  }
  return map
}
const single = (rows: string[][]) => new Map(rows.map(([id, v]) => [id, v]))

/** Everything we read about a set of items, whatever the category. */
async function describe(name: string, where: string, extraLangs: string[], extraMin = 0) {
  const [fame, en, mul, alt, other] = await Promise.all([
    sparql(`${name}-fame`, `SELECT DISTINCT ?p ?s WHERE { ${where} }`),
    sparql(`${name}-en`, `SELECT DISTINCT ?p ?l WHERE { ${where} ?p rdfs:label ?l FILTER(LANG(?l)="en") }`),
    sparql(`${name}-mul`, `SELECT DISTINCT ?p ?l WHERE { ${where} ?p rdfs:label ?l FILTER(LANG(?l)="mul") }`),
    sparql(`${name}-alt`, `SELECT DISTINCT ?p ?l WHERE { ${where} ?p skos:altLabel ?l ${inLangs(['en', 'mul'])} }`),
    sparql(`${name}-langs`, `SELECT DISTINCT ?p ?l WHERE { ${where} FILTER(?s >= ${extraMin}) ?p rdfs:label ?l ${inLangs(extraLangs)} }`),
  ])
  const label = new Map([...single(mul), ...single(en)])
  return { fame: new Map(fame.map(([id, s]) => [id, Number(s)])), label, alt: group(alt), other: group(other) }
}

/** Tidies aliases: drops junk and anything that already matches an earlier name. */
function aliasList(name: string, candidates: string[], max: number, minLen = 2): string[] {
  const seen = new Set([keyOf(name)])
  const out: string[] = []
  for (const raw of candidates) {
    const text = tidy(raw)
    const key = keyOf(text)
    if (key.length < minLen || text.length > 70 || seen.has(key)) continue
    if (isLatin(text) && !firstLetter(text)) continue
    seen.add(key)
    out.push(text)
    if (out.length >= max) break
  }
  return out
}

function entry(id: string, name: string, fame: number, aliases: string[] = [], meta: Meta = {}): PackEntry {
  const hasMeta = Object.keys(meta).length > 0
  if (hasMeta) return [id, name, fame, aliases.length ? aliases : 0, meta]
  return aliases.length ? [id, name, fame, aliases] : [id, name, fame]
}

/** Keeps short names such as Rom (Rome in Swedish) but not codes and abbreviations such as ITA, qat or Lon. */
const notCode = (name: string) => keyOf(name).length > 3 || /^\p{Lu}\p{Ll}{2}$/u.test(name)
const usable = (name: string | undefined): name is string => !!name && name.length <= 90 && isLatin(name)

async function people(category: Category, where: string, curated: Record<string, string[]> = {}): Promise<PackEntry[]> {
  const d = await describe(category, where, ['sv', 'de', 'fr', 'es', 'it', 'pt', 'tr'], 15)
  const byName = new Map<string, string>()
  for (const [id, fame] of d.fame) {
    const name = d.label.get(id)
    if (name && fame > (d.fame.get(byName.get(name) ?? '') ?? -1)) byName.set(name, id)
  }
  const extra = new Map<string, string[]>()
  for (const [name, aliases] of Object.entries(curated)) {
    const id = byName.get(name)
    if (!id) console.warn(`  ! curated ${category} "${name}" was not found under that name`)
    else extra.set(id, aliases)
  }
  const entries: PackEntry[] = []
  for (const [id, fame] of d.fame) {
    const name = d.label.get(id)
    if (!usable(name) || !firstLetter(name)) continue
    const names = [...(extra.get(id) ?? []), ...(d.alt.get(id) ?? []), ...(d.other.get(id) ?? [])].filter(isLatin)
    entries.push(entry(id, tidy(name), fame, aliasList(name, names, 14)))
  }
  return entries
}

const builders: Record<Category, () => Promise<PackEntry[]>> = {
  async footballers() {
    const curated = JSON.parse(await readFile('data/curated/footballers.json', 'utf8'))
    return people(
      'footballers',
      '{ ?p wdt:P106 wd:Q937857 ; wikibase:sitelinks ?s FILTER(?s >= 5) } UNION { ?p wdt:P106 wd:Q937857 ; wdt:P27 wd:Q34 ; wikibase:sitelinks ?s FILTER(?s >= 2) }',
      curated,
    )
  },

  async actors() {
    const jobs = 'VALUES ?o { wd:Q33999 wd:Q10800557 wd:Q10798782 wd:Q2405480 }'
    return people(
      'actors',
      `{ ${jobs} ?p wdt:P106 ?o ; wikibase:sitelinks ?s FILTER(?s >= 6) } UNION { ${jobs} ?p wdt:P106 ?o ; wdt:P27 wd:Q34 ; wikibase:sitelinks ?s FILTER(?s >= 2) }`,
    )
  },

  async movies() {
    const scope = (cls: string, min: number) =>
      `{ ?p wdt:P31/wdt:P279* wd:${cls} ; wikibase:sitelinks ?s FILTER(?s >= ${min}) } UNION { ?p wdt:P31/wdt:P279* wd:${cls} ; wdt:P495 wd:Q34 ; wikibase:sitelinks ?s FILTER(?s >= 2) }`
    // Smaller productions with an English article only get their main title. The
    // tiniest films are added when they share a title with a known one, so that
    // the "which one did you mean?" popup is complete.
    const minor = (cls: string) =>
      `?p wdt:P31/wdt:P279* wd:${cls} ; wikibase:sitelinks ?s FILTER(?s >= 1) ?w schema:about ?p ; schema:isPartOf <https://en.wikipedia.org/> .`
    const tree = (cls: string) => `?p wdt:P31/wdt:P279* wd:${cls} .`
    // Reality, talk and game shows are often filed as plain "television program".
    // Naming the types keeps out episodes, award ceremonies and commercials.
    const typed = (types: string) => `VALUES ?t { ${types} } ?p wdt:P31 ?t .`
    const listed = (types: string) => `${typed(types)} ?p wikibase:sitelinks ?s FILTER(?s >= 1) ?w schema:about ?p ; schema:isPartOf <https://en.wikipedia.org/> .`
    const shows = 'wd:Q15416 wd:Q1407245 wd:Q1484397 wd:Q3421644 wd:Q336181 wd:Q10676514 wd:Q7603925 wd:Q11664270 wd:Q11086742 wd:Q182415 wd:Q14346334 wd:Q1358344'
    const specials = 'wd:Q1261214 wd:Q123126551 wd:Q104775758'
    const kinds = [
      { k: 'f' as const, tag: 'specials', main: listed(specials), any: typed(specials) },
      { k: 's' as const, tag: 'shows', main: listed(shows), any: typed(shows) },
      { k: 'f' as const, tag: 'f', main: scope('Q11424', 6), any: tree('Q11424'), minor: minor('Q11424') },
      { k: 's' as const, tag: 's', main: scope('Q5398426', 4), any: tree('Q5398426'), minor: minor('Q5398426') },
    ]
    const found = await Promise.all(
      kinds.map(async ({ k, tag, main, any, minor }) => {
        const [d, more, small, original, released, started, ended, country] = await Promise.all([
          describe(`movies-${tag}`, main, CORE_LANGS),
          sparql(`movies-${tag}-more-langs`, `SELECT DISTINCT ?p ?l WHERE { ${main} FILTER(?s >= 20) ?p rdfs:label ?l ${inLangs(MORE_LANGS)} }`),
          !minor ? [] : sparql(`movies-${tag}-minor`, `SELECT DISTINCT ?p ?l ?s WHERE { ${minor} ?p rdfs:label ?l FILTER(LANG(?l)="en") }`),
          sparql(`movies-${tag}-original`, `SELECT DISTINCT ?p ?l WHERE { ${main} ?p wdt:P1476 ?l }`),
          sparql(`movies-${tag}-released`, `SELECT ?p (MIN(YEAR(?d)) AS ?y) WHERE { ${any} ?p wdt:P577 ?d } GROUP BY ?p`),
          sparql(`movies-${tag}-started`, `SELECT ?p (MIN(YEAR(?d)) AS ?y) WHERE { ${any} ?p wdt:P580 ?d } GROUP BY ?p`),
          sparql(`movies-${tag}-ended`, `SELECT ?p (MAX(YEAR(?d)) AS ?y) WHERE { ${any} ?p wdt:P582 ?d } GROUP BY ?p`),
          sparql(`movies-${tag}-country`, `SELECT DISTINCT ?p ?c WHERE { ${any} ?p wdt:P495/wdt:P297 ?c }`),
        ])
        return { k, d, more: group(more), small, original: group(original), released: single(released), started: single(started), ended: single(ended), countries: group(country) }
      }),
    )
    const taken = new Set<string>()
    const titles = new Set<string>()
    const same = new Set<string>()
    const draft: PackEntry[] = []
    const add = (src: (typeof found)[number], id: string, name: string, fame: number, aliases: string[], official: number) => {
      const start = src.started.get(id) ?? src.released.get(id)
      const end = src.ended.get(id)
      const y = src.k === 's' && start && end && end !== start ? `${start}–${end}` : start
      // The same production is sometimes listed twice in Wikidata.
      const twin = `${keyOf(name)}|${src.k}|${start}`
      if (taken.has(id) || (start && same.has(twin))) return
      taken.add(id)
      same.add(twin)
      titles.add(keyOf(name))
      const meta: Meta = { k: src.k }
      if (official) meta.t = official
      if (y) meta.y = y
      // Co-productions list countries in no particular order; name one only when
      // it is clear which to name.
      const from = src.countries.get(id) ?? []
      const c = from.length === 1 ? from[0] : ['US', 'GB'].find((code) => from.includes(code))
      if (c) meta.c = c
      draft.push(entry(id, tidy(name), fame, aliases, meta))
    }
    for (const src of [...found].reverse()) {
      const ranked = [...src.d.fame].sort((a, b) => b[1] - a[1])
      for (const [id, fame] of ranked) {
        const originals = src.original.get(id) ?? []
        const name = src.d.label.get(id) ?? originals.find(usable) ?? src.d.other.get(id)?.find(usable)
        // "91st Academy Awards" is an evening, not a show.
        if (!usable(name) || /^\d+(st|nd|rd|th) .*(awards?|ceremony)/i.test(name)) continue
        const official = aliasList(name, originals, 2)
        const all = aliasList(name, [...official, ...(src.d.alt.get(id) ?? []), ...(src.d.other.get(id) ?? []), ...(src.more.get(id) ?? [])], 12)
        add(src, id, name, fame, all, official.length)
      }
    }
    for (const src of found) {
      for (const [id, name, fame] of [...src.small].sort((a, b) => Number(b[2]) - Number(a[2]))) {
        // Many shows that are huge in one country, such as Selling Sunset, have few translations.
        const wanted = src.k === 's' || Number(fame) >= 3 || titles.has(keyOf(name))
        if (usable(name) && firstLetter(name) && wanted) add(src, id, name, Number(fame), [], 0)
      }
    }
    for (const e of draft) {
      const sequel = sequelInfo(e[1])
      if (sequel && (sequel.explicit || titles.has(sequel.base))) e[4]!.g = sequel.base
    }
    return draft
  },

  async countries() {
    const { ids, langs, names, curated } = await countryItems()
    return [...ids].map(([code, id]) => {
      const name = names.get(code)!
      const aliases = aliasList(name, [...(curated.aliases[code] ?? []), ...(langs.get(id) ?? []).filter(notCode)], 40)
      return entry(id, name, 300, aliases, { c: code })
    })
  },

  async capitals() {
    const { ids, names } = await countryItems()
    const overrides: Record<string, string[]> = JSON.parse(await readFile('data/curated/capitals.json', 'utf8'))
    const codes = `VALUES (?code ?c) { ${[...ids].map(([c, id]) => `("${c}" wd:${id})`).join(' ')} }`
    const [current, cities] = await Promise.all([
      sparql('capitals-current', `SELECT DISTINCT ?code ?p WHERE { ${codes} ?c wdt:P36 ?p }`),
      sparql('capitals-cities', `SELECT DISTINCT ?code ?p ?l ?s WHERE { ${codes} ?p wdt:P17 ?c ; wikibase:sitelinks ?s FILTER(?s >= 40) ?p rdfs:label ?l FILTER(LANG(?l) IN ("en","mul")) }`),
    ])
    const chosen = new Map<string, { code: string; name: string }>()
    for (const code of ids.keys()) {
      for (const spec of overrides[code] ?? []) {
        // "Yaren=Yaren District": the name to show, then the name to look up.
        const [city, listed = city] = spec.split('=')
        const hit = cities.filter((r) => r[0] === code && keyOf(r[2]) === keyOf(listed)).sort((a, b) => Number(b[3]) - Number(a[3]))[0]
        if (hit) chosen.set(hit[1], { code, name: city })
        else console.warn(`  ! capital "${city}" (${code}) not found`)
      }
      if (!overrides[code]) for (const [, p] of current.filter((r) => r[0] === code)) chosen.set(p, { code, name: '' })
    }
    const list = `VALUES ?p { ${[...chosen.keys()].map((id) => `wd:${id}`).join(' ')} } ?p wikibase:sitelinks ?s .`
    const d = await describe('capitals', list, TITLE_LANGS)
    return [...chosen].flatMap(([id, { code, name }]) => {
      const title = name || d.label.get(id)
      if (!usable(title)) return []
      const other = [...(d.other.get(id) ?? []).filter(notCode), ...(d.alt.get(id) ?? []).filter((n) => keyOf(n).length > 3)].filter((n) => !n.includes(','))
      return [entry(id, title, d.fame.get(id) ?? 1, aliasList(title, other, 24), { c: code, by: names.get(code)! })]
    })
  },

  async songs() {
    const types = 'VALUES ?t { wd:Q7366 wd:Q134556 wd:Q105543609 wd:Q55850593 wd:Q207628 }'
    const performed = `{ ${types} ?p wdt:P31 ?t ; wdt:P175 ?artist ; wikibase:sitelinks ?s FILTER(?s >= 1) }`
    // Traditional songs such as "Bella ciao" have no performer; credit the composer.
    const composed = `{ VALUES ?t { wd:Q7366 wd:Q134556 wd:Q105543609 wd:Q23691 wd:Q1322187 wd:Q332564 } ?p wdt:P31 ?t ; wikibase:sitelinks ?s FILTER(?s >= 5) FILTER NOT EXISTS { ?p wdt:P175 ?any } }`
    const [d, c, creditRows, composerRows, year, about, corrections] = await Promise.all([
      describe('songs', performed, ['sv', 'es', 'fr', 'de'], 1),
      describe('songs-composed', composed, ['sv', 'es', 'fr', 'de', 'it'], 1),
      creditNames('songs-credits', performed),
      creditNames('songs-composers', `${composed} ?p wdt:P86 ?artist .`),
      sparql('songs-year', `SELECT ?p (MIN(YEAR(?d)) AS ?y) WHERE { ${performed} ?p wdt:P577 ?d } GROUP BY ?p`),
      sparql('songs-about', `SELECT DISTINCT ?p ?l WHERE { ${performed} ?p schema:description ?l FILTER(LANG(?l)="en") }`),
      artistNames(),
    ])
    const credits = new Map<string, Map<string, string>>()
    for (const [id, artist, name] of [...creditRows, ...composerRows]) {
      if (GENERIC.has(artist)) continue
      if (!credits.has(id)) credits.set(id, new Map())
      credits.get(id)!.set(artist, corrections.get(artist) ?? name)
    }
    const years = single(year)
    const blurb = single(about)
    const best = new Map<string, PackEntry>()
    /** The song itself, or null when the artist only covered it. */
    const known = new Map<string, PackEntry | null>()
    const all = [...[...d.fame].map(([id, f]) => ({ id, f, d })), ...[...c.fame].map(([id, f]) => ({ id, f, d: c }))]
    for (const { id, f: fame, d: src } of all.sort((x, y) => y.f - x.f)) {
      const other = src.other.get(id) ?? []
      const name = src.label.get(id) ?? other.find(usable)
      if (!usable(name)) continue
      // Wikidata lists cover versions too, in no particular order. Its
      // description names the original performers in order: "2024 single by
      // Lady Gaga and Bruno Mars".
      const text = keyOf(blurb.get(id) ?? '')
      const at = (n: string) => text.indexOf(keyOf(n))
      const everyone = [...new Set(credits.get(id)?.values() ?? [])]
      const named = everyone.filter((n) => at(n) >= 0).sort((x, y) => at(x) - at(y))
      const by = (named.length ? named : everyone.sort((x, y) => x.localeCompare(y)).slice(0, 3)).slice(0, 5)
      const credit = by.length > 1 ? `${by.slice(0, -1).join(', ')} & ${by.at(-1)}` : (by[0] ?? 'Traditional')
      const dedupe = `${keyOf(name)}|${keyOf(by[0] ?? '')}`
      const remember = (song: PackEntry) => {
        for (const [artist, n] of credits.get(id) ?? []) {
          for (const title of [name, name.replace(/\s*[([].*$/, '')]) {
            const key = `${artist}|${keyOf(title)}`
            if (!known.get(key)) known.set(key, by.includes(n) ? song : null)
          }
        }
      }
      const twin = best.get(dedupe)
      if (twin) {
        remember(twin)
        continue
      }
      const meta: Meta = { by: credit }
      if (years.get(id)) meta.y = years.get(id)
      const names = [...(src.alt.get(id) ?? []), ...other].filter((n) => isLatin(n) && !/\(.*\)/.test(n))
      const song = entry(id, tidy(name), fame, aliasList(name, names, 5), meta)
      best.set(dedupe, song)
      remember(song)
    }
    albumSongs = await albumTracks(known)
    return [...best.values()]
  },

  async artists() {
    const where = '?p wdt:P1902 ?sp ; wikibase:sitelinks ?s FILTER(?s >= 1)'
    const [ranking, d, ids] = await Promise.all([
      monthlyListeners(),
      describe('artists', where, ['sv', 'es', 'de', 'fr'], 15),
      sparql('artists-spotify', `SELECT DISTINCT ?p ?sp WHERE { ${where} }`),
    ])
    const byId = new Map(ranking.map((r) => [r.spotify, r]))
    console.log(`  listener ranking: ${ranking.length} artists, lowest ${Math.min(...ranking.map((r) => r.listeners)).toLocaleString('en')}`)
    const matched = new Set<string>()
    const entries: PackEntry[] = []
    const profiles = group(ids)
    spotifyOf.clear()
    for (const [id, fame] of d.fame) {
      const top = (profiles.get(id) ?? []).map((sp) => byId.get(sp)).filter((r) => !!r).sort((a, b) => b.listeners - a.listeners)[0]
      const label = d.label.get(id)
      const name = label ? trustedName(label, top?.name) : top?.name
      for (const sp of profiles.get(id) ?? []) matched.add(sp)
      if (!usable(name) || !firstLetter(name)) continue
      if (!top && fame < 2) continue
      const names = [...(top ? [top.name] : []), ...(label ? [label] : []), ...(d.alt.get(id) ?? []), ...(d.other.get(id) ?? [])]
      if (top) spotifyOf.set(id, top.spotify)
      const meta: Meta = top ? { ml: top.listeners } : { sp: profiles.get(id)![0] }
      entries.push(entry(id, tidy(name), fame, aliasList(name, names, 8), meta))
    }
    for (const r of ranking) {
      if (matched.has(r.spotify) || !usable(r.name) || !firstLetter(r.name)) continue
      spotifyOf.set(`sp:${r.spotify}`, r.spotify)
      entries.push(entry(`sp:${r.spotify}`, tidy(r.name), 0, [], { ml: r.listeners }))
    }
    return entries
  },
}

/** Ranked artists' Spotify ids by entry id, filled in by the artists builder. */
const spotifyOf = new Map<string, string>()

/**
 * How many official editions a song needs before it is included. Everything by
 * the most played artists counts; further down, only what was released again.
 */
function editionsNeeded(listeners: number, wikipedias: number): number {
  if (listeners >= 10_000_000) return 1
  return listeners >= 2_000_000 || wikipedias >= 25 ? 2 : 3
}
/** Some artists have thousands of recordings. Keep the most released ones. */
const MOST_SONGS = 300

/**
 * Album tracks from MusicBrainz by every artist in the listener ranking. Songs we
 * already have, by "artist|title", are only made as well known as they are there.
 */
async function albumTracks(known: Map<string, PackEntry | null>): Promise<Song[]> {
  const [entries, ids] = await Promise.all([builders.artists(), musicbrainzIds()])
  const artists = entries.filter((e) => spotifyOf.has(e[0])).sort((a, b) => b[4]!.ml! - a[4]!.ml!)
  const byMbid = new Map<string, PackEntry>()
  for (const e of artists) {
    for (const mbid of [...(ids.get(`sp:${spotifyOf.get(e[0])}`) ?? []), ...(ids.get(e[0]) ?? [])]) if (!byMbid.has(mbid)) byMbid.set(mbid, e)
  }
  const all = [...byMbid.keys()]
  console.log(`  MusicBrainz knows ${new Set(byMbid.values()).size} of ${artists.length} ranked artists`)
  const batches = Array.from({ length: Math.ceil(all.length / 300) }, (_, i) => all.slice(i * 300, (i + 1) * 300))
  const songs = new Map<string, Song & { editions: number; artist: PackEntry }>()
  await Promise.all(batches.map(async (batch, i) => {
    for (const t of await tracks(`mb-songs-${i}`, batch)) {
      const title = songTitle(t.title)
      const artist = byMbid.get(t.artist)!
      const key = title && `${artist[0]}|${keyOf(title)}`
      if (!key) continue
      const same = songs.get(key)
      if (!same) songs.set(key, { by: artist[1], title, year: t.year, fame: 0, editions: t.editions, artist })
      else {
        // The most common spelling wins: "Astrothunder" over "ASTROTHUNDER".
        if (t.editions > same.editions) same.title = title
        same.editions = Math.max(same.editions, t.editions)
        if (t.year && (!same.year || t.year < same.year)) same.year = t.year
      }
    }
  }))
  const count = new Map<PackEntry, number>()
  return [...songs].sort((a, b) => b[1].editions - a[1].editions).flatMap(([key, { by, title, year, editions, artist }]) => {
    const listeners = artist[4]!.ml!
    // On the scale of Wikipedia editions: about 1 for an obscure song, 13 for a Kanye West album track.
    const fame = Math.max(1, Math.round(Math.log2(listeners / 250_000) * (0.5 + 0.25 * Math.log2(1 + editions))))
    const same = known.get(key)
    if (same) same[2] = Math.max(same[2], fame)
    if (known.has(key)) return []
    const nth = (count.get(artist) ?? 0) + 1
    if (nth > MOST_SONGS || editions < editionsNeeded(listeners, artist[2])) return []
    count.set(artist, nth)
    return [{ by, title, year, fame }]
  })
}

async function creditNames(name: string, where: string): Promise<string[][]> {
  const query = (lang: string) =>
    sparql(`${name}-${lang}`, `SELECT DISTINCT ?p ?artist ?n WHERE { ${where} ?artist rdfs:label ?n FILTER(LANG(?n)="${lang}") }`)
  const [en, mul] = await Promise.all([query('en'), query('mul')])
  return [...mul, ...en]
}

/** The better of two spellings: Spotify's when Wikidata's is a slip away from it. */
function trustedName(label: string, spotify: string | undefined): string {
  if (!spotify) return label
  // Vandalism such as "Galantis someone07celebrity".
  if (label.startsWith(`${spotify} `) && /[a-z]\d+[a-z]/i.test(label.slice(spotify.length))) return spotify
  const key = keyOf(spotify)
  return key !== keyOf(label) && key.length >= 5 && [...oneEditAway(keyOf(label))].includes(key) ? spotify : label
}

/** Artist names whose Wikidata label is currently misspelled. */
async function artistNames(): Promise<Map<string, string>> {
  const [ranking, rows] = await Promise.all([
    monthlyListeners(),
    sparql('artists-spotify-names', 'SELECT DISTINCT ?p ?sp ?l WHERE { ?p wdt:P1902 ?sp ; wikibase:sitelinks ?s FILTER(?s >= 1) ?p rdfs:label ?l FILTER(LANG(?l)="en") }'),
  ])
  const names = new Map(ranking.map((r) => [r.spotify, r.name]))
  const fixes = new Map<string, string>()
  for (const [id, sp, label] of rows) {
    const better = trustedName(label, names.get(sp))
    if (better !== label) fixes.set(id, better)
  }
  return fixes
}

interface CuratedCountries { codes: string; items: Record<string, string>; names: Record<string, string>; aliases: Record<string, string[]> }

async function countryItems() {
  const curated: CuratedCountries = JSON.parse(await readFile('data/curated/countries.json', 'utf8'))
  const codes = curated.codes.split(' ')
  const plain = codes.filter((c) => !curated.items[c])
  const pinned = Object.entries(curated.items).map(([c, id]) => `("${c}" wd:${id})`).join(' ')
  const values = `{ VALUES ?code { ${plain.map((c) => `"${c}"`).join(' ')} } ?p wdt:P297 ?code } UNION { VALUES (?code ?p) { ${pinned} } } ?p wikibase:sitelinks ?s .`
  const [items, labels, langs] = await Promise.all([
    sparql('countries-items', `SELECT DISTINCT ?code ?p ?s WHERE { ${values} }`),
    sparql('countries-en', `SELECT DISTINCT ?p ?l WHERE { ${values} ?p rdfs:label ?l FILTER(LANG(?l)="en") }`),
    sparql('countries-langs', `SELECT DISTINCT ?p ?l WHERE { ${values} { ?p rdfs:label ?l ${inLangs(TITLE_LANGS)} } UNION { ?p wdt:P1705 ?l } UNION { ?p skos:altLabel ?l FILTER(LANG(?l)="en") } }`),
  ])
  const label = single(labels)
  const ids = new Map<string, string>()
  const names = new Map<string, string>()
  for (const code of codes) {
    const hit = items.filter((r) => r[0] === code).sort((a, b) => Number(b[2]) - Number(a[2]))[0]
    if (!hit) throw new Error(`No Wikidata item for country ${code}`)
    ids.set(code, hit[1])
    names.set(code, curated.names[code] ?? label.get(hit[1])!)
  }
  return { ids, names, langs: group(langs), curated }
}

await mkdir('data/packs', { recursive: true })
// The next `npm run build` prepares these again from the new packs.
await rm('data/ready', { recursive: true, force: true })
const failures: string[] = []
await Promise.all(
  (wanted.length ? wanted : CATEGORIES).map(async (category) => {
    try {
      const entries = (await builders[category]()).sort((a, b) => b[2] - a[2] || (a[0] < b[0] ? -1 : 1))
      const lines = entries.map((e) => JSON.stringify(e)).join(',\n')
      const more = category === 'songs' ? packSongs(albumSongs) : []
      const songs = more.length ? `,"songs":[\n${more.map((l) => JSON.stringify(l)).join(',\n')}\n]` : ''
      const json = `{"category":"${category}","built":"${built}","entries":[\n${lines}\n]${songs}}\n`
      await writeFile(`data/packs/${category}.json`, json)
      console.log(`✓ ${category}: ${entries.length + (more.length ? albumSongs.length : 0)} answers, ${(Buffer.byteLength(json) / 1e6).toFixed(1)} MB`)
    } catch (e) {
      failures.push(category)
      console.error(`✗ ${category}:`, e instanceof Error ? e.message : e)
    }
  }),
)
if (failures.length) process.exitCode = 1
