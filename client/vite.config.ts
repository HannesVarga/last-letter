import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

/** Adds what depends on the names of this build's files: a service worker, and an early start for the typeface. */
function names(): Plugin {
  return {
    name: 'last-letter-build',
    apply: 'build',
    // Almost everything on the first screen is set in this typeface, so it should not wait for the styles.
    transformIndexHtml(_html, { bundle = {} }) {
      const font = Object.keys(bundle).find((f) => /anybody-latin-standard-.*\.woff2$/.test(f))
      return font ? [{ tag: 'link', attrs: { rel: 'preload', as: 'font', type: 'font/woff2', href: `/${font}`, crossorigin: '' }, injectTo: 'head' }] : []
    },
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
  plugins: [react(), names()],
  server: {
    port: 5173,
    proxy: { '/api': api, '/socket.io': { target: api, ws: true } },
    fs: { allow: ['..'] },
  },
})
