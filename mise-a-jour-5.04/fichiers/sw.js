/* Hors ligne : le hub s'ouvre sans rÃ©seau. RÃ©seau d'abord (pour recevoir les mises Ã  jour), cache en secours.
   Correctif 2.28 : l'ancienne liste prÃ©-chargeait 88 fichiers js/*.js qui n'existent pas dans l'appli publiÃ©e (tout est
   rassemblÃ© dans js/tout.js) â†’ un seul 404 suffisait Ã  faire Ã©chouer l'installation du service worker, donc pas de
   mode hors ligne. Le nom du cache suit la version : chaque mise Ã  jour efface l'ancien cache. */
const VERSION = '5.04';
const CACHE = 'astra-' + VERSION;
const FICHIERS = ['./', 'index.html', 'style.css', 'refonte.css', 'icone.svg', 'manifest.webmanifest', 'js/tout.js', 'js/differe.js', 'snap-refonte.css', 'messageries.css', 'raccourcis.css', 'astra-stable.css', 'js/snap-refonte.js', 'js/messageries.js', 'js/raccourcis.js', 'js/astra-stable.js', 'astra-contexte.css', 'astra-cinema.css', 'astra-bulles.css', 'astra-theme.css', 'astra-journee.css', 'js/astra-journee.js', 'js/astra-contexte.js', 'js/astra-cinema.js', 'js/astra-bulles.js', 'js/astra-migration.js', 'astra-optimiseur.css', 'js/astra-optimiseur.js'];
self.addEventListener('install', e => {
  // chaque fichier sÃ©parÃ©ment : un fichier manquant n'empÃªche plus l'installation
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(FICHIERS.map(f => c.add(new Request(f, { cache: 'reload' })).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== CACHE).map(x => caches.delete(x)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  // version.json et mise-a-jour.json : jamais servis depuis le cache (sinon une mise Ã  jour peut rester invisible)
  if (/(version|mise-a-jour)\.json$/.test(u.pathname)) { e.respondWith(fetch(e.request, { cache: 'no-store' })); return; }
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => { if (r.ok) { const copie = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copie)); } return r; })
    .catch(() => caches.match(e.request).then(r => r || caches.match('index.html'))));
});
