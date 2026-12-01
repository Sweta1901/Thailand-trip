// Offline support for the Thailand trip companion.
// On first visit (with internet) it saves the page, icons, fonts and all photos.
// After that, everything opens from the phone's storage, even in airplane mode.
// If you change index.html later, bump CACHE_VERSION so phones pick up the new copy.

const CACHE_VERSION = 'thailand-trip-v1';

const LOCAL_FILES = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png'
];

const FONT_CSS =
  'https://fonts.googleapis.com/css2?family=Noto+Sans+Oriya:wght@400;600;700&family=Playfair+Display:ital,wght@0,600;0,700;0,800;1,600&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap';

const PHOTOS = [
  'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1000&q=80',
  'https://images.unsplash.com/photo-1508009603885-50cf7c579365?auto=format&fit=crop&w=1000&q=80',
  'https://images.unsplash.com/photo-1520250497591-112f2f40a3f4?auto=format&fit=crop&w=900&q=80',
  'https://images.unsplash.com/photo-1528181304800-259b08848526?auto=format&fit=crop&w=1000&q=80',
  'https://images.unsplash.com/photo-1537956965359-7573183d1f57?auto=format&fit=crop&w=1000&q=80',
  'https://images.unsplash.com/photo-1552465011-b4e21bf6e79a?auto=format&fit=crop&w=1000&q=80',
  'https://images.unsplash.com/photo-1563492065599-3520f775eeed?auto=format&fit=crop&w=1000&q=80',
  'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=900&q=80',
  'https://images.unsplash.com/photo-1582719508461-905c673771fd?auto=format&fit=crop&w=900&q=80',
  'https://images.unsplash.com/photo-1589394815804-964ed0be2eb5?auto=format&fit=crop&w=1000&q=80'
];

// Save a cross-site file. Photos are saved in "no-cors" mode, the same way an <img> tag loads them.
async function saveRemote(cache, url, noCors) {
  try {
    const req = noCors ? new Request(url, { mode: 'no-cors' }) : new Request(url);
    const res = await fetch(req);
    if (res.ok || res.type === 'opaque') await cache.put(req, res);
    return res;
  } catch (e) {
    return null; // one missing photo should not block offline use of the rest
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_VERSION);
    await cache.addAll(LOCAL_FILES); // the page itself must be saved

    // Fonts: save the stylesheet, then every font file it points to
    const cssRes = await saveRemote(cache, FONT_CSS, false);
    if (cssRes && cssRes.ok) {
      const css = await cssRes.clone().text();
      const fontUrls = [...css.matchAll(/url\((https:[^)]+)\)/g)].map((m) => m[1]);
      await Promise.all(fontUrls.map((u) => saveRemote(cache, u, false)));
    }

    await Promise.all(PHOTOS.map((u) => saveRemote(cache, u, true)));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== CACHE_VERSION).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  // Opening the page: try the internet first (to get updates), fall back to the saved copy.
  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        // Weak hotel Wi-Fi: give up after 4 seconds and show the saved copy instead of a blank screen.
        const fresh = await Promise.race([
          fetch(req),
          new Promise((_, reject) => setTimeout(() => reject(new Error('slow')), 4000))
        ]);
        if (fresh.ok) {
          const cache = await caches.open(CACHE_VERSION);
          cache.put('./index.html', fresh.clone());
        }
        return fresh;
      } catch (e) {
        return (await caches.match('./index.html')) || (await caches.match('./'));
      }
    })());
    return;
  }

  // Everything else (photos, fonts, icons): use the saved copy first, then the internet.
  event.respondWith((async () => {
    const cached = await caches.match(req, { ignoreVary: true });
    if (cached) return cached;
    try {
      const res = await fetch(req);
      if (res.ok || res.type === 'opaque') {
        const cache = await caches.open(CACHE_VERSION);
        cache.put(req, res.clone());
      }
      return res;
    } catch (e) {
      return new Response('', { status: 504, statusText: 'Offline' });
    }
  })());
});
