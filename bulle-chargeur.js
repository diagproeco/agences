/* Diagproeco - chargeur de la bulle « Un devis ou une question ? » pour diagproeco.fr
 * La seule ligne posée sur le site :
 *   <script src="https://diagproeco.github.io/agences/bulle-chargeur.js" defer></script>
 * Tout le reste vit ici, sur GitHub : changer la bulle ne demande pas de retoucher le site.
 * - regles.js : les règles des diagnostics de l'appli agences (les mêmes partout)
 * - bulle-communes.js : les communes du secteur, pour la saisie à la main de l'adresse
 * - bulle.js : la bulle
 * IA branchée le 30/11/2026 : les questions vont au « Relais IA bulle Diagproeco » (clé API rangée dans ses propriétés),
 * les demandes de devis et de rappel au relais de l'appli agences. Pour couper l'IA : ia: false.
 * 01/12/2026 : deux correctifs du site posés ici, car ce chargeur est sur toutes les pages (voir en bas).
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

  /* 01/12/2026 - Correctifs du site :
   * 1. Le bouton « Devis en ligne » de l'en-tête menait à l'accueil sans descendre au formulaire
   *    (sur téléphone, rien ne se passait) : il descend au formulaire (#devis), comme « Demander mon devis ».
   *    Sur une page qui a le formulaire, le lien reste sur la page, pour garder le gclid de Google Ads.
   * 2. Le petit bouton « Cookies » ne flotte plus à l'écran (on croyait le cookie pas accepté) :
   *    il est en bas de page, comme l'annonce le bandeau.
   */
  function reparerLiensDevis() {
    var ici = !!document.getElementById('devis');
    var liens = document.querySelectorAll('a[href]');
    for (var i = 0; i < liens.length; i++) {
      var a = liens[i], u;
      try { u = new URL(a.getAttribute('href'), location.href); } catch (e) { continue; }
      if (u.hostname.replace(/^www\./, '') !== 'diagproeco.fr' || (u.pathname !== '/' && u.pathname !== '')) continue;
      var versDevis = u.hash === '#devis' || (!u.hash && !u.search && /devis en ligne/i.test(a.textContent || ''));
      if (versDevis) a.setAttribute('href', ici ? '#devis' : 'https://diagproeco.fr/#devis');
    }
  }
  var styleCookies = document.createElement('style');
  styleCookies.textContent = '#dpe-cookies-gerer{position:static!important;left:auto!important;right:auto!important;' +
    'top:auto!important;bottom:auto!important;transform:none!important;z-index:auto!important;display:block;margin:14px auto 20px!important}';
  (document.head || document.documentElement).appendChild(styleCookies);
  function lancerCorrectifs() { try { reparerLiensDevis(); } catch (e) { /* rien */ } }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', lancerCorrectifs);
  else lancerCorrectifs();
  window.addEventListener('load', lancerCorrectifs);
})();
