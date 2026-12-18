/* Diag Pro Eco - appli agences : fonctionne aussi sans réseau (sauf l'envoi, mis en attente) */
var CACHE = 'agences-v42';
var FICHIERS = ['./', './index.html', './regles.js', './app.js', './carte.js', './qr-contact.svg', './manifest.webmanifest', './logo-96.png', './icon-180.png', './icon-192.png', './icon-512.png'];

self.addEventListener('install', function (e) {
  // « reload » : la copie gardée pour le hors-ligne vient du site, jamais d'une ancienne copie du navigateur
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return c.addAll(FICHIERS.map(function (f) { return new Request(f, { cache: 'reload' }); }));
  }).then(function () { return self.skipWaiting(); }));
});
// Ne supprime que les anciennes copies de cette appli : les autres applis du site (Pathologies, Visite…) gardent les leurs.
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k.indexOf('agences-') === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  if (new URL(req.url).origin !== self.location.origin) return; // adresses et relais : toujours par le réseau
  if (/\.vcf$/i.test(new URL(req.url).pathname)) return;        // fiche contact (carte de visite) : le téléphone l'ouvre lui-même, sans passer par ici
  e.respondWith(
    // « no-cache » : le navigateur revérifie auprès du site, pour ne jamais mélanger ancienne et nouvelle version
    fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' }).then(function (res) {
      if (res && res.ok) { var copie = res.clone(); caches.open(CACHE).then(function (c) { c.put(req, copie); }); }
      return res;
    }).catch(function () {
      return caches.match(req, { ignoreSearch: true }).then(function (r) { return r || caches.match('./index.html'); });
    })
  );
});
