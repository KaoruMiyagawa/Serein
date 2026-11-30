const CACHE_NAME = 'serein-static-v1'

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(['/', '/manifest.webmanifest', '/orange-cat-mascot.png']))
  )
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim())
})

self.addEventListener('fetch', (event) => {
  const requestUrl = new URL(event.request.url)
  // API 请求必须读取最新数据，不缓存登录和情侣空间内容。
  if (requestUrl.port === '8000' || requestUrl.pathname.startsWith('/auth/')) return

  event.respondWith(
    caches.match(event.request).then((cachedResponse) => cachedResponse || fetch(event.request))
  )
})
