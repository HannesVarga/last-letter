// Keeps the app itself available offline. Answer packs are stored separately by
// the page (see src/lib/packs.ts) because they are large and picked by category.
const CACHE = `shell-${__VERSION__}`
const SHELL = __SHELL__

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('shell-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url)
  if (event.request.method !== 'GET' || url.origin !== location.origin) return
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/socket.io/')) return

  if (event.request.mode === 'navigate') {
    // Prefer a fresh page, fall back to the saved one.
    event.respondWith(fetch(event.request).catch(() => caches.match('/')))
    return
  }
  event.respondWith(
    caches.match(event.request).then((hit) => hit ?? fetch(event.request).then((res) => {
      if (res.ok && url.pathname.startsWith('/flags/')) {
        const copy = res.clone()
        caches.open('flags').then((c) => c.put(event.request, copy))
      }
      return res
    })),
  )
})
