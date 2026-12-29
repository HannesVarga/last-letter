import { AnswerBook } from '../../../shared/answers.ts'
import { CATEGORIES, type Category } from '../../../shared/pack.ts'
import { detoursFor, type Settings } from '../../../shared/settings.ts'
import { load, save } from './store.ts'

type Manifest = Record<Category, { hash: string; bytes: number }>

const CACHE = 'packs'
const urlOf = (category: Category, hash: string) => `/api/packs/${category}?v=${hash}`

let current: Promise<Manifest | null> | null = null

/** What the server offers now, or what it offered last time when offline. */
function manifest(): Promise<Manifest | null> {
  current ??= fetch('/api/packs')
    .then((res) => (res.ok ? (res.json() as Promise<Manifest>) : Promise.reject(new Error(String(res.status)))))
    .then((m) => {
      save('manifest', m)
      void dropRemoved()
      return m
    })
    .catch(() => {
      current = null
      return load<Manifest | null>('manifest', null)
    })
  return current
}

async function store(): Promise<Cache | null> {
  try {
    return await caches.open(CACHE)
  } catch {
    return null // Not available on plain http, except localhost.
  }
}

/** Frees the space of saved categories that are no longer part of the game. */
async function dropRemoved() {
  const cache = await store()
  const kept = new Set<string>(CATEGORIES.map((c) => `/api/packs/${c}`))
  for (const saved of (await cache?.keys()) ?? []) if (!kept.has(new URL(saved.url).pathname)) await cache!.delete(saved)
}

const unreachable = () => navigator.onLine
  ? 'Can’t reach the game server. If you run the game yourself, check that it is still running.'
  : 'You are offline and this category has not been saved on this device yet.'

async function text(category: Category): Promise<string> {
  const m = await manifest()
  if (!m) throw new Error(unreachable())
  const url = urlOf(category, m[category].hash)
  const cache = await store()
  const saved = await cache?.match(url)
  if (saved) return saved.text()
  const res = await fetch(url).catch(() => null)
  if (!res?.ok) {
    // Better an older pack than no game.
    const older = await cache?.match(`/api/packs/${category}`, { ignoreSearch: true })
    if (older) return older.text()
    throw new Error(res ? 'Could not download this category. Try again in a moment.' : unreachable())
  }
  if (cache) {
    const old = await cache.keys(`/api/packs/${category}`, { ignoreSearch: true })
    await cache.put(url, res.clone()).catch(() => {})
    await Promise.all(old.map((r) => cache.delete(r)))
  }
  return res.text()
}

let loaded: { category: Category; built: string; book: AnswerBook } | null = null

/** Only the latest category stays in memory, to be gentle on phones. */
export async function getBook(category: Category): Promise<AnswerBook> {
  if (loaded?.category === category) return loaded.book
  const raw = await text(category)
  // Let the loading screen paint before the heavy parsing starts.
  await new Promise((r) => setTimeout(r, 30))
  const book = await AnswerBook.open(JSON.parse(raw))
  loaded = { category, built: book.built, book }
  return book
}

/** Any category but the last one. Offline, it settles for one that is saved on this device. */
export async function getSurprise(last: Category | null): Promise<AnswerBook> {
  const left = CATEGORIES.filter((c) => c !== last)
  for (;;) {
    const [category] = left.splice(Math.floor(Math.random() * left.length), 1)
    try {
      return await getBook(category)
    } catch (e) {
      if (!left.length) throw e
    }
  }
}

const small = new Map<Category, AnswerBook>()

/** The categories a chaos detour can lead to. Without a connection there may be none, and then the wheel leaves detours out. */
export async function getDetours(from: Category, settings: Settings): Promise<AnswerBook[]> {
  const wanted = detoursFor(settings).filter((c) => c !== from)
  // A mix can hold the big categories, and a phone should not keep those for a game it is not playing.
  for (const c of small.keys()) if (!wanted.includes(c)) small.delete(c)
  const books = await Promise.all(wanted.map(async (c) => {
    try {
      if (!small.has(c)) small.set(c, await AnswerBook.open(JSON.parse(await text(c))))
      return small.get(c)!
    } catch {
      return null
    }
  }))
  return books.filter((b) => b !== null)
}

export interface OfflineState {
  saved: number
  total: number
  /** Megabytes still to download. */
  missing: number
}

export async function offlineState(): Promise<OfflineState | null> {
  const [m, cache] = await Promise.all([manifest(), store()])
  if (!m || !cache) return null
  let saved = 0
  let missing = 0
  for (const c of CATEGORIES) {
    if (await cache.match(urlOf(c, m[c].hash))) saved++
    else missing += m[c].bytes
  }
  return { saved, total: CATEGORIES.length, missing: missing / 1e6 }
}

export async function saveAll(onProgress: () => void) {
  for (const c of CATEGORIES) {
    await text(c)
    onProgress()
  }
}
