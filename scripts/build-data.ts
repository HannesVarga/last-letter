/**
 * Builds data/packs/*.json from Wikidata (CC0) and kworb.net listener
 * counts.
 *
 *   npm run data              refresh everything (downloads are cached in .cache/)
 *   npm run data -- --fresh   ignore the download cache
 *   npm run data -- actors    rebuild one category
 */
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { CATEGORIES, type Category, type Meta, type PackEntry } from '../shared/pack.ts'
import { oneEditAway } from '../shared/answers.ts'
import { firstLetter, isLatin, keyOf, sequelInfo, tidy } from '../shared/normalize.ts'
import { monthlyListeners, sparql } from './sources.ts'

const args = process.argv.slice(2)
if (args.includes('--fresh')) await rm('.cache/sources', { recursive: true, force: true })
const wanted = CATEGORIES.filter((c) => args.includes(c))
const built = new Date().toISOString().slice(0, 10)

const TITLE_LANGS = ['sv', 'de', 'fr', 'es', 'it', 'pt', 'da', 'nb', 'fi', 'nl', 'pl', 'tr']
/** Lesser-known films only carry these translations, to keep the pack small. */
const CORE_LANGS = ['sv', 'es', 'fr', 'de']
const MORE_LANGS = TITLE_LANGS.filter((l) => !CORE_LANGS.includes(l))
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
    for (const [id, fame] of d.fame) {
      const top = (profiles.get(id) ?? []).map((sp) => byId.get(sp)).filter((r) => !!r).sort((a, b) => b.listeners - a.listeners)[0]
      const label = d.label.get(id)
      const name = label ? trustedName(label, top?.name) : top?.name
      for (const sp of profiles.get(id) ?? []) matched.add(sp)
      if (!usable(name) || !firstLetter(name)) continue
      if (!top && fame < 2) continue
      const names = [...(top ? [top.name] : []), ...(label ? [label] : []), ...(d.alt.get(id) ?? []), ...(d.other.get(id) ?? [])]
      const meta: Meta = top ? { ml: top.listeners } : { sp: profiles.get(id)![0] }
      entries.push(entry(id, tidy(name), fame, aliasList(name, names, 8), meta))
    }
    for (const r of ranking) {
      if (matched.has(r.spotify) || !usable(r.name) || !firstLetter(r.name)) continue
      entries.push(entry(`sp:${r.spotify}`, tidy(r.name), 0, [], { ml: r.listeners }))
    }
    return entries
  },
}

/** The better of two spellings: Spotify's when Wikidata's is a slip away from it. */
function trustedName(label: string, spotify: string | undefined): string {
  if (!spotify) return label
  // Vandalism such as "Galantis someone07celebrity".
  if (label.startsWith(`${spotify} `) && /[a-z]\d+[a-z]/i.test(label.slice(spotify.length))) return spotify
  const key = keyOf(spotify)
  return key !== keyOf(label) && key.length >= 5 && [...oneEditAway(keyOf(label))].includes(key) ? spotify : label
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
      const json = `{"category":"${category}","built":"${built}","entries":[\n${lines}\n]}\n`
      await writeFile(`data/packs/${category}.json`, json)
      console.log(`✓ ${category}: ${entries.length} answers, ${(Buffer.byteLength(json) / 1e6).toFixed(1)} MB`)
    } catch (e) {
      failures.push(category)
      console.error(`✗ ${category}:`, e instanceof Error ? e.message : e)
    }
  }),
)
if (failures.length) process.exitCode = 1
