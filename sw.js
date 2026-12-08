/* North Pole Cam: keeps a copy of the page on the device so it still opens when the connection is slow or gone. */
const C = 'npc-1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const r = e.request; let u; try { u = new URL(r.url) } catch (err) { return }
  if (r.method !== 'GET' || u.origin !== location.origin) return;
  const pic = /\.(jpg|png|webp)$/.test(u.pathname);
  e.respondWith((async () => {
    const cache = await caches.open(C);
    const key = pic ? r : u.origin + u.pathname;          // code and story are saved once, whatever is after the question mark
    const keep = async res => { if (res && res.ok) { try { await cache.put(key, res.clone()); if (pic) for (const k of await cache.keys()) { const ku = new URL(k.url); if (ku.pathname === u.pathname && ku.search !== u.search) cache.delete(k) } } catch (err) {} } return res };
    if (pic) { const hit = await cache.match(r); return hit || keep(await fetch(r)) }          // pictures: the saved copy first (their address changes when they do)
    const net = fetch(r).then(keep);                                                         // the page, its code and the story: fresh when the network answers in time
    try { return await Promise.race([net, new Promise((_, rej) => setTimeout(() => rej(new Error('slow')), 3500))]) }
    catch (err) { const hit = await cache.match(key); if (hit) { net.catch(() => {}); return hit } return net }
  })());
});
