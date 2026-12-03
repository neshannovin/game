/* Offline cache so the web build works like an installed app. Bump VERSION on release. */
const VERSION = 'tidebreak-v1.0.0';
const FILES = ['./', 'index.html', 'css/style.css', 'js/data.js', 'js/ocean.js', 'js/audio.js', 'js/game.js', 'js/main.js',
  'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => e.respondWith(caches.match(e.request).then(r => r || fetch(e.request))));
