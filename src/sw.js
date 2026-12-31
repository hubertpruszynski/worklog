const scope = self.registration.scope
const prefix = `co3-worklog:${scope}:`
const version = prefix + 'BUILD_ID'
const assets = BUILD_ASSETS.map(file => new URL(file, scope).href)

async function precache() {
  const cache = await caches.open(version)
  const month = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Warsaw', month: '2-digit' }).format()
  const background = []
  async function store(url, priority) {
    // Vite includes the content hash in each monthly archive's URL.
    if (url.endsWith('.bin')) {
      const previous = await caches.match(url)
      if (previous) return cache.put(url, previous)
    }
    return cache.add(new Request(url, { cache: 'reload', priority }))
  }
  await Promise.all(assets.map(url => {
    const archive = url.match(/\/[a-z]+-(\d{2})-[^/]+\.bin$/)
    if (archive && archive[1] !== month) background.push(url)
    else return store(url, 'auto')
  }))
  // Leave bandwidth for the open app, but only install a complete offline version.
  for (let i = 0; i < background.length; i += 2) {
    await Promise.all(background.slice(i, i + 2).map(url => store(url, 'low')))
  }
}

self.addEventListener('install', event => event.waitUntil(precache()))
self.addEventListener('message', event => {
  if (event.data === 'activate') event.waitUntil(self.skipWaiting())
})
self.addEventListener('notificationclick', event => {
  event.notification.close()
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(windows => {
    const tab = windows.find(client => client.url.startsWith(scope))
    return tab ? tab.focus() : self.clients.openWindow(scope)
  }))
})
self.addEventListener('activate', event => {
  event.waitUntil(self.clients.claim())
  event.waitUntil(caches.keys().then(keys => Promise.all(keys
    .filter(key => key.startsWith(prefix) && key !== version).map(key => caches.delete(key)))))
})
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return
  const url = new URL(event.request.url)
  if (event.request.mode === 'navigate') url.search = ''
  const asset = url.href === scope ? assets[0] : url.href
  if (!assets.includes(asset)) return
  if (asset === assets[0] && event.request.mode === 'navigate') {
    // The online HTML points to the latest hashed assets, even while an update waits.
    event.respondWith(fetch(event.request, { cache: 'no-cache' })
      .catch(() => caches.open(version).then(cache => cache.match(asset))))
    return
  }
  event.respondWith(caches.open(version).then(async cache => await cache.match(asset) || fetch(event.request)))
})
