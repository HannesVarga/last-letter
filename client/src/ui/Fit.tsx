import { useEffect, useLayoutEffect, useRef, type CSSProperties, type ReactNode, type RefObject } from 'react'
import { fitWord, onFont, type Fitted } from '../lib/fit.ts'

const jobs = new Map<Element, () => void>()
const watcher = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver((list) => list.forEach((e) => jobs.get(e.target)?.()))

/** Calls `job` now, whenever the element changes size, and once the typeface has loaded. */
export function useFitting(box: RefObject<HTMLElement | null>, job: () => void, deps: unknown[]) {
  const latest = useRef(job)
  latest.current = job
  useLayoutEffect(() => latest.current(), deps)
  useEffect(() => {
    const el = box.current
    if (!el) return
    // The watcher can still call for an element that has just left the page.
    const run = () => { if (box.current) latest.current() }
    jobs.set(el, run)
    watcher?.observe(el)
    const stop = onFont(run)
    return () => {
      jobs.delete(el)
      watcher?.unobserve(el)
      stop()
    }
  }, [])
}

export function applyFit(el: HTMLElement, { size, stretch }: Fitted) {
  el.style.fontSize = `${size.toFixed(2)}px`
  el.style.fontStretch = `${stretch.toFixed(1)}%`
}

/** How far the styles let letters stretch here: calmer on a big screen than on a phone. */
export const widestIn = (el: Element): number | undefined => Number(getComputedStyle(el).getPropertyValue('--widest')) || undefined

interface Props {
  /** What to measure. */
  text: string
  /** The same text with some letters picked out. */
  children?: ReactNode
  /** How much of the width it may take. */
  fill?: number
  /** How far the letters may be stretched, in percent. The styles can say so too, with --widest. */
  widest?: number
  className?: string
  style?: CSSProperties
}

/** A word in capitals that fills its box: the box's height is the height of the letters. */
export function Fit({ text, children, fill = 1, widest, className = '', style }: Props) {
  const box = useRef<HTMLSpanElement>(null)
  const word = useRef<HTMLSpanElement>(null)
  useFitting(box, () => {
    const { clientWidth, clientHeight } = box.current!
    if (clientWidth && clientHeight) applyFit(word.current!, fitWord(text, clientWidth * fill, clientHeight, widest ?? widestIn(box.current!)))
  }, [text, fill, widest])
  return <span ref={box} className={`fit ${className}`} style={style}><span ref={word} className="big">{children ?? text}</span></span>
}

/** Text with the links of the chain picked out. */
export function Marked({ text, links }: { text: string; links: Set<number> }) {
  return <>{[...text].map((c, i) => (links.has(i) ? <b key={i}>{c}</b> : c))}</>
}
