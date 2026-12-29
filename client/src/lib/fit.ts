import { fold, isLatin } from '../../../shared/normalize.ts'

/** The one typeface, Anybody, can be squeezed to half its width and stretched to one and a half. Big words are this heavy. */
export const WEIGHT = 860
/** Its capitals are this tall, and its lines this far above and below the baseline, in ems. */
export const CAP = 0.6875
const NARROW = 50
const WIDE = 150
/** Tighter than this and heavy letters run into each other. */
const TIGHTEST = 66

/** How wide a word is at 100 px, squeezed and stretched as far as it goes. Everything between is a straight line. */
type Widths = [narrow: number, wide: number]
const known = new Map<string, Widths>()
let bench: HTMLElement | null = null

/** Words are always shown in capitals. */
function widthsOf(text: string): Widths {
  let widths = known.get(text)
  if (!widths) {
    if (!bench) {
      bench = document.createElement('div')
      bench.className = 'bench'
      bench.setAttribute('aria-hidden', 'true')
      bench.append(document.createElement('span'), document.createElement('span'))
      document.body.append(bench)
    }
    const [a, b] = bench.children
    a.textContent = b.textContent = text
    widths = [a.getBoundingClientRect().width, b.getBoundingClientRect().width]
    if (known.size > 2_000) known.clear()
    known.set(text, widths)
  }
  return widths
}

const waiting = new Set<() => void>()
/** Words measured before the typeface arrived have to be measured again. */
export function onFont(job: () => void): () => void {
  waiting.add(job)
  return () => { waiting.delete(job) }
}
if (typeof document !== 'undefined' && document.fonts) {
  document.fonts.addEventListener('loadingdone', () => {
    known.clear()
    waiting.forEach((job) => job())
  })
}

export interface Fitted {
  /** Font size in pixels. */
  size: number
  /** Font width in percent. */
  stretch: number
  /** How wide the word turns out. */
  width: number
}

/** Makes a word as tall as it may be and as wide as it should be: first by stretching the letters, then by shrinking them. */
export function fitWord(text: string, width: number, capHeight: number, widest = WIDE): Fitted {
  const [narrow, wide] = widthsOf(text)
  const at = (stretch: number) => narrow + ((wide - narrow) * (stretch - NARROW)) / (WIDE - NARROW)
  let size = capHeight / CAP
  if (!narrow || width <= 0) return { size, stretch: 100, width: 0 }
  const wanted = (100 * width) / size
  const stretch = wide - narrow < 1 ? 100 : Math.max(TIGHTEST, Math.min(widest, NARROW + ((wanted - narrow) / (wide - narrow)) * (WIDE - NARROW)))
  if (at(stretch) > wanted) size = (100 * width) / at(stretch)
  return { size, stretch, width: (at(stretch) * size) / 100 }
}

/** Heights for a list of words that together fill a wall: the shorter the word, the taller its line. */
export function wallHeights(words: string[], total: number, least: number): number[] {
  const weights = words.map((word) => {
    const [narrow, wide] = widthsOf(word)
    return Math.max(80, (narrow + wide) / 2) ** -0.6
  })
  const sum = weights.reduce((a, b) => a + b, 0)
  const room = Math.max(total, words.length * least)
  // Lines that would get too thin take their share from the others.
  const heights = weights.map((w) => Math.max(least, (room * w) / sum))
  const extra = heights.reduce((a, b) => a + b, 0) - room
  const spare = heights.reduce((a, h) => a + h - least, 0)
  return spare > 0 && extra > 0 ? heights.map((h) => h - (extra * (h - least)) / spare) : heights
}

const isLetter = (c: string) => /[a-z]/.test(fold(c))

/** Which characters of an answer are links of the chain: its first letter, and the one the next answer starts with. */
export function linksOf(text: string, prev: string | null, next: string | null, at?: number): Set<number> {
  const marked = new Set<number>()
  if (!isLatin(text)) return marked
  const chars = [...text]
  const is = (i: number, letter: string) => i >= 0 && fold(chars[i]).toUpperCase().includes(letter)
  const first = chars.findIndex(isLetter)
  const last = chars.findLastIndex(isLetter)
  // When the chain runs backwards, an answer hooks on with its last letter.
  if (prev) for (const i of [first, last]) if (is(i, prev)) { marked.add(i); break }
  if (next) {
    if (at === undefined) marked.add(last)
    else {
      let count = 0
      const i = chars.findIndex((c) => isLetter(c) && (count += fold(c).replace(/[^a-z]/g, '').length) > at)
      if (i >= 0) marked.add(i)
    }
  }
  return marked
}
