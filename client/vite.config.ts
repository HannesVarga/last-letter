import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

/** Emits a service worker that knows the names of this build's files. */
function offline(): Plugin {
  return {
    name: 'last-letter-offline',
    apply: 'build',
    generateBundle(_options, bundle) {
      const files = Object.keys(bundle).filter((f) => !f.endsWith('.map') && !/-(cyrillic|hebrew|arabic|vietnamese)/.test(f)).map((f) => `/${f}`)
      const shell = ['/', '/theme.js', '/icon.svg', '/manifest.webmanifest', ...files.filter((f) => f !== '/index.html')]
      const version = createHash('sha256').update(JSON.stringify(shell)).digest('hex').slice(0, 10)
      const source = readFileSync(new URL('./sw.template.js', import.meta.url), 'utf8')
        .replace('__VERSION__', JSON.stringify(version))
        .replace('__SHELL__', JSON.stringify(shell))
      this.emitFile({ type: 'asset', fileName: 'sw.js', source })
    },
  }
}

const api = process.env.API_ORIGIN ?? 'http://localhost:3000'

export default defineConfig({
  plugins: [react(), offline()],
  server: {
    port: 5173,
    proxy: { '/api': api, '/socket.io': { target: api, ws: true } },
    fs: { allow: ['..'] },
  },
})
