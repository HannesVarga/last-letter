import { CATEGORIES, type Category } from './pack.ts'

/** A run against the clock that someone else can repeat: the same category, and the same dice. */
export interface Challenge {
  category: Category
  seed: number
  /** The score to beat, and whose it is. */
  score: number
  name: string
}

const MAX_NAME = 20
export const MAX_SEED = 2 ** 31
const isCount = (n: number, max: number) => Number.isInteger(n) && n >= 0 && n < max

/** The part of a link after "?challenge=". */
export const writeChallenge = ({ category, seed, score, name }: Challenge): string => encodeURIComponent([category, seed.toString(36), score, name].join('.'))

/** Reads such a link. Anyone can edit one, so anything odd makes it null. */
export function readChallenge(raw: string | null): Challenge | null {
  // The name comes last, because it may contain dots itself.
  const [, category, seed, score, name] = raw?.match(/^([a-z]+)\.([0-9a-z]{1,6})\.(\d{1,4})\.(.*)$/su) ?? []
  if (!(CATEGORIES as readonly string[]).includes(category)) return null
  const number = parseInt(seed, 36)
  if (!isCount(number, MAX_SEED)) return null
  return { category: category as Category, seed: number, score: Number(score), name: name.replace(/\s+/g, ' ').trim().slice(0, MAX_NAME) || 'A friend' }
}
