/** On-disk and over-the-wire shape of one category's answer database. */

export const CATEGORIES = ['footballers', 'actors', 'movies', 'artists', 'games', 'brands', 'animals', 'countries', 'capitals', 'cities'] as const
export type Category = (typeof CATEGORIES)[number]

/** Categories whose numbered sequels count as one answer. */
export const NUMBERED: ReadonlySet<Category> = new Set<Category>(['movies', 'games'])

/** What players pick: a category, or a surprise that is drawn for every game. */
export type Choice = Category | 'surprise'
export const SURPRISE = 'surprise' as const

/** Older pages and saved settings may still name a category that is gone. */
export const isChoice = (value: unknown): value is Choice => value === SURPRISE || CATEGORIES.includes(value as Category)

export interface Meta {
  /** How many leading aliases are official titles (e.g. the original-language one). */
  t?: number
  /** Release year, or a range such as "2005–2020". */
  y?: string
  /** f = film, s = series. */
  k?: 'f' | 's'
  /** ISO country code: production country, or the country itself. */
  c?: string
  /** Country name for cities and brands. */
  by?: string
  /** Numbered-sequel family key. */
  g?: string
  /** Spotify monthly listeners. */
  ml?: number
  /** Spotify artist id. */
  sp?: string
}

/** [id, name, fame, aliases, meta] — fame is the number of Wikipedia editions. */
export type PackEntry = [id: string, name: string, fame: number, aliases?: string[] | 0, meta?: Meta]

export interface Pack {
  category: Category
  built: string
  /** A plain array, or anything that can produce entries one by one. */
  entries: { readonly length: number; at(i: number): PackEntry | undefined }
}
