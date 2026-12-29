const scope = self.registration.scope
const prefix = `co3-worklog:${scope}:`
const version = prefix + 'BUILD_ID'
const assets = BUILD_ASSETS.map(file => new URL(file, scope).href)

self.addEventListener('install', event => {
  event.waitUntil(caches.open(version).then(cache =>
    cache.addAll(assets.map(url => new Request(url, { cache: 'reload' })))))
})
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
