import { useRef, useState, type RefObject } from 'react'
import { CAP, fitWord, linksOf } from '../lib/fit.ts'
import { firstLetter, fold, isLatin } from '../../../shared/normalize.ts'
import { Marked, useFitting, widestIn } from './Fit.tsx'

const lastLetter = (text: string) => fold(text).match(/[a-z](?=[^a-z]*$)/)?.[0].toUpperCase() ?? null

interface Props {
  input: RefObject<HTMLInputElement | null>
  value: string
  onChange: (text: string) => void
  /** The letter that is already there, if it may be seen. */
  letter: string | null
  /** The chain runs backwards, so that letter comes last. */
  atEnd: boolean
  /** Shown while nothing has been typed. */
  ghost: string
  disabled: boolean
  label: string
}

/** The answer being typed, straight onto the wall. It grows out of the letter that is already there. */
export function LiveWord({ input, value, onChange, letter, atEnd, ghost, disabled, label }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const word = useRef<HTMLDivElement>(null)
  const [focused, setFocused] = useState(false)
  // The caret is drawn as tall as the letters. In the middle of a word, the browser's own one takes over.
  const [ended, setEnded] = useState(true)
  // Whoever types the letter as well should not see it twice.
  const missing = !!letter && isLatin(value) && (atEnd ? lastLetter(value) : firstLetter(value)) !== letter
  const before = missing && !atEnd ? letter : ''
  const after = missing && atEnd ? letter.toLowerCase() : ''
  const text = before + value + after
  const shown = text || ghost

  useFitting(box, () => {
    const { clientWidth, clientHeight } = box.current!
    if (!clientWidth || !clientHeight) return
    const cap = Math.min(clientHeight * 0.8, Math.max(clientWidth * 0.36, 60), 140)
    // Room for the caret.
    const fitted = fitWord(shown, clientWidth - cap * 0.18, cap, widestIn(box.current!))
    const lead = before ? fitWord(before, 1e6, fitted.size * CAP, fitted.stretch).width : 0
    for (const el of [word.current!, input.current!]) {
      el.style.fontSize = `${fitted.size.toFixed(2)}px`
      el.style.fontStretch = `${fitted.stretch.toFixed(1)}%`
      el.style.lineHeight = `${clientHeight}px`
    }
    input.current!.style.paddingLeft = `${lead.toFixed(2)}px`
  }, [shown, before])

  const follow = () => {
    const el = input.current
    if (el) setEnded(el.selectionStart === el.value.length && el.selectionEnd === el.value.length)
  }
  const links = text ? linksOf(text, letter, null) : new Set<number>()
  const caret = !disabled && ended && <i className={`caret ${focused ? 'on' : ''}`} />
  return (
    <div ref={box} className="word">
      <input
        ref={input} value={value} disabled={disabled} maxLength={100} enterKeyHint="go" aria-label={label}
        autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false}
        className={ended ? 'ended' : ''}
        onChange={(e) => onChange(e.target.value)} onSelect={follow} onFocus={() => { setFocused(true); follow() }} onBlur={() => setFocused(false)}
      />
      <div ref={word} className={`word-shown ${text ? '' : 'ghost'}`} aria-hidden="true">
        {text ? <>{atEnd && after ? <><Marked text={before + value} links={linksOf(before + value, null, null)} />{caret}<b>{after}</b></> : <><Marked text={text} links={links} />{caret}</>}</> : <>{caret}<span>{ghost}</span></>}
      </div>
    </div>
  )
}
