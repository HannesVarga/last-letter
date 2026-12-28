/**
 * Finds a picture for an accepted answer and remembers where it is.
 *
 * Only addresses are stored, never image files. Every lookup starts from an
 * answer in our own database, so this cannot be used to fetch arbitrary URLs.
 */
import { mkdirSync } from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import type { Answer } from '../shared/answers.ts'
import type { Category } from '../shared/pack.ts'
import type { Artwork } from '../shared/protocol.ts'
import { keyOf } from '../shared/normalize.ts'

const UA = 'LastLetterGame/1.0 (word game; artwork lookup)'
const TMDB = process.env.TMDB_TOKEN
const HIT_MS = 30 * 86_400_000
const MISS_MS = 3 * 86_400_000
const NOTHING: Artwork = { url: null }

const file = process.env.CACHE_DB ?? path.resolve('.cache/artwork.db')
if (file !== ':memory:') mkdirSync(path.dirname(file), { recursive: true })
const db = new DatabaseSync(file)
db.exec('PRAGMA journal_mode = WAL; CREATE TABLE IF NOT EXISTS artwork (id TEXT PRIMARY KEY, json TEXT NOT NULL, expires INTEGER NOT NULL)')
db.prepare('DELETE FROM artwork WHERE expires < ?').run(Date.now())
const read = db.prepare('SELECT json FROM artwork WHERE id = ? AND expires > ?')
const write = db.prepare('INSERT OR REPLACE INTO artwork (id, json, expires) VALUES (?, ?, ?)')

async function json(url: string, headers: Record<string, string> = {}): Promise<any> {
  const res = await fetch(url, { headers: { 'User-Agent': UA, ...headers }, signal: AbortSignal.timeout(6_000) })
  if (res.status === 404) return null
  if (!res.ok) throw new Error(`${new URL(url).host} answered ${res.status}`)
  return res.json()
}

const commons = (name: string): Artwork => ({
  url: `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(name)}?width=500`,
  credit: 'Wikimedia Commons',
  link: `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(name.replace(/ /g, '_'))}`,
})

interface Item { image?: string; imdb?: string; article?: string }

async function wikidata(id: string): Promise<Item> {
  const data = await json(`https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${id}&props=claims|sitelinks&sitefilter=enwiki&format=json`)
  const entity = data?.entities?.[id]
  const claim = (p: string): string | undefined => {
    const list = entity?.claims?.[p] ?? []
    return (list.find((c: any) => c.rank === 'preferred') ?? list[0])?.mainsnak?.datavalue?.value
  }
  return { image: claim('P18'), imdb: claim('P345'), article: entity?.sitelinks?.enwiki?.title }
}

/** The lead picture of the English Wikipedia article. */
async function wikipedia(article: string | undefined): Promise<Artwork | null> {
  if (!article || process.env.WIKIPEDIA_POSTERS === 'off') return null
  const data = await json(`https://en.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&prop=pageimages&piprop=thumbnail&pithumbsize=500&pilicense=any&titles=${encodeURIComponent(article)}`)
  const url = data?.query?.pages?.[0]?.thumbnail?.source
  return url ? { url, credit: 'Wikipedia', link: `https://en.wikipedia.org/wiki/${encodeURIComponent(article.replace(/ /g, '_'))}` } : null
}

async function tmdb(imdb: string | undefined): Promise<Artwork | null> {
  if (!TMDB || !imdb) return null
  const data = await json(`https://api.themoviedb.org/3/find/${imdb}?external_source=imdb_id`, { Authorization: `Bearer ${TMDB}` })
  const movie = data?.movie_results?.[0]
  const hit = movie ?? data?.tv_results?.[0]
  if (!hit?.poster_path) return null
  return { url: `https://image.tmdb.org/t/p/w500${hit.poster_path}`, credit: 'TMDB', link: `https://www.themoviedb.org/${movie ? 'movie' : 'tv'}/${hit.id}` }
}

async function tvmaze(imdb: string | undefined): Promise<Artwork | null> {
  if (!imdb) return null
  const show = await json(`https://api.tvmaze.com/lookup/shows?imdb=${imdb}`)
  return show?.image?.medium ? { url: show.image.original ?? show.image.medium, credit: 'TVmaze', link: show.url } : null
}

async function cover(title: string, by: string): Promise<Artwork | null> {
  const lead = by.split(/, | & /)[0]
  const right = (artist: string) => keyOf(artist).includes(keyOf(lead)) || keyOf(lead).includes(keyOf(artist))
  const deezer = await json(`https://api.deezer.com/search?limit=5&q=${encodeURIComponent(`artist:"${lead}" track:"${title}"`)}`)
  const track = deezer?.data?.find((t: any) => right(t.artist?.name ?? ''))
  if (track?.album?.cover_big) return { url: track.album.cover_big, credit: 'Deezer', link: track.link }
  const itunes = await json(`https://itunes.apple.com/search?entity=song&limit=5&term=${encodeURIComponent(`${title} ${lead}`)}`)
  const song = itunes?.results?.find((t: any) => right(t.artistName ?? ''))
  return song?.artworkUrl100 ? { url: song.artworkUrl100.replace('100x100', '500x500'), credit: 'Apple Music', link: song.trackViewUrl } : null
}

async function band(name: string): Promise<Artwork | null> {
  const data = await json(`https://api.deezer.com/search/artist?limit=3&q=${encodeURIComponent(name)}`)
  const hit = data?.data?.find((a: any) => keyOf(a.name) === keyOf(name) && !/\/artist\/\//.test(a.picture_big))
  return hit ? { url: hit.picture_big, credit: 'Deezer', link: hit.link } : null
}

/** Tries each source in turn; one that is down does not stop the others. */
async function firstOf(...sources: (() => Promise<Artwork | null>)[]): Promise<{ art: Artwork; failed: boolean }> {
  let failed = false
  for (const source of sources) {
    try {
      const art = await source()
      if (art) return { art, failed }
    } catch {
      failed = true
    }
  }
  return { art: NOTHING, failed }
}

async function find(category: Category, answer: Answer): Promise<{ art: Artwork; failed: boolean }> {
  if (category === 'songs') return firstOf(() => cover(answer.name, answer.meta.by ?? ''))
  if (!/^Q\d+$/.test(answer.id)) return category === 'artists' ? firstOf(() => band(answer.name)) : { art: NOTHING, failed: false }
  let item: Item
  try {
    item = await wikidata(answer.id)
  } catch {
    return { art: NOTHING, failed: true }
  }
  const photo = async () => (item.image ? commons(item.image) : null)
  const article = () => wikipedia(item.article)
  if (category === 'movies') {
    return answer.meta.k === 's'
      ? firstOf(() => tmdb(item.imdb), () => tvmaze(item.imdb), article, photo)
      : firstOf(() => tmdb(item.imdb), article, photo)
  }
  if (category === 'artists') return firstOf(photo, () => band(answer.name), article)
  return firstOf(photo, article)
}

const pending = new Map<string, Promise<Artwork>>()

export function artwork(category: Category, answer: Answer): Promise<Artwork> {
  const id = `${category}/${answer.id}`
  const row = read.get(id, Date.now()) as { json: string } | undefined
  if (row) return Promise.resolve(JSON.parse(row.json))
  const running = pending.get(id)
  if (running) return running
  const job = find(category, answer)
    .then(({ art, failed }) => {
      // An outage is not proof that there is no picture, so retry those soon.
      if (art.url || !failed) write.run(id, JSON.stringify(art), Date.now() + (art.url ? HIT_MS : MISS_MS))
      return art
    })
    .finally(() => pending.delete(id))
  pending.set(id, job)
  return job
}
