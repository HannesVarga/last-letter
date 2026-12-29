import { createHash } from 'node:crypto'
import { mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { promisify } from 'node:util'
import { brotliCompress, constants, gzip } from 'node:zlib'
import { AnswerBook } from '../shared/answers.ts'
import { CATEGORIES, type Category } from '../shared/pack.ts'
import { PackLines } from './packlines.ts'

const PACKS = path.resolve(import.meta.dirname, '../data/packs')
/**
 * Made by `npm run build`: compressed downloads and finished indexes. Without
 * them the server does the same work itself, which small servers are slow at.
 */
const READY = path.resolve(import.meta.dirname, '../data/ready')

interface PackInfo {
  hash: string
  /** Size of the brotli download. */
  bytes: number
}
type Prepared = Record<Category, PackInfo & { size: number }>

const packPath = (category: Category) => path.join(PACKS, `${category}.json`)
const readyPath = (name: string) => path.join(READY, name)

/** The prepared files, unless they are missing, switched off or older than the packs. */
let prepared: Promise<Prepared | null> | undefined
function ready(): Promise<Prepared | null> {
  prepared ??= (async () => {
    if (process.env.READY_PACKS === 'off') return null
    const made = await readFile(readyPath('manifest.json'), 'utf8').then((text) => JSON.parse(text) as Prepared, () => null)
    if (!made) return null
    const sizes = await Promise.all(CATEGORIES.map(async (c) => (await stat(packPath(c))).size))
    return CATEGORIES.every((c, i) => made[c]?.size === sizes[i]) ? made : null
  })()
  return prepared
}

const books = new Map<Category, Promise<AnswerBook>>()

/** Loads a category the first time someone picks it. */
export function loadBook(category: Category): Promise<AnswerBook> {
  let book = books.get(category)
  if (!book) {
    book = (async () => {
      const made = await ready()
      const [file, saved] = await Promise.all([readFile(packPath(category)), made ? readFile(readyPath(`${category}.index`)) : null])
      // Copied when needed, because number tables must start at a multiple of four bytes.
      const bytes = saved && (saved.byteOffset % 4 ? new Uint8Array(saved) : saved)
      return new AnswerBook(new PackLines(file), bytes ? new Uint32Array(bytes.buffer, bytes.byteOffset, bytes.length / 4) : undefined)
    })()
    book.catch(() => books.delete(category))
    books.set(category, book)
  }
  return book
}

type Encoding = 'br' | 'gzip'

async function compress(raw: Buffer, quality: number) {
  const [br, gz] = await Promise.all([
    promisify(brotliCompress)(raw, { params: { [constants.BROTLI_PARAM_QUALITY]: quality } }),
    promisify(gzip)(raw, { level: quality }),
  ])
  return { hash: createHash('sha256').update(raw).digest('hex').slice(0, 12), br, gzip: gz }
}

const compressed = new Map<Category, ReturnType<typeof compress>>()
function compressNow(category: Category) {
  let file = compressed.get(category)
  if (!file) {
    file = readFile(packPath(category)).then((raw) => compress(raw, 6))
    file.catch(() => compressed.delete(category))
    compressed.set(category, file)
  }
  return file
}

/** The compressed pack that browsers download for same-screen games. */
export async function packFile(category: Category, encoding: Encoding): Promise<{ hash: string; body: Buffer }> {
  const made = await ready()
  if (made) return { hash: made[category].hash, body: await readFile(readyPath(`${category}.json.${encoding}`)) }
  const file = await compressNow(category)
  return { hash: file.hash, body: file[encoding] }
}

/** Content hashes, so browsers only download a pack again when it changed. */
export async function manifest(): Promise<Record<Category, PackInfo>> {
  const made = await ready()
  const list = await Promise.all(CATEGORIES.map(async (c) => {
    if (made) return [c, { hash: made[c].hash, bytes: made[c].bytes }] as const
    const f = await compressNow(c)
    return [c, { hash: f.hash, bytes: f.br.length }] as const
  }))
  return Object.fromEntries(list) as Record<Category, PackInfo>
}

/** Does the slow work ahead of time, as part of `npm run build`. */
export async function prepare(): Promise<Prepared> {
  await rm(READY, { recursive: true, force: true })
  await mkdir(READY, { recursive: true })
  const list = await Promise.all(CATEGORIES.map(async (c) => {
    const raw = await readFile(packPath(c))
    const file = await compress(raw, 9)
    const index = new AnswerBook(JSON.parse(raw.toString('utf8'))).saveIndex()
    await Promise.all([
      writeFile(readyPath(`${c}.json.br`), file.br),
      writeFile(readyPath(`${c}.json.gzip`), file.gzip),
      writeFile(readyPath(`${c}.index`), index),
    ])
    return [c, { hash: file.hash, bytes: file.br.length, size: raw.length }] as const
  }))
  const made = Object.fromEntries(list) as Prepared
  // Written last, so an interrupted build is never mistaken for a finished one.
  await writeFile(readyPath('manifest.json'), JSON.stringify(made))
  return made
}
