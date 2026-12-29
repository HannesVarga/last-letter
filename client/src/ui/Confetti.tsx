import type { CSSProperties } from 'react'

const COLOURS = ['#99e649', '#ad91ff', '#ffac52', '#7fd6ff', '#ff637d']
/** Scattered, but the same every time, so nothing jumps when the page is drawn again. */
const at = (i: number, step: number) => (i * step) % 1

const PIECES = Array.from({ length: 40 }, (_, i): CSSProperties => ({
  left: `${(at(i, 0.618) * 100).toFixed(1)}%`,
  background: COLOURS[i % COLOURS.length],
  animationDelay: `${(at(i, 0.377) * 0.9).toFixed(2)}s`,
  animationDuration: `${(2 + at(i, 0.271) * 1.6).toFixed(2)}s`,
  ['--drift' as never]: `${Math.round(at(i, 0.733) * 140 - 70)}px`,
  ['--spin' as never]: `${Math.round(at(i, 0.533) * 1400 - 700)}deg`,
}))

/** Falls once, behind the text of the panel it is in. */
export const Confetti = () => <div className="confetti" aria-hidden="true">{PIECES.map((style, i) => <i key={i} style={style} />)}</div>
