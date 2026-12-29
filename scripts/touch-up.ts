/**
 * What Wikidata leaves out: entries it files under something odd, and the names
 * people really type. The builder applies this last. After editing
 * data/curated/extra.json it can also be run on its own, without downloading anything:
 * `node scripts/touch-up.ts`.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { rm } from 'node:fs/promises'
import { keyOf } from '../shared/normalize.ts'
import { CATEGORIES, type Category, type PackEntry } from '../shared/pack.ts'

interface Extra {
  /** Whole entries, used when the builder didn't find them itself. */
  entries: Partial<Record<Category, PackEntry[]>>
  /** "Q212145 The World Is Not Enough": ["TWINE"]. The id decides, and the name is there to be read. */
  names: Partial<Record<Category, Record<string, string[]>>>
  /** "Q52392 Dj patata": "Tim Curry". Somebody played a joke on Wikidata. Does nothing once the name there is put right. */
  renames: Partial<Record<Category, Record<string, string>>>
}

export function touchUp(category: Category, entries: PackEntry[]): PackEntry[] {
  const extra: Extra = JSON.parse(readFileSync('data/curated/extra.json', 'utf8'))
  const byId = new Map(entries.map((e) => [e[0], e]))
  for (const e of extra.entries[category] ?? []) {
    if (byId.has(e[0])) continue
    entries.push(e)
    byId.set(e[0], e)
  }
  for (const [who, name] of Object.entries(extra.renames[category] ?? {})) {
    const [id, ...joke] = who.split(' ')
    const e = byId.get(id)
    if (e?.[1] !== joke.join(' ')) continue
    e[1] = name
    if (e[3]) e[3] = e[3].filter((n) => keyOf(n) !== keyOf(name))
  }
  for (const [who, names] of Object.entries(extra.names[category] ?? {})) {
    const e = byId.get(who.split(' ')[0])
    if (!e) throw new Error(`${who} in extra.json is not in ${category}`)
    const old = e[3] || []
    const known = new Set([e[1], ...old].map(keyOf))
    // After the official titles, which have to stay in front.
    const at = e[4]?.t ?? 0
    e[3] = [...old.slice(0, at), ...names.filter((n) => !known.has(keyOf(n))), ...old.slice(at)]
  }
  return entries.sort((a, b) => b[2] - a[2] || (a[0] < b[0] ? -1 : 1))
}

export function writePack(category: Category, built: string, entries: PackEntry[]): number {
  const json = `{"category":"${category}","built":"${built}","entries":[\n${entries.map((e) => JSON.stringify(e)).join(',\n')}\n]}\n`
  writeFileSync(`data/packs/${category}.json`, json)
  return Buffer.byteLength(json)
}

if (import.meta.main) {
  for (const category of CATEGORIES) {
    const pack = JSON.parse(readFileSync(`data/packs/${category}.json`, 'utf8'))
    writePack(category, pack.built, touchUp(category, pack.entries))
  }
  await rm('data/ready', { recursive: true, force: true })
  console.log('✓ packs touched up. Run "npm run build" next.')
}
