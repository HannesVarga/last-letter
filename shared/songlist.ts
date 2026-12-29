import type { PackEntry } from './pack.ts'

/**
 * Hundreds of thousands of album tracks, stored as one line per artist:
 *
 *   Kanye West ⇥ =2004 ⇥ 9All Falls Down ⇥ 7Spaceship ⇥ =2007 ⇥ cChampion …
 *
 * "=2007" sets the year for what follows, and each title starts with its fame
 * as one base-36 character. Songs are only unpacked when they are looked up,
 * which keeps the category small enough for phones.
 */
export interface Song {
  by: string
  title: string
  year: string
  fame: number
}

const TAB = '\t'
const FIRST_YEAR = 1850

export function packSongs(songs: Song[]): string[] {
  const artists = new Map<string, Song[]>()
  for (const s of songs) {
    const list = artists.get(s.by)
    if (list) list.push(s)
    else artists.set(s.by, [s])
  }
  return [...artists].map(([by, list]) => {
    let year = ''
    const parts = [by]
    for (const s of list.sort((a, b) => (a.year < b.year ? -1 : a.year > b.year ? 1 : b.fame - a.fame || (a.title < b.title ? -1 : 1)))) {
      if (s.year !== year) parts.push(`=${s.year}`)
      year = s.year
      parts.push(Math.min(35, s.fame).toString(36) + s.title)
    }
    return parts.join(TAB)
  })
}

export class SongList {
  readonly length: number
  private readonly lines: string[]
  private readonly starts: Uint32Array
  /** Line number × 256 + years since FIRST_YEAR, or 0 for an unknown year. */
  private readonly places: Uint32Array

  constructor(lines: string[]) {
    this.lines = lines
    let most = 0
    for (const line of lines) for (let at = line.indexOf(TAB); at >= 0; at = line.indexOf(TAB, at + 1)) most++
    const starts = new Uint32Array(most)
    const places = new Uint32Array(most)
    let count = 0
    lines.forEach((line, n) => {
      let year = 0
      for (let at = line.indexOf(TAB); at >= 0; at = line.indexOf(TAB, at + 1)) {
        if (line[at + 1] === '=') {
          year = Math.max(0, Math.min(255, Number(line.slice(at + 2, at + 6)) - FIRST_YEAR || 0))
          continue
        }
        starts[count] = at + 1
        places[count++] = n * 256 + year
      }
    })
    this.length = count
    this.starts = starts.subarray(0, count)
    this.places = places.subarray(0, count)
  }

  /** Everyone with album tracks in the list. */
  artists(): Set<string> {
    return new Set(this.lines.map((line) => line.slice(0, line.indexOf(TAB))))
  }

  title(i: number): string {
    const line = this.lines[this.places[i] >>> 8]
    const start = this.starts[i]
    const end = line.indexOf(TAB, start)
    return line.slice(start + 1, end < 0 ? undefined : end)
  }

  at(i: number): PackEntry {
    const line = this.lines[this.places[i] >>> 8]
    const title = this.title(i)
    const by = line.slice(0, line.indexOf(TAB))
    const year = this.places[i] & 255
    return [`m${i}-${check(title + by)}`, title, Number.parseInt(line[this.starts[i]], 36), 0, year ? { by, y: String(year + FIRST_YEAR) } : { by }]
  }

  /** The position of an id made by `at`, or -1 when it comes from another version of the list. */
  find(id: string): number {
    const i = Number(/^m(\d+)-/.exec(id)?.[1] ?? -1)
    return i >= 0 && i < this.length && this.at(i)[0] === id ? i : -1
  }
}

function check(text: string): string {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  return (h >>> 0).toString(36)
}
