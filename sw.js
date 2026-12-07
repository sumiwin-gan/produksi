// Service worker sederhana: file halaman di-cache supaya app bisa dibuka cepat.
// Panggilan ke Google Apps Script (data) TIDAK di-cache, selalu ke jaringan.
const CACHE = 'charging-v2';
const FILES = ['operator.html', 'config.js', 'shim.js', 'manifest.json', 'swm-icon-192.png', 'swm-icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return; // data Apps Script tidak disentuh
  // Jaringan dulu (supaya update dari GitHub langsung terpakai), cache sebagai cadangan
  e.respondWith(
    fetch(req).then(res => {
      const copy = res.clone();
      caches.open(CACHE).then(c => c.put(req, copy));
      return res;
    }).catch(() => caches.match(req))
  );
});
