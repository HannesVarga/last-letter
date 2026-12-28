import { createApp } from './app.ts'
import { manifest } from './packs.ts'

const port = Number(process.env.PORT ?? 3000)
createApp().listen(port, () => console.log(`Last Letter is running on http://localhost:${port}`))

// Without a build, this compresses the packs before the first visitor asks for one.
manifest().catch((e) => {
  console.error('Could not read data/packs. Run "npm run data" first.', e)
  process.exit(1)
})
