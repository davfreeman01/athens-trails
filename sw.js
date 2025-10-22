self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open('tour-cache-v1').then(cache => cache.addAll([
      'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css',
      'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js',
      './','./index.html','./styles.css','./app.js','./manifest.json','./data/trails.json','./assets/icon-192.png','./assets/icon-512.png'
      './assets/icon-192.png','./assets/icon-512.png'
    ]))
  );
});
self.addEventListener('activate', (e)=>{self.clients.claim()});
self.addEventListener('fetch', (e)=>{
  const url = new URL(e.request.url);
  // Try cache-first for same-origin & images; fall back to network
  if (e.request.destination === 'image' || url.origin === location.origin || url.pathname.startsWith('/data/')){
    e.respondWith(
      caches.match(e.request).then(cached => {
        return cached || fetch(e.request).then(res => {
          const clone = res.clone();
          caches.open('tour-cache-v1').then(cache => cache.put(e.request, clone)).catch(()=>{});
          return res;
        }).catch(()=> cached);
      })
    );
  } else {
    e.respondWith(caches.match(e.request).then(resp=> resp || fetch(e.request)));
  }
});
