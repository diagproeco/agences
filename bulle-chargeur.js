/* Diagproeco - chargeur de la bulle « Un devis ou une question ? » pour diagproeco.fr
 * La seule ligne posée sur le site :
 *   <script src="https://diagproeco.github.io/agences/bulle-chargeur.js" defer></script>
 * Tout le reste vit ici, sur GitHub : changer la bulle ne demande pas de retoucher le site.
 * - regles.js : les règles des diagnostics de l'appli agences (les mêmes partout)
 * - bulle-communes.js : les communes du secteur, pour la saisie à la main de l'adresse
 * - bulle.js : la bulle
 * IA branchée le 30/11/2026 : les questions vont au « Relais IA bulle Diagproeco » (clé API rangée dans ses propriétés),
 * les demandes de devis et de rappel au relais de l'appli agences. Pour couper l'IA : ia: false.
 */
(function () {
  'use strict';
  if (window.__bulleChargeur) return;
  window.__bulleChargeur = true;
  var BASE = 'https://diagproeco.github.io/agences/';
  var VERSION = '1.3';
  window.BULLE_CONFIG = Object.assign({
    mode: 'site',
    ia: true,
    relais: 'https://script.google.com/macros/s/AKfycbzSHjyqH3vo98HWBVMfYyW6OCS05zVsBnXM26UWiuHmBoPC2pwgv_-ueGvBXWH4u96hsQ/exec',
    relaisIA: 'https://script.google.com/macros/s/AKfycbybEDW3Qlg0u2A4DhLbgiG7zU8Ra_GG9xpykSvhxeKULqPVdAaAdKWUmSYOb-XY3iev/exec',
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
