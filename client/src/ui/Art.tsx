import { useState } from 'react'
import type { Category } from '../../../shared/pack.ts'
import { keyOf } from '../../../shared/normalize.ts'
import { useArt } from '../lib/useArt.ts'
import { CATEGORY_ICONS, Sparkle } from './Icons.tsx'

interface Props {
  category: Category
  id: string
  name: string
  country?: string
  size: 'thumb' | 'stage'
}

const hue = (text: string) => [...keyOf(text)].reduce((n, c) => (n * 31 + c.codePointAt(0)!) % 997, 7) % 4

/** The answer's picture, over an illustrated card that shows when there is none. */
export function Art({ category, id, name, country, size }: Props) {
  const art = useArt(category, id, country)
  const [state, setState] = useState<{ url: string; ok: boolean } | null>(null)
  const Icon = CATEGORY_ICONS[category]
  const ready = !!art.url && state?.url === art.url && state.ok
  const failed = !!art.url && state?.url === art.url && !state.ok
  return (
    <figure className={`art art-${size} art-${category}`}>
      <div className={`art-card art-hue-${hue(name)}`} aria-hidden={ready}>
        <Icon size={size === 'stage' ? 64 : 24} />
        {size === 'stage' && <><strong>{name}</strong><Sparkle className="s1" /><Sparkle className="s2" /></>}
      </div>
      {art.url && !failed && (
        <img
          key={art.url} src={art.url} alt={size === 'stage' ? name : ''} className={ready ? 'ready' : ''} referrerPolicy="no-referrer" decoding="async"
          onLoad={() => setState({ url: art.url!, ok: true })} onError={() => setState({ url: art.url!, ok: false })}
        />
      )}
      {size === 'stage' && ready && art.credit && <figcaption><a href={art.link} target="_blank" rel="noreferrer">Picture: {art.credit}</a></figcaption>}
    </figure>
  )
}
