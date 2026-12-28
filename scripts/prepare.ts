/** Compresses and indexes the answer packs, so the server starts quickly. Part of `npm run build`. */
import { prepare } from '../server/packs.ts'

const made = await prepare()
const total = Object.values(made).reduce((sum, p) => sum + p.bytes, 0)
console.log(`✓ prepared ${Object.keys(made).length} answer packs, ${(total / 1e6).toFixed(1)} MB to download`)
