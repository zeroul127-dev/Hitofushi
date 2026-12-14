// 앱을 폰에 저장해 오프라인에서도 열리게 한다. 인터넷이 되면 항상 최신 파일을 쓴다.
const CACHE = 'hitofushi-2';
const FILES = ['./', 'style.css', 'song.js', 'player.js', 'kanji.js', 'review.js', 'quiz.js', 'library.js', 'timing.js', 'app.js', 'manifest.webmanifest',
  'icon-192.png', 'icon-512.png', 'kanji.json', 'songs/' + encodeURIComponent('예시곡.txt')];
const RARELY_CHANGES = /\/kanji\.json$/; // 큰 파일이라 저장한 것을 먼저 쓴다. 바꾸면 CACHE 번호를 올린다.

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  // 같은 주소를 쓰는 다른 앱의 저장 공간은 건드리지 않는다
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('hitofushi-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE), saved = await cache.match(e.request);
    if (saved && RARELY_CHANGES.test(e.request.url)) return saved;
    try {
      const res = await fetch(e.request, { cache: 'no-cache' });
      if (res.ok) e.waitUntil(cache.put(e.request, res.clone()));
      return res;
    } catch {
      return saved || Response.error();
    }
  })());
});
