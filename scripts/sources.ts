import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'

const CACHE = path.resolve('.cache/sources')
const UA = 'word-game-data-builder/1.0'
const PREFIXES = `
PREFIX wd: <http://www.wikidata.org/entity/>
PREFIX wdt: <http://www.wikidata.org/prop/direct/>
PREFIX wikibase: <http://wikiba.se/ontology#>
PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>
PREFIX skos: <http://www.w3.org/2004/02/skos/core#>
PREFIX schema: <http://schema.org/>
`

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** At most two downloads at a time: the public endpoints rate-limit bursts. */
let running = 0
const queue: (() => void)[] = []
async function slot<T>(job: () => Promise<T>): Promise<T> {
  if (running >= 2) await new Promise<void>((r) => queue.push(r))
  running++
  try {
    return await job()
  } finally {
    running--
    queue.shift()?.()
  }
}

async function cached(name: string, load: () => Promise<string>): Promise<string> {
  await mkdir(CACHE, { recursive: true })
  const file = path.join(CACHE, name)
  try {
    return await readFile(file, 'utf8')
  } catch {
    const text = await load()
    await writeFile(file, text)
    return text
  }
}

async function request(url: string, init: RequestInit, label: string): Promise<Response> {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(url, { ...init, signal: AbortSignal.timeout(180_000) }).catch((e) => {
      if (attempt >= 6) throw e
      return null
    })
    if (res && (res.ok || res.status === 404)) return res
    // QLever limits query time per minute and per hour, and says how long to
    // wait. Finished downloads are cached, so a later run picks up from here.
    const wait = Number(res?.headers.get('retry-after') ?? 0)
    if (wait > 120) throw new Error(`${label}: the data source asks us to wait ${Math.ceil(wait / 60)} minutes. Run the build again after that.`)
    if (wait > 0 && attempt < 6) {
      await sleep((wait + 1) * 1000)
      continue
    }
    if (attempt >= 6) throw new Error(`${label}: gave up after HTTP ${res?.status}: ${(await res?.text())?.slice(0, 400)}`)
    await sleep(1500 * 2 ** (attempt - 1))
  }
}

/** Runs a query on QLever's public mirrors of Wikidata and MusicBrainz. Both are CC0. */
export async function sparql(label: string, body: string, source: 'wikidata' | 'musicbrainz' = 'wikidata'): Promise<string[][]> {
  const query = (source === 'wikidata' ? PREFIXES : 'PREFIX mb: <https://musicbrainz.org/rdf#>\n') + body
  const hash = createHash('sha1').update(query).digest('hex').slice(0, 12)
  const text = await cached(`${label}-${hash}.tsv`, () =>
    slot(async () => {
      const started = Date.now()
      const res = await request(
        `https://qlever.dev/api/${source}`,
        {
          method: 'POST',
          headers: { 'User-Agent': UA, Accept: 'text/tab-separated-values' },
          body: new URLSearchParams({ query }),
        },
        label,
      )
      const out = await res.text()
      console.log(`  ${label}: ${out.split('\n').length - 2} rows in ${((Date.now() - started) / 1000).toFixed(1)}s`)
      return out
    }),
  )
  return text
    .split('\n')
    .slice(1)
    .filter(Boolean)
    .map((line) => line.replace(/\r$/, '').split('\t').map(term))
}

function term(raw: string): string {
  if (raw.startsWith('<')) return raw.slice(1, -1).replace('http://www.wikidata.org/entity/', '')
  if (raw.startsWith('"')) {
    return raw
      .slice(1, raw.lastIndexOf('"'))
      .replace(/\\(.)/g, (_, c: string) => (c === 'n' || c === 't' ? ' ' : c))
  }
  return raw
}

export interface Listener {
  spotify: string
  name: string
  listeners: number
}

/** MusicBrainz ids by Wikidata id, and by `sp:` plus Spotify id. */
export async function musicbrainzIds(): Promise<Map<string, string[]>> {
  const rows = await sparql('mb-artists', `SELECT (STRAFTER(STR(?artist), "/artist/") AS ?id) (STRAFTER(?link, "/wiki/") AS ?item) WHERE {
    ?artist <https://musicbrainz.org/relationship/689870a4-a1e4-4912-b17f-7b2664215698> ?url . ?url mb:url:url ?link }`, 'musicbrainz')
  const spotify = await sparql('mb-artists-spotify', `SELECT (STRAFTER(STR(?artist), "/artist/") AS ?id) (CONCAT("sp:", STRAFTER(?link, "/artist/")) AS ?item) WHERE {
    ?artist <https://musicbrainz.org/relationship/769085a1-c2f7-4c24-a532-2375a77693bd> ?url . ?url mb:url:url ?link FILTER(STRSTARTS(?link, "https://open.spotify.com/artist/")) }`, 'musicbrainz')
  const ids = new Map<string, string[]>()
  for (const [id, item] of [...rows, ...spotify]) ids.set(item, [...(ids.get(item) ?? []), id])
  return ids
}

