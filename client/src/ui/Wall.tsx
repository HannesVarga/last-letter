import { useEffect, useRef, useState } from 'react'
import { CATEGORY_INFO } from '../../../shared/categories.ts'
import type { ChainEntry, GameView } from '../../../shared/engine.ts'
import { linksOf, wallHeights } from '../lib/fit.ts'
import { Photo } from './Art.tsx'
import { aboutLink, detail } from './bits.tsx'
import { Fit, Marked, useFitting } from './Fit.tsx'

/** What is needed to look back on a game, whether it is still running or long over. */
export type Played = Pick<GameView, 'chain' | 'players' | 'category' | 'mode'>

/** Every player is a colour. Alone, every answer gets the next one. */
export const toneOf = (view: Pick<Played, 'players'>, e: Pick<ChainEntry, 'n' | 'player'>): number => (view.players.length === 1 ? (e.n - 1) % 4 : e.player)

/** The letter an answer had to hook onto, and the one it left behind. */
export const linksIn = (chain: ChainEntry[], i: number): Set<number> => {
  const e = chain[i]
  const before = chain[i - 1]
  return linksOf(e.text, before ? (before.rerolled ?? before.last) : null, e.rerolled ?? e.last, e.at)
}

function More({ e, view }: { e: ChainEntry; view: Played }) {
  const url = aboutLink(e.id)
  const facts = [
    detail(e),
    e.corrected && `Corrected from “${e.corrected}”`,
    e.approved && (view.mode === 'solo' ? 'Counted on your word' : `Approved by ${view.players.length > 2 ? 'the others' : 'the opponent'}`),
    e.rare && 'A deep cut: hardly anyone would think of it',
    e.rerolled && `The ${e.last} led nowhere, so the chain went on with ${e.rerolled}`,
  ].filter(Boolean) as string[]
  return (
    <div className="line-more">
      <Photo category={e.category ?? view.category} id={e.id} country={e.country} />
      <div>
        <p>Number {e.n}{view.players.length > 1 && `, by ${view.players[e.player].name}`}{e.ms !== undefined && `, in ${(e.ms / 1000).toFixed(1)} seconds`}.</p>
        {facts.map((f) => <p key={f}>{f}.</p>)}
        {url && <p><a href={url} target="_blank" rel="noreferrer">Read about {e.text}</a></p>}
      </div>
    </div>
  )
}

/** The chain itself: one line for every answer, in the colour of whoever said it. */
export function Wall({ view, poster = false }: { view: Played; poster?: boolean }) {
  const { chain, players } = view
  const list = useRef<HTMLOListElement>(null)
  const [open, setOpen] = useState<number | null>(null)
  const [heights, setHeights] = useState<number[] | null>(null)
  const alone = players.length === 1

  // A finished chain fills the screen, however short it is.
  useFitting(list, () => {
    if (!poster || !list.current) return
    // Up to 860 pixels, words go from edge to edge. On anything bigger they do not have to.
    const [most, least] = innerWidth < 700 ? [130, 46] : innerWidth <= 860 ? [180, 52] : [92, 50]
    const next = wallHeights(chain.map((e) => e.text), Math.min(innerHeight * 0.74, chain.length * most), least)
    if (!heights || next.length !== heights.length || next.some((h, i) => Math.abs(h - heights[i]) > 0.5)) setHeights(next)
  }, [chain.length, poster])

  // During the game the newest answer is always in sight.
  useEffect(() => {
    if (!poster && list.current) list.current.scrollTop = list.current.scrollHeight
  }, [chain.length, poster, open])

  if (!chain.length) return null
  return (
    <ol ref={list} className={poster ? 'wall poster' : 'wall live-wall'} aria-label="The chain so far">
      {chain.map((e, i) => {
        const category = e.category ?? view.category
        const switched = i > 0 ? category !== (chain[i - 1].category ?? view.category) : poster && chain.some((other) => other.category)
        return [
          switched && <li key={`${e.n}-category`} className="line-title">{CATEGORY_INFO[category].label}</li>,
          <li key={e.n} className={`line c${toneOf(view, e)} ${open === e.n ? 'open' : ''}`} style={poster ? { height: open === e.n ? undefined : heights?.[i], animationDelay: `${Math.min(i * 45, 900)}ms`, ['--line' as never]: heights ? `${heights[i]}px` : undefined } : undefined}>
            <button type="button" className="line-main" aria-expanded={open === e.n} onClick={() => setOpen(open === e.n ? null : e.n)}>
              <Fit text={e.text}><Marked text={e.text} links={linksIn(chain, i)} /></Fit>
              <span className="line-who">{!alone && <><span className="sr">, by </span>{players[e.player].name}</>}{e.rare && <span className="rare">Deep cut</span>}</span>
            </button>
            <Photo category={category} id={e.id} country={e.country} />
            {open === e.n && <More e={e} view={view} />}
          </li>,
        ]
      })}
    </ol>
  )
}
