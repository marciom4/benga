/* DRN Central: service worker. Páginas e API sempre da rede (dados reais);
   arquivos estáticos ficam em cache para abrir rápido; sem internet mostra um aviso. */
const CACHE = 'drn-static-v1';
const OFFLINE = `<!DOCTYPE html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Sem conexão</title><body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#05070a;color:#e5e7eb;font-family:system-ui,sans-serif;text-align:center">
<div><div style="font-size:48px">📡</div><h1 style="font-size:20px">Sem conexão</h1><p style="color:#9ca3af">Verifique a internet e tente de novo.</p>
<button onclick="location.reload()" style="background:#22c55e;color:#04210f;border:0;border-radius:10px;padding:10px 18px;font-weight:700">Tentar de novo</button></div></body></html>`;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (url.pathname.startsWith('/api') || url.pathname.startsWith('/auth') || url.pathname.startsWith('/socket.io')) return;

  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).catch(() => new Response(OFFLINE, { headers: { 'Content-Type': 'text/html; charset=utf-8' } })));
    return;
  }
  if (/\.(css|js|svg|png|woff2?|webmanifest)$/.test(url.pathname)) {
    // Rede primeiro (o painel atualiza sempre), cache se estiver sem internet.
    e.respondWith(fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req)));
  }
});

// Clique num aviso da Central: abre (ou foca) o painel na página do aviso.
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const link = event.notification.data?.link || '/dashboard/central/notifications';
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((wins) => {
    const win = wins.find((w) => w.url.includes('/dashboard'));
    if (win) { win.navigate?.(link); return win.focus(); }
    return self.clients.openWindow(link);
  }));
});
