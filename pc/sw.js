// Version ordinateur : l'application et les voix arrivent en paquets, ouverts ici puis gardes pour marcher sans internet.
const V = 'pc-7d78331be1', VOIX = 'voix-54f7084ef7', BASE = new URL('./', location.href).href;
const TYPES = { js: 'text/javascript', css: 'text/css', html: 'text/html; charset=utf-8', json: 'application/json', txt: 'text/plain; charset=utf-8', svg: 'image/svg+xml', webp: 'image/webp', png: 'image/png', woff2: 'font/woff2', webmanifest: 'application/manifest+json', ogg: 'audio/ogg', mp3: 'audio/mpeg' };
const type = f => TYPES[f.split('.').pop()] || 'application/octet-stream';
const sha = async b => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map(x => x.toString(16).padStart(2, '0')).join('');
const prend = async (f, s) => { const r = await fetch(BASE + f + '?v=' + s.slice(0, 10), { cache: 'no-store' }); if (!r.ok) throw Error(f + ' ' + r.status); const b = await r.arrayBuffer(); if (await sha(b) !== s) throw Error(f + ' incomplet'); return b; };
let IDX = null;
const index = async () => IDX || (IDX = await (await (await caches.open(V)).match(BASE + '~index')).json());

self.addEventListener('install', e => e.waitUntil((async () => {
  const j = await prend('index.json', '7d78331be110a5f4c32ef4ab8bd82fcc13db537cd9e86c58ed0c1e784b9e8d3b'), x = JSON.parse(new TextDecoder().decode(j)), b = await prend('app.pack', x.sha), c = await caches.open(V);
  for (const [f, [o, n]] of Object.entries(x.app)) await c.put(BASE + f, new Response(b.slice(o, o + n), { headers: { 'Content-Type': type(f), 'Content-Length': n } }));
  await c.put(BASE + '~index', new Response(j, { headers: { 'Content-Type': 'application/json' } }));
  await self.skipWaiting();
})()));
// N'efface que les caches de la version ordinateur
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (/^(pc|voix)-/.test(k) && k !== V && k !== VOIX) await caches.delete(k);
  await self.clients.claim();
})()));

const enCours = {};
const paquet = i => enCours[i] || (enCours[i] = (async () => {
  try { const c = await caches.open(VOIX), [f, , s] = (await index()).paquets[i]; if (!await c.match(BASE + f)) await c.put(BASE + f, new Response(await prend(f, s))); } finally { delete enCours[i]; }
})());
self.addEventListener('message', e => { if (e.data === 'voix') e.waitUntil((async () => { for (let i = 0; i < (await index()).paquets.length; i++) await paquet(i); })().catch(() => { })); });

async function son(f) {
  const x = await index(), t = x.voix[f]; if (!t) return new Response('', { status: 404 });
  const [i, o, n] = t, [p, , s] = x.paquets[i], c = await caches.open(VOIX), faire = b => new Response(b, { headers: { 'Content-Type': 'audio/ogg', 'Content-Length': n } });
  let r = await c.match(BASE + p); if (r) return faire((await r.blob()).slice(o, o + n));
  r = await c.match(BASE + f); if (r) return r;
  r = await fetch(`${BASE}${p}?v=${s.slice(0, 10)}`, { headers: { Range: `bytes=${o}-${o + n - 1}` } }); if (!r.ok) return new Response('', { status: 502 });
  let b = await r.blob(); if (r.status === 200) b = b.slice(o, o + n); if (b.size !== n) return new Response('', { status: 502 });
  await c.put(BASE + f, faire(b)); return faire(b);
}
async function morceau(r, g) {
  const m = /bytes=(\d*)-(\d*)/.exec(g || ''); if (!m || r.status !== 200) return r;
  const b = await r.blob(), d = m[1] ? +m[1] : Math.max(0, b.size - +m[2]), f = m[1] && m[2] ? Math.min(+m[2], b.size - 1) : b.size - 1;
  if (d >= b.size) return new Response('', { status: 416, headers: { 'Content-Range': `bytes */${b.size}` } });
  return new Response(b.slice(d, f + 1), { status: 206, headers: { 'Content-Type': r.headers.get('Content-Type'), 'Content-Range': `bytes ${d}-${f}/${b.size}`, 'Content-Length': f - d + 1, 'Accept-Ranges': 'bytes' } });
}
self.addEventListener('fetch', e => {
  const u = e.request.url.split(/[?#]/)[0]; if (e.request.method !== 'GET' || !u.startsWith(BASE)) return;
  const f = decodeURIComponent(u.slice(BASE.length)) || 'index.html';
  if (f === 'sw.js' || f.endsWith('.pack')) return;
  e.respondWith((async () => {
    if (f.startsWith('audio/')) return morceau(await son(f), e.request.headers.get('range'));
    return await (await caches.open(V)).match(BASE + f) || fetch(e.request);
  })());
});
