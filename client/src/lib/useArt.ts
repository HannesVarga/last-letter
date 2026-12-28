import { useEffect, useState } from 'react'
import type { Category } from '../../../shared/pack.ts'
import type { Artwork } from '../../../shared/protocol.ts'

const known = new Map<string, Promise<Artwork>>()
const NONE: Artwork = { url: null }

function lookUp(category: Category, id: string): Promise<Artwork> {
  const key = `${category}/${id}`
  let job = known.get(key)
  if (!job) {
    job = fetch(`/api/art/${category}/${encodeURIComponent(id)}`)
      .then((r) => (r.ok ? (r.json() as Promise<Artwork>) : NONE))
      .catch(() => {
        known.delete(key)
        return NONE
      })
    known.set(key, job)
  }
  return job
}

/** The picture for an answer. Null means "use the illustrated card". */
export function useArt(category: Category, id: string, country?: string): Artwork {
  const flag = category === 'countries' && country ? `/flags/${country.toLowerCase()}.svg` : null
  const [art, setArt] = useState<{ id: string; art: Artwork }>({ id, art: NONE })
  useEffect(() => {
    if (flag || id.startsWith('x:')) return
    let live = true
    void lookUp(category, id).then((a) => { if (live) setArt({ id, art: a }) })
    return () => { live = false }
  }, [category, id, flag])
  if (flag) return { url: flag }
  return art.id === id ? art.art : NONE
}
