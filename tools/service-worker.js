// build-pwa.mjs prefixes the version and integrity of every file in dist.
const scope = self.registration.scope
const prefix = 'brain-isles:' + scope + '#'
const current = prefix + version
const urls = new Map(Object.keys(files).map((path) => [new URL(path, scope).href, path]))

async function install() {
  const cache = await caches.open(current)
  const previous = (await caches.keys()).filter((name) => name.startsWith(prefix) && name !== current)
  const entries = urls.entries()
  async function download() {
    for (const [url, path] of entries) {
      // Reuse Vite's content-addressed files, including the offline fonts and Phaser.
      if (path.startsWith('assets/') && previous.length) {
        const hit = await caches.match(url, { cacheName: previous[0], ignoreVary: true })
        if (hit) {
          await cache.put(url, hit)
          continue
        }
      }
      const response = await fetch(url, { cache: 'reload', integrity: files[path] })
      if (!response.ok) throw new Error('Offline download failed for ' + path)
      await cache.put(url, response)
    }
  }
  // Incomplete installs must never replace a working version.
  try {
    await Promise.all(Array.from({ length: 6 }, download))
  } catch (error) {
    await caches.delete(current)
    throw error
  }
}
self.addEventListener('install', (event) => event.waitUntil(install()))

// Let open games finish on their original version. Do not force a reload.
self.addEventListener('activate', (event) =>
  event.waitUntil(
    (async () => {
      const names = await caches.keys()
      for (const name of names) if (name.startsWith(prefix) && name !== current) await caches.delete(name)
      await self.clients.claim()
    })(),
  ),
)

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET' || !request.url.startsWith(scope)) return
  const url = new URL(request.url)
  url.search = ''
  if (url.href === scope) url.pathname += 'index.html'
  if (!urls.has(url.href)) return
  event.respondWith(
    caches.match(url.href, { cacheName: current, ignoreVary: true }).then((hit) => hit || fetch(request)),
  )
})
