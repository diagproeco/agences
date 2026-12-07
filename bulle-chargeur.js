/* Diagproeco - chargeur de la bulle « Un devis ou une question ? » pour diagproeco.fr
 * La seule ligne posée sur le site :
 *   <script src="https://diagproeco.github.io/agences/bulle-chargeur.js" defer></script>
 * Tout le reste vit ici, sur GitHub : changer la bulle ne demande pas de retoucher le site.
 * - regles.js : les règles des diagnostics de l'appli agences (les mêmes partout)
 * - bulle-communes.js : les communes du secteur, pour la saisie à la main de l'adresse
 * - bulle.js : la bulle
 * IA branchée le 30/11/2026 : les questions vont au « Relais IA bulle Diagproeco » (clé API rangée dans ses propriétés),
 * les demandes de devis et de rappel au relais de l'appli agences. Pour couper l'IA : ia: false.
 * 01/12/2026 : correctifs du site posés ici, car ce chargeur est sur toutes les pages (voir en bas).
 */
(function () {
  'use strict';
  if (window.__bulleChargeur) return;
  window.__bulleChargeur = true;
  var BASE = 'https://diagproeco.github.io/agences/';
  var VERSION = '1.6';   // 07/12/2026 : lien du SMS d'appel manqué (…/nous-contacter/?sms#rappel) qui ouvre la bulle sur « Être rappelé »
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

  /* 3. Formulaire de devis du site (NEX-Forms) : plus besoin de toucher « Etape suivante ».
   *    Quand toutes les questions de l'écran ont une réponse, on passe tout seul à l'écran suivant ;
   *    sinon, après un choix, on descend à la question suivante. « Etape précédente » reste pour revenir.
   *    Jamais d'envoi automatique : « Recevoir votre devis » reste à toucher.
   */
  function visible(el) {
    if (!el) return false;
    var r = el.getBoundingClientRect(), cs = window.getComputedStyle(el);
    return r.width > 0 && r.height > 0 && cs.display !== 'none' && cs.visibility !== 'hidden';
  }
  function formulaireDevis() { return document.querySelector('form.submit-nex-form'); }
  function etapeCourante(f) {
    var e = f.querySelectorAll('.step');
    for (var i = 0; i < e.length; i++) if (visible(e[i])) return e[i];
    return null;
  }
  function boutonSuivant(etape) {
    var b = etape.querySelectorAll('button, a, input[type=button]');
    for (var i = 0; i < b.length; i++) if (visible(b[i]) && /suivante/i.test(b[i].textContent || b[i].value || '')) return b[i];
    return null;
  }
  function questions(etape) {
    var g = etape.querySelectorAll('.form_field'), out = [];
    for (var i = 0; i < g.length; i++) {
      if (!visible(g[i]) || g[i].querySelector('.form_field')) continue;     // conteneur de colonnes : on prend les champs dedans
      if (/next-button|prev-button|submit-button/.test(g[i].className)) continue;
      out.push(g[i]);
    }
    return out;
  }
  function repondue(g) {
    var c = g.querySelectorAll('input[type=radio], input[type=checkbox]'), i;
    if (c.length) { for (i = 0; i < c.length; i++) if (c[i].checked) return true; return false; }
    var t = g.querySelectorAll('input[type=text], input[type=email], input[type=tel], input[type=number], textarea, select');
    if (!t.length) return true;                                            // titre, texte, image
    var tranches = g.querySelectorAll('button:not(.nex-step)').length > 0;  // boutons par tranches : champ caché rempli au clic
    if (!tranches && !/\brequired\b/.test(g.className)) return true;        // champ facultatif
    for (i = 0; i < t.length; i++) if (String(t[i].value || '').trim() === '' && (tranches || visible(t[i]))) return false;
    return true;
  }
  var minuteurAuto = null, dernierChamp = null, faireDefiler = false;
  function verifierEtape() {
    minuteurAuto = null;
    var f = formulaireDevis(); if (!f) return;
    var etape = etapeCourante(f); if (!etape) return;
    var suivant = boutonSuivant(etape); if (!suivant) return;               // dernier écran : l'envoi reste à toucher
    var qs = questions(etape), ici = qs.indexOf(dernierChamp), manque = false, prochaine = null;
    for (var i = 0; i < qs.length; i++) {
      if (repondue(qs[i])) continue;
      manque = true;
      if (!prochaine && i > ici) prochaine = qs[i];
    }
    if (manque) {
      if (faireDefiler && prochaine && prochaine.scrollIntoView) prochaine.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    if (etape.getAttribute('data-dpe-auto')) return;
    etape.setAttribute('data-dpe-auto', '1');
    setTimeout(function () { etape.removeAttribute('data-dpe-auto'); }, 1500);
    suivant.click();
  }
  function surAction(e) {
    var f = formulaireDevis(), t = e.target;
    if (!f || !t || !t.closest || !f.contains(t) || t.closest('.nex-step')) return;
    if (e.type === 'click') {
      if (!t.closest('.image-choices-choice, label, input[type=radio], input[type=checkbox], .form_field button')) return;
      faireDefiler = true;
    } else if (!/radio|checkbox/.test(t.type || '')) {
      faireDefiler = false;                                                 // champ texte : on ne bouge pas la page
    }
    dernierChamp = t.closest('.form_field');
    if (minuteurAuto) clearTimeout(minuteurAuto);
    minuteurAuto = setTimeout(verifierEtape, 350);
  }
  document.addEventListener('click', surAction, true);
  document.addEventListener('change', surAction, true);

  /* 4. Formulaire de devis du site : l'adresse du bien (adresse, code postal et ville) est demandée à la fin,
   *    avec le nom, le mail et le téléphone. Les champs sont seulement déplacés : ils partent toujours avec la demande.
   */
  function adresseALaFin() {
    var f = formulaireDevis(); if (!f) return;
    var nom = f.querySelector('input[name^="votre_nom"]'); if (!nom || !nom.closest) return;
    var etapeFin = nom.closest('.step'), champNom = nom.closest('.form_field');
    if (!etapeFin || !champNom || !champNom.parentNode) return;
    ['ladresse_du_bien', 'le_code_postal'].forEach(function (n) {
      var i = f.querySelector('input[name^="' + n + '"]');
      var champ = i && i.closest('.form_field');
      if (!champ || etapeFin.contains(champ)) return;
      champNom.parentNode.insertBefore(champ, champNom);
    });
  }
  function lancerAdresse() { try { adresseALaFin(); } catch (e) { /* rien */ } }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', lancerAdresse);
  else lancerAdresse();
  window.addEventListener('load', lancerAdresse);

  /* 5. Formulaire de devis du site = l'appli de devis (choix du 01/12/2026) : mêmes questions et mêmes mails
   *    que l'appli, en vente comme en location. L'ancien formulaire reste dans la page, caché.
   *    Quand l'appli dit que la demande est partie, on la compte dans Google Ads par le même chemin qu'avant
   *    (avec l'accord cookies du visiteur). La bulle se cache tant que l'appli est à l'écran.
   */
  var APPLI = 'https://diagproeco.github.io/agences/';
  /* 05/12/2026 : l'adresse de la page dit si la personne arrive d'une annonce Google (gclid, gbraid, wbraid).
   * Rien n'est stocké ni envoyé à Google : l'appli passe juste « site » ou « site-annonce-google » au relais,
   * qui écrit « Venu par une annonce Google : oui / non » dans le mail de la demande (relais v4).
   * Les demandes de la bulle : le relais le lit dans l'adresse de la page qu'elle envoie déjà. */
  function venuParAnnonce() { return /[?&](gclid|gbraid|wbraid)=/.test(location.search); }
  function mettreAppli() {
    var f = formulaireDevis(); if (!f) return;
    var bloc = (f.closest && f.closest('.ui-nex-forms-container')) || f;
    if (!bloc.parentNode || bloc.getAttribute('data-dpe-appli')) return;
    bloc.setAttribute('data-dpe-appli', '1');
    var cadre = document.createElement('iframe');
    cadre.src = APPLI + '?depuis=site&src=' + (venuParAnnonce() ? 'site-annonce-google' : 'site');
    cadre.title = 'Votre demande de devis Diagproeco';
    cadre.style.cssText = 'display:block;width:100%;max-width:640px;margin:0 auto 24px;border:0;border-radius:14px;' +
      'background:#fff;box-shadow:0 6px 24px rgba(0,0,0,.18);height:calc(100vh - 24px);height:calc(100svh - 24px);max-height:880px;min-height:520px';
    bloc.parentNode.insertBefore(cadre, bloc);
    bloc.style.setProperty('display', 'none', 'important');
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (e) {
        var hote = document.getElementById('bulle-diagproeco');
        if (hote) hote.style.display = e[0].isIntersecting ? 'none' : '';
      }, { threshold: 0.25 }).observe(cadre);
    }
  }
  window.addEventListener('message', function (e) {
    if (e.origin !== 'https://diagproeco.github.io' || !e.data || e.data.diagproeco !== 'devis-envoye' || e.data.attente) return;
    try { if (window.jQuery) window.jQuery(document).trigger('NEXForms_entry_submission'); } catch (err) { /* rien */ }
  });
  function lancerAppli() { try { mettreAppli(); } catch (e) { /* rien */ } }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', lancerAppli);
  else lancerAppli();
})();
