import { useState } from 'react'
import type { Category } from '../../../shared/pack.ts'
import { useArt } from '../lib/useArt.ts'

/** The picture that belongs to an answer. It links to where it came from; without one, there is just colour. */
export function Photo({ category, id, country, plain = false }: { category: Category; id: string; country?: string; plain?: boolean }) {
  const art = useArt(category, id, country)
  const [state, setState] = useState<{ url: string; ok: boolean } | null>(null)
  if (!art.url || (state?.url === art.url && !state.ok)) return null
  const image = (
    <img
      key={art.url} src={art.url} alt="" className={state?.url === art.url ? 'ready' : ''} referrerPolicy="no-referrer" decoding="async"
      onLoad={() => setState({ url: art.url!, ok: true })} onError={() => setState({ url: art.url!, ok: false })}
    />
  )
  const kind = `photo photo-${category}`
  return art.link && !plain
    ? <a className={kind} href={art.link} target="_blank" rel="noreferrer" title={`Picture: ${art.credit}`} aria-label={`Picture: ${art.credit}`} tabIndex={-1}>{image}</a>
    : <span className={kind}>{image}</span>
}
