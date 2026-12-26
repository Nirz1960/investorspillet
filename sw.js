// Gemmer spillet på enheden, så det virker uden net. RET versionsnavnet ved hver ny udgave.
var CACHE = 'investor-v0.4';
var FILER = ['./', 'index.html', 'style.css', 'regler.js', 'nyheder.js', 'beregn.js', 'qr.js', 'forbindelse.js', 'chat.js', 'flere.js', 'app.js', 'manifest.json', 'ikon-180.png', 'ikon-512.png'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(FILER.map(function (f) { return new Request(f, { cache: 'reload' }); })); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (navne) {
    return Promise.all(navne.filter(function (n) { return n.indexOf('investor-') === 0 && n !== CACHE; }).map(function (n) { return caches.delete(n); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== self.location.origin) return;
  e.respondWith(caches.open(CACHE).then(function (c) { return c.match(e.request, { ignoreSearch: true }); }).then(function (r) { return r || fetch(e.request); }));
});