export interface Track {
  artist: string
  title: string
  /** Number of official editions it appears on, a fair hint of how well known it is. */
  editions: number
  /** On an album or EP, rather than only a single. */
  album: boolean
  year: string
}

/** Live, compilation, remix, DJ mix, demo, spoken word, interview, audiobook, audio drama, field recording. */
const NOT_ORIGINAL = [6, 1, 7, 8, 10, 3, 4, 5, 11, 12].map((n) => `<https://musicbrainz.org/rdf/release_group_secondary_type/${n}>`).join(' ')

/** Songs on the official albums, EPs and singles of these MusicBrainz artists. */
export async function tracks(label: string, artists: string[]): Promise<Track[]> {
  const these = `VALUES ?artist { ${artists.map((a) => `<https://musicbrainz.org/artist/${a}>`).join(' ')} }`
  const short = (v: string, kind: string) => `(STRAFTER(STR(?${v}), "/${kind}/") AS ?${v}Id)`
  const [rows, credits] = await Promise.all([
    sparql(label, `SELECT ${short('artist', 'artist')} ${short('by', 'artist-credit')} ?name (COUNT(DISTINCT ?release) AS ?editions) (MIN(?type) AS ?kind) (MIN(?date) AS ?first) WHERE {
      { SELECT DISTINCT ?artist ?group ?type ?date WHERE { ${these}
        ?c mb:artist_credit_name:artist ?artist ; mb:artist_credit_name:artist_credit ?credit ; mb:artist_credit_name:position 0 .
        ?group mb:release_group:artist_credit ?credit ; mb:release_group:type ?type .
        VALUES ?type { ${[1, 2, 3].map((n) => `<https://musicbrainz.org/rdf/release_group_primary_type/${n}>`).join(' ')} }
        OPTIONAL { ?group mb:release_group_meta:first_release_date ?date } } }
      MINUS { VALUES ?other { ${NOT_ORIGINAL} } ?group mb:release_group_secondary_type_join ?other }
      ?release mb:release:release_group ?group ; mb:release:status <https://musicbrainz.org/rdf/release_status/1> .
      ?medium mb:medium:release ?release .
      ?track mb:track:medium ?medium ; mb:track:name ?name ; mb:track:artist_credit ?by .
    } GROUP BY ?artist ?by ?name`, 'musicbrainz'),
    // Albums can hold songs by other people. Checking that here is far faster than in the query.
    sparql(`${label}-credits`, `SELECT DISTINCT ${short('artist', 'artist')} ${short('by', 'artist-credit')} WHERE { ${these} ?c mb:artist_credit_name:artist ?artist ; mb:artist_credit_name:artist_credit ?by }`, 'musicbrainz'),
  ])
  const own = new Set(credits.map(([artist, by]) => `${artist} ${by}`))
  return rows
    .filter(([artist, by]) => own.has(`${artist} ${by}`))
    .map(([artist, , title, editions, kind, first]) => ({ artist, title, editions: Number(editions), album: !kind.endsWith('/2'), year: /^\d{4}/.exec(first ?? '')?.[0] ?? '' }))
}

/**
 * Spotify monthly listeners as published by kworb.net, whose FAQ invites reuse
 * of its data. These are monthly listeners, not followers or popularity.
 */
export async function monthlyListeners(): Promise<Listener[]> {
  const rows: Listener[] = []
  for (let page = 1; page <= 60; page++) {
    const html = await cached(`kworb-listeners-${page}.html`, () =>
      slot(async () => {
        const url = `https://kworb.net/spotify/listeners${page === 1 ? '' : page}.html`
        const res = await request(url, { headers: { 'User-Agent': UA } }, `kworb ${page}`)
        await sleep(400)
        return res.status === 404 ? '' : res.text()
      }),
    )
    if (!html) break
    for (const m of html.matchAll(/artist\/([A-Za-z0-9]{22})_[^>]*>([^<]+)<\/a>.*?<\/td><td>([\d,]+)/g)) {
      rows.push({ spotify: m[1], name: decode(m[2]), listeners: Number(m[3].replace(/,/g, '')) })
    }
  }
  return rows
}

function decode(s: string): string {
  return s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
}
