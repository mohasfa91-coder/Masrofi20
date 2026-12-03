// مصروفي — يعمل التطبيق دون إنترنت، ويجلب آخر نسخة من الملفات عند توفر الاتصال.
const C = 'masrofi-v2';
const ASSETS = ['./', './index.html', './config.js', './sync.js', './manifest.webmanifest', './icon-192.png', './icon-512.png', './apple-touch-icon.png'];
const CDN = ['www.gstatic.com', 'fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(C).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== C).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

// ملفات التطبيق: من الشبكة أولاً (لتصل التحديثات)، ومن النسخة المحفوظة إذا انقطع الإنترنت أو تأخر أكثر من 4 ثوانٍ.
function networkFirst(req, key) {
  return new Promise(resolve => {
    let done = false;
    const fallback = () => caches.match(key || req).then(m => m || caches.match('./index.html'));
    const timer = setTimeout(() => fallback().then(m => { if (m && !done) { done = true; resolve(m); } }), 4000);
    fetch(req).then(res => {
      if (res.ok) { const cp = res.clone(); caches.open(C).then(c => c.put(key || req, cp)); }
      if (!done) { done = true; clearTimeout(timer); resolve(res); }
    }).catch(() => fallback().then(m => { if (!done) { done = true; clearTimeout(timer); resolve(m || Response.error()); } }));
  });
}

self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (r.mode === 'navigate') { e.respondWith(networkFirst(r, './index.html')); return; }
  if (u.origin === location.origin) { e.respondWith(networkFirst(r)); return; }
  // مكتبات Firebase والخطوط: من النسخة المحفوظة أولاً (لا تتغير).
  if (CDN.includes(u.host)) {
    e.respondWith(caches.match(r).then(m => m || fetch(r).then(res => {
      if (res.ok || res.type === 'opaque') { const cp = res.clone(); caches.open(C).then(c => c.put(r, cp)); }
      return res;
    })));
  }
});
