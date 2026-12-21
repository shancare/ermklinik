'use strict';
/* Service worker ERM Klinik — hanya mempercepat & menjaga aplikasi tetap terbuka saat internet putus.
   - Berkas aplikasi (html/js/css): JARINGAN DULU (selalu versi terbaru setelah Anda unggah ke GitHub); bila jaringan >4 dtk
     atau putus, dipakai salinan terakhir.
   - Font: cache dulu (tidak berubah).
   - GAS (data), audio, dan permintaan non-GET: TIDAK disentuh sama sekali.
   Ubah VERSI bila ingin memaksa semua perangkat membuang salinan lama. */
const VERSI = 'erm-v1';
const SHELL = ['index.html', 'css/style.css', 'css/fonts.css', 'js/config.js', 'js/icd.js', 'js/core.js', 'js/pages-front.js', 'js/pages-clinical.js', 'js/pages-admin.js', 'js/pages-kasir.js', 'js/tv.js', 'js/kios.js', 'js/app.js',
  'fonts/inter-latin-400-normal.woff2', 'fonts/inter-latin-500-normal.woff2', 'fonts/inter-latin-600-normal.woff2',
  'fonts/plus-jakarta-sans-latin-500-normal.woff2', 'fonts/plus-jakarta-sans-latin-600-normal.woff2', 'fonts/plus-jakarta-sans-latin-700-normal.woff2', 'fonts/plus-jakarta-sans-latin-800-normal.woff2',
  'fonts/jetbrains-mono-latin-500-normal.woff2', 'fonts/jetbrains-mono-latin-700-normal.woff2', 'fonts/material-symbols-outlined.woff2'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSI).then(c => Promise.allSettled(SHELL.map(u => c.add(new Request(u, { cache: 'reload' }))))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSI).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET' || r.headers.has('range')) return;
  const u = new URL(r.url);
  if (u.origin !== self.location.origin || /\/audio\//.test(u.pathname)) return;      // GAS, CDN lain, audio: biarkan peramban
  e.respondWith(/\/fonts\//.test(u.pathname) ? cacheDulu(r) : jaringanDulu(r));
});
async function cacheDulu(req) {
  const c = await caches.open(VERSI), hit = await c.match(req);
  if (hit) return hit;
  const res = await fetch(req); if (res && res.ok) c.put(req, res.clone()); return res;
}
async function jaringanDulu(req) {
  const c = await caches.open(VERSI);
  const baru = fetch(req, { cache: 'no-cache' }).then(res => { if (res && res.ok) c.put(req, res.clone()); return res; });
  baru.catch(() => {});                                                                  // hindari galat tak tertangkap bila kalah balapan
  try { return await Promise.race([baru, new Promise((_, no) => setTimeout(no, 4000))]); }
  catch (err) {
    const hit = await c.match(req, { ignoreSearch: true });
    return hit || baru;                                                                  // tak ada salinan: tunggu jaringan apa adanya
  }
}
