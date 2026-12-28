import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { promisify } from 'node:util'
import { brotliCompress, constants, gzip } from 'node:zlib'
import { AnswerBook } from '../shared/answers.ts'
import { CATEGORIES, type Category } from '../shared/pack.ts'

const DIR = path.resolve(import.meta.dirname, '../data/packs')

const books = new Map<Category, Promise<AnswerBook>>()

/** Loads a category the first time someone plays it. */
export function loadBook(category: Category): Promise<AnswerBook> {
  let book = books.get(category)
  if (!book) {
    book = readFile(path.join(DIR, `${category}.json`), 'utf8').then((text) => new AnswerBook(JSON.parse(text)))
    book.catch(() => books.delete(category))
    books.set(category, book)
  }
  return book
}

export interface PackFile {
  hash: string
  brotli: Buffer
  gzip: Buffer
}

const files = new Map<Category, Promise<PackFile>>()

/** The compressed pack that browsers download for same-screen games. */
export function packFile(category: Category): Promise<PackFile> {
  let file = files.get(category)
  if (!file) {
    file = readFile(path.join(DIR, `${category}.json`)).then(async (raw) => ({
      hash: createHash('sha256').update(raw).digest('hex').slice(0, 12),
      brotli: await promisify(brotliCompress)(raw, { params: { [constants.BROTLI_PARAM_QUALITY]: 6 } }),
      gzip: await promisify(gzip)(raw, { level: 6 }),
    }))
    file.catch(() => files.delete(category))
    files.set(category, file)
  }
  return file
}

/** Content hashes, so browsers only download a pack again when it changed. */
export async function manifest(): Promise<Record<Category, { hash: string; bytes: number }>> {
  const list = await Promise.all(CATEGORIES.map(async (c) => {
    const f = await packFile(c)
    return [c, { hash: f.hash, bytes: f.brotli.length }] as const
  }))
  return Object.fromEntries(list) as Record<Category, { hash: string; bytes: number }>
}
