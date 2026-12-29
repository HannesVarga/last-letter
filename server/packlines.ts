import type { Category, PackEntry } from '../shared/pack.ts'

const NEWLINE = 10
const CLOSE = ']'.charCodeAt(0)

/**
 * A pack file kept as bytes. Every entry sits on its own line and is parsed when
 * someone plays it, which takes a fraction of the memory of parsed entries.
 */
export class PackLines {
  readonly category: Category
  readonly built: string
  readonly songs: string[]
  readonly entries: { readonly length: number; at(i: number): PackEntry }

  constructor(file: Buffer) {
    const next = (at: number) => {
      const end = file.indexOf(NEWLINE, at)
      return end < 0 ? file.length : end
    }
    const header = next(0)
    const { category, built } = JSON.parse(`${file.toString('utf8', 0, header)}]}`)
    this.category = category
    this.built = built

    const starts: number[] = []
    let at = header + 1
    for (; file[at] !== CLOSE; at = next(at) + 1) starts.push(at)
    const bounds = Uint32Array.from([...starts, at])
    this.entries = {
      length: starts.length,
      at: (i) => JSON.parse(file.toString('utf8', bounds[i], bounds[i + 1]).replace(/,?\n$/, '')),
    }

    // What follows is either the end or `],"songs":[` and one line per artist.
    const rest = file.toString('utf8', at, next(at)) === '],"songs":[' ? file.toString('utf8', next(at)) : null
    this.songs = rest ? JSON.parse(`[${rest.slice(0, rest.lastIndexOf('}'))}`) : []
  }
}
