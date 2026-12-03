const CACHE_NAME = 'serein-static-v3'
const PRECACHE_URLS = [
  '/serein-icon.svg',
  '/apple-touch-icon.png',
  '/serein-icon-192.png',
  '/serein-icon-512.png',
]

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS))
  )
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  )
})

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return
  const requestUrl = new URL(event.request.url)
  if (requestUrl.origin !== self.location.origin) return

  // 页面导航强制绕过 HTTP 缓存，确保线上发版后打开立刻看到最新版本
  const fetchRequest =
    event.request.mode === 'navigate'
      ? new Request(event.request, { cache: 'no-cache' })
      : event.request

  event.respondWith(
    fetch(fetchRequest)
      .then((response) => {
        if (response.ok) {
          const clone = response.clone()
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone))
        }
        return response
      })
      .catch(() => caches.match(event.request))
  )
})
