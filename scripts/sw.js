/* PocketPlay offline worker. The build fills in __V__ (version) and __F__ (every file of the app).
 * A new version is downloaded in full next to the old one. If the network drops half way the old
 * version keeps working, and the next try continues from the files already here. */
const V = '__V__', F = __F__, C = 'pp-' + V;
const home = new URL('./', self.location).href;

const old = async () => (await caches.keys()).filter((k) => /^workbox/.test(k));

self.addEventListener('install', (e) => e.waitUntil((async () => {
  const c = await caches.open(C);
  const todo = F.slice();
  const one = async () => {
    for (let f; (f = todo.pop()) !== undefined; ) {
      const url = new URL(f, home).href;
      if (await c.match(url)) continue;
      // Names in assets/ carry a hash of their content, so an old copy is the same file.
      let r = f.startsWith('assets/') ? await caches.match(url) : null;
      if (!r) r = await fetch(url, { cache: 'reload' });
      if (!r.ok) throw Error(f);
      // While a version is being published the site may still hand out the page of another one: then later again.
      if (!f && (await r.clone().text()).match(/assets\/[\w.-]+/g)?.some((a) => !F.includes(a))) throw Error('page of another version');
      await c.put(url, r);
    }
  };
  await Promise.all([one(), one(), one(), one(), one(), one()]);
  // First ever visit, or a phone still on the old Workbox version: take over by ourselves, since
  // the old pages have no button for it. Their files stay stored, so a game in progress goes on.
  if (!self.registration.active || (await old()).length) await self.skipWaiting();
})()));

self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== C && /^pp-/.test(k)) await caches.delete(k);
  await self.clients.claim();
})()));

self.addEventListener('message', (e) => { if (e.data === 'go') self.skipWaiting(); });

self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || !u.href.startsWith(home) || u.pathname.endsWith('/v.json')) return;
  const key = e.request.mode === 'navigate' ? home : u.origin + u.pathname;
  e.respondWith(caches.open(C).then((c) => c.match(key)).then((r) => r || caches.match(key)).then((r) => r || fetch(e.request)));
});
