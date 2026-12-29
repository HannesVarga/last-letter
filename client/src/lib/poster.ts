import latin from '@fontsource-variable/anybody/files/anybody-latin-standard-normal.woff2?url'
import latinExt from '@fontsource-variable/anybody/files/anybody-latin-ext-standard-normal.woff2?url'
import type { ChainEntry, PlayerState } from '../../../shared/engine.ts'
import type { Category } from '../../../shared/pack.ts'
import { linksIn, toneOf } from '../ui/Wall.tsx'
import { CAP, wallHeights, WEIGHT } from './fit.ts'

const WIDTH = 1080
const EDGE = 44
/** Canvases cannot stretch a typeface, but they can use one that is always this wide. */
const STEPS = [50, 58, 67, 77, 88, 100, 112, 125, 137, 150]
const faces = new Map<number, Promise<unknown>>()

function face(stretch: number): Promise<unknown> {
  let job = faces.get(stretch)
  if (!job) {
    const make = (url: string, unicodeRange: string) => new FontFace(`Wall ${stretch}`, `url(${url})`, { weight: '100 900', stretch: `${stretch}%`, unicodeRange })
    const both = [make(latinExt, 'U+100-2BA, U+1E00-1EFF'), make(latin, 'U+0-FF, U+2000-206F, U+20AC, U+2122')]
    both.forEach((f) => document.fonts.add(f))
    job = Promise.all(both.map((f) => f.load()))
    faces.set(stretch, job)
  }
  return job
}

interface Colours {
  back: string
  ink: string
  high: string
}
/** The stylesheet is the only place where colours are defined. */
function coloursOf(name: string): Colours {
  const el = document.createElement('i')
  el.className = name
  document.body.append(el)
  const style = getComputedStyle(el)
  const colours = { back: style.getPropertyValue('--b').trim(), ink: style.getPropertyValue('--i').trim(), high: style.getPropertyValue('--h').trim() }
  el.remove()
  return colours
}

export interface PosterGame {
  /** "You win, eight in a row". */
  title: string
  chain: ChainEntry[]
  players: PlayerState[]
  category: Category
}

/** Draws a finished chain as a picture, every answer in the colour of whoever said it. */
export async function drawPoster({ title, chain, players }: PosterGame): Promise<Blob> {
  await Promise.all(STEPS.map(face))
  const columns = Math.ceil(chain.length / 20)
  const each = Math.ceil(chain.length / columns)
  const top = 128
  const bottom = 84
  const height = Math.max(1350, top + bottom + each * 108)
  const canvas = document.createElement('canvas')
  canvas.width = WIDTH
  canvas.height = height
  const c = canvas.getContext('2d')!
  const tones = [0, 1, 2, 3].map((n) => coloursOf(`c${n}`))
  const paper = coloursOf('cn')
  const upper = (text: string) => text.toLocaleUpperCase('en')
  const font = (stretch: number, size: number, weight = WEIGHT) => { c.font = `${weight} ${size}px "Wall ${stretch}", system-ui, sans-serif` }
  c.textBaseline = 'alphabetic'

  /** The widest version of the letters that fits, made to fit exactly. */
  const word = (text: string, links: Set<number>, colours: Colours, x: number, middle: number, width: number, cap: number) => {
    const letters = [...text].map((l, i) => ({ text: upper(l), high: links.has(i) }))
    const whole = letters.map((l) => l.text).join('')
    let size = cap / CAP
    const widths = STEPS.map((step) => { font(step, size); return c.measureText(whole).width })
    let step = widths.findLastIndex((w) => w <= width)
    if (step < 0) {
      step = 0
      size *= width / widths[0]
    }
    font(STEPS[step], size)
    const natural = c.measureText(whole).width
    // The steps are far apart, so the last bit is a slight stretch of the picture itself.
    const scale = step < STEPS.length - 1 && widths[0] <= width ? width / natural : 1
    c.save()
    c.translate(x, middle + (size * CAP) / 2)
    c.scale(scale, 1)
    letters.forEach((l, i) => {
      c.fillStyle = l.high ? colours.high : colours.ink
      c.fillText(l.text, c.measureText(letters.slice(0, i).map((o) => o.text).join('')).width, 0)
    })
    c.restore()
  }

  c.fillStyle = paper.back
  c.fillRect(0, 0, WIDTH, height)
  c.fillStyle = paper.ink
  let size = 56
  font(88, size, 760)
  while (size > 30 && c.measureText(title).width > WIDTH - 2 * EDGE) font(88, --size, 760)
  c.fillText(title, EDGE, top / 2 + size * 0.34)

  const wide = WIDTH / columns
  for (let column = 0; column < columns; column++) {
    const from = column * each
    const rows = chain.slice(from, from + each)
    const heights = wallHeights(rows.map((e) => e.text), height - top - bottom, 24)
    let y = top
    rows.forEach((e, i) => {
      const colours = tones[toneOf({ players }, e)]
      const h = i === rows.length - 1 ? height - bottom - y : heights[i]
      c.fillStyle = colours.back
      c.fillRect(column * wide, Math.floor(y), Math.ceil(wide), Math.ceil(h) + 1)
      // Two answers in a row by the same player still are two lines.
      if (i > 0 && toneOf({ players }, rows[i - 1]) === toneOf({ players }, e)) {
        c.fillStyle = `color-mix(in srgb, ${colours.ink} 18%, ${colours.back})`
        c.fillRect(column * wide, y, wide, 5)
      }
      word(e.text, linksIn(chain, from + i), colours, column * wide + EDGE / columns, y + h / 2, wide - (2 * EDGE) / columns, Math.min(h * 0.64, 330))
      y += h
    })
  }

  c.fillStyle = paper.back
  c.fillRect(0, height - bottom, WIDTH, bottom)
  c.fillStyle = paper.ink
  font(88, 32, 700)
  const names = players.length > 1 ? players.map((p) => p.name) : []
  let x = EDGE
  const base = height - bottom / 2 + 11
  // Names in their colours, so the picture explains itself.
  names.forEach((name, seat) => {
    c.fillStyle = tones[seat].back
    c.fillRect(x, base - 25, 26, 26)
    c.fillStyle = paper.ink
    c.fillText(name, x + 38, base)
    x += 38 + c.measureText(name).width + 34
  })
  const sign = 'Last Letter'
  c.fillText(sign, names.length ? WIDTH - EDGE - c.measureText(sign).width : EDGE, base)
  if (!names.length) c.fillText(location.host, WIDTH - EDGE - c.measureText(location.host).width, base)
  return new Promise((done, fail) => canvas.toBlob((blob) => (blob ? done(blob) : fail(new Error('The picture could not be made.'))), 'image/png'))
}
