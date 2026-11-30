/* Diagproeco - chargeur de la bulle « Un devis ou une question ? » pour diagproeco.fr
 * La seule ligne posée sur le site :
 *   <script src="https://diagproeco.github.io/agences/bulle-chargeur.js" defer></script>
 * Tout le reste vit ici, sur GitHub : changer la bulle ne demande pas de retoucher le site.
 * - regles.js : les règles des diagnostics de l'appli agences (les mêmes partout)
 * - bulle-communes.js : les communes du secteur, pour la saisie à la main de l'adresse
 * - bulle.js : la bulle
 * Mise en ligne en deux temps : ia: false tant que la clé API Claude n'est pas branchée sur le relais.
 */
(function () {
  'use strict';
  if (window.__bulleChargeur) return;
  window.__bulleChargeur = true;
  var BASE = 'https://diagproeco.github.io/agences/';
  var VERSION = '1.2';
  window.BULLE_CONFIG = Object.assign({
    mode: 'site',
    ia: false,
    relais: 'https://script.google.com/macros/s/AKfycbzSHjyqH3vo98HWBVMfYyW6OCS05zVsBnXM26UWiuHmBoPC2pwgv_-ueGvBXWH4u96hsQ/exec',
    logo: BASE + 'logo-96.png',
    viePrivee: 'https://diagproeco.fr/vie-privee-et-rgpd/',
    masquerCrisp: true
  }, window.BULLE_CONFIG || {});
  var fichiers = ['regles.js', 'bulle-communes.js', 'bulle.js'];
  function charger(i) {
    if (i >= fichiers.length) return;
    var s = document.createElement('script');
    s.src = BASE + fichiers[i] + '?v=' + VERSION;
    s.async = false;
    s.onload = s.onerror = function () { charger(i + 1); };   // sans les règles ou les communes, la bulle marche quand même
    (document.head || document.documentElement).appendChild(s);
  }
  if (document.body) charger(0);
  else document.addEventListener('DOMContentLoaded', function () { charger(0); });
})();
