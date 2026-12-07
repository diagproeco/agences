/* Diagproeco - bulle « Un devis ou une question ? » pour diagproeco.fr
 * v1.3 du 30/11/2026 ; v1.5 du 05/12/2026 : la demande de devis de la bulle est comptée dans Google Ads, comme l'appli.
 * v1.6 du 07/12/2026 : l'adresse …/nous-contacter/?sms#rappel (lien du SMS d'appel manqué) ouvre la bulle sur « Être rappelé ».
 * - Devis guidé en boutons (sans IA), diagnostics à prévoir calculés avec regles.js (appli agences).
 * - Adresse en un seul champ qui se complète toute seule (service d'adresses IGN, comme l'appli agences).
 * - Questions libres : réponse par l'IA (Claude Opus 5.5), 10 questions au plus par visiteur.
 * - Mode « demo » (page Claude) : IA via claude.use("sample"), mail affiché en aperçu,
 *   adresses sans le service IGN (la page Claude le bloque).
 * - Mode « essai » (page d'essai) : vraies adresses IGN, pas d'IA ; avec un relais, les demandes partent
 *   pour de vrai, marquées [ESSAI] ; sans relais, le mail s'affiche en aperçu.
 * - Mode « site » : IA et envoi des demandes par le relais Google (Apps Script).
 *   Avec ia: false (mise en ligne en deux temps), pas d'IA : « Poser une question » prend la question et le numéro.
 *   relaisIA : relais à part pour les questions à l'IA (la clé API y est rangée) ; sinon, le relais principal.
 *   Avec ?bulle-essai dans l'adresse de la page, la demande part marquée [ESSAI].
 */
(function () {
  'use strict';
  if (window.__bulleDiagproeco) return;
  window.__bulleDiagproeco = true;

  var CFG = Object.assign({
    mode: 'demo',
    relais: '',
    cle: 'bulle-diagproeco-2026',
    logo: '',
    tel: '04 15 54 15 10',
    maxQuestions: 10,
    viePrivee: '',
    relaisIA: '',
    ia: true,
    masquerCrisp: false,
    fiche: window.BULLE_FICHE || ''
  }, window.BULLE_CONFIG || {});
  var DEMO = CFG.mode === 'demo';
  var ESSAI = CFG.mode === 'essai';
  var SANS_IA = !DEMO && !ESSAI && CFG.ia === false;   // vrai site avant le branchement de l'IA
  var APERCU = DEMO || (ESSAI && !/^https:\/\//.test(CFG.relais));   // rien ne part : le mail s'affiche à la fin
  var ADRESSES_IGN = !DEMO;             // la page Claude bloque les appels extérieurs
  var R = window.Regles || null;
  var STORE = 'bulle-diagproeco-v1';

  /* ---------- stockage de la conversation (pour la garder d'une page à l'autre) ---------- */
  function load() { try { var v = sessionStorage.getItem(STORE); return v ? JSON.parse(v) : null; } catch (e) { return null; } }
  function save() { try { sessionStorage.setItem(STORE, JSON.stringify(S)); } catch (e) { /* stockage bloqué : tant pis */ } }
  function fresh() {
    return { id: 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), log: [], phase: 'start', step: -1,
      rep: {}, hist: [], nbQ: 0, questions: [], teaserVu: false };
  }
  var S = load() || fresh();

  /* ---------- styles ---------- */
  var F = 'system-ui,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif';
  var CSS = [
    ':host{all:initial}',
    '*{box-sizing:border-box}',
    '[hidden]{display:none!important}',
    '.launcher{position:fixed;right:18px;bottom:18px;z-index:2147483000;width:62px;height:62px;border-radius:50%;border:0;background:#24292a;color:#aae61e;display:grid;place-items:center;cursor:pointer;box-shadow:0 6px 20px rgba(0,0,0,.28);transition:transform .15s}',
    '.launcher:hover{transform:scale(1.06)}',
    '.launcher:focus-visible{outline:3px solid #aae61e;outline-offset:3px}',
    '.launcher svg{width:30px;height:30px}',
    '.teaser{position:fixed;right:90px;bottom:28px;z-index:2147483000;display:flex;align-items:center;gap:6px;font:600 14.5px/1.2 ' + F + '}',
    '.teaser-txt{background:#fff;color:#1d211c;border:1px solid #dfe3da;border-radius:22px;padding:11px 15px;box-shadow:0 4px 16px rgba(0,0,0,.16);cursor:pointer;font:inherit}',
    '.teaser-x{width:28px;height:28px;border-radius:50%;border:1px solid #dfe3da;background:#fff;color:#4a5148;cursor:pointer;font:17px/1 ' + F + ';box-shadow:0 2px 8px rgba(0,0,0,.12)}',
    '.panel{position:fixed;right:18px;bottom:92px;z-index:2147483001;width:384px;max-width:calc(100vw - 24px);height:min(660px,calc(100vh - 116px));background:#fff;border-radius:18px;box-shadow:0 14px 44px rgba(0,0,0,.3);display:flex;flex-direction:column;overflow:hidden;font:15px/1.45 ' + F + ';color:#1d211c}',
    '.hd{display:flex;align-items:center;gap:10px;padding:11px 8px 11px 13px;background:#24292a;color:#fff;flex:none}',
    '.logo{width:42px;height:42px;border-radius:50%;flex:none;background:#2b2f30;display:grid;place-items:center;color:#aae61e;font-weight:700}',
    '.hd-txt{flex:1;min-width:0;display:flex;flex-direction:column}',
    '.hd-txt strong{font-size:16px;font-weight:700}',
    '.hd-txt span{font-size:12.5px;color:#cfd6c4;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.hd-btn{width:42px;height:42px;border-radius:50%;border:0;background:transparent;color:#fff;display:grid;place-items:center;cursor:pointer;flex:none}',
    '.hd-btn:hover{background:rgba(255,255,255,.12)}',
    '.hd-btn:focus-visible{outline:2px solid #aae61e}',
    '.hd-btn svg{width:21px;height:21px}',
    '.msgs{flex:1;overflow-y:auto;padding:16px 13px 10px;background:#f5f6f1;display:flex;flex-direction:column;gap:10px;overscroll-behavior:contain}',
    '.m{max-width:88%;padding:10px 13px;border-radius:16px;white-space:pre-wrap;overflow-wrap:anywhere;font-size:15px;line-height:1.45}',
    '.bot{align-self:flex-start;background:#fff;border:1px solid #e3e6dd;border-bottom-left-radius:5px}',
    '.me{align-self:flex-end;background:#24292a;color:#fff;border-bottom-right-radius:5px}',
    '.info{align-self:stretch;max-width:none;background:#fff3df;color:#6b4200;border:1px solid #f1dcb4;font-size:14px}',
    '.bad{align-self:stretch;max-width:none;background:#fdecea;color:#a12a1c;border:1px solid #f3c5bf;font-size:14px}',
    '.chips{display:flex;flex-wrap:wrap;gap:8px;align-self:stretch}',
    '.chip{min-height:42px;padding:9px 15px;border-radius:21px;border:1.5px solid #8cc10f;background:#fff;color:#1d211c;font:600 14.5px/1.2 ' + F + ';cursor:pointer;text-align:left}',
    '.chip:hover{background:#eef5dc}',
    '.chip:focus-visible{outline:3px solid #24292a;outline-offset:2px}',
    '.chip.main{background:#aae61e;border-color:#aae61e}',
    '.chip.main:hover{background:#9bd613}',
    '.chip.ghost{border-color:#cfd5c6;font-weight:500}',
    '.typing{display:inline-flex;gap:5px;align-items:center;min-height:42px}',
    '.typing i{width:7px;height:7px;border-radius:50%;background:#9aa391;animation:b 1.2s infinite}',
    '.typing i:nth-child(2){animation-delay:.15s}.typing i:nth-child(3){animation-delay:.3s}',
    '@keyframes b{0%,60%,100%{transform:translateY(0);opacity:.45}30%{transform:translateY(-4px);opacity:1}}',
    '.card{align-self:stretch;background:#fff;border:1px solid #e3e6dd;border-radius:16px;padding:14px;display:flex;flex-direction:column;gap:11px;margin:0}',
    '.card label{display:flex;flex-direction:column;gap:5px;font-size:13.5px;font-weight:600;color:#3d443a}',
    '.card input,.card textarea,.card select{font:16px/1.3 ' + F + ';color:#1d211c;padding:11px 12px;border:1.5px solid #cfd5c6;border-radius:10px;background:#fff;width:100%}',
    '.card textarea{resize:vertical;min-height:70px}',
    '.card input:focus,.card textarea:focus,.card select:focus{outline:none;border-color:#8cc10f;box-shadow:0 0 0 3px #e4f2c6}',
    '.card .err{margin:0;color:#a12a1c;font-size:13.5px;font-weight:600}',
    '.small{font-size:12.5px;color:#5c6358;font-weight:400}',
    'p.small{margin:0}',
    '.btn{min-height:48px;border:0;border-radius:12px;background:#aae61e;color:#1d211c;font:700 15.5px/1 ' + F + ';cursor:pointer;padding:0 16px}',
    '.btn:hover{background:#9bd613}',
    '.btn:focus-visible{outline:3px solid #24292a;outline-offset:2px}',
    '.btn:disabled{opacity:.6;cursor:default}',
    '.btn.sec{background:#fff;border:1.5px solid #cfd5c6;font-weight:600}',
    '.sugg{list-style:none;margin:-6px 0 0;padding:4px;border:1.5px solid #cfd5c6;border-radius:12px;background:#fff;max-height:260px;overflow:auto}',
    '.sugg li{padding:11px 12px;border-radius:8px;cursor:pointer;display:flex;justify-content:space-between;align-items:baseline;gap:10px;font-size:15px;color:#1d211c}',
    '.sugg li b{font-weight:600}',
    '.sugg li span{color:#5c6358;font-size:14px;white-space:nowrap}',
    '.sugg li:hover,.sugg li[aria-selected=true]{background:#eef5dc}',
    '.sugg.adr li{flex-direction:column;align-items:flex-start;gap:1px}',
    '.sugg.adr li span{white-space:normal}',
    '.choisi{display:flex;align-items:center;justify-content:space-between;gap:10px;background:#eef5dc;border-radius:10px;padding:9px 12px;font-size:14.5px;font-weight:600;color:#1d211c}',
    '.choisi .lien{flex:none;align-self:center}',
    '.lien{align-self:flex-start;background:none;border:0;padding:4px 0;color:#3f5a0c;font:600 14px/1.3 ' + F + ';cursor:pointer;text-decoration:underline}',
    '.btn.sec:hover{background:#f5f6f1}',
    '.row2{display:grid;grid-template-columns:118px minmax(0,1fr);gap:8px}',
    '.card label.chk{flex-direction:row;align-items:center;gap:10px;font-size:15px;color:#1d211c;cursor:pointer;min-height:40px}',
    '.card input[type=checkbox]{width:22px;height:22px;padding:0;margin:0;flex:none;accent-color:#7fb10d}',
    '.anc{border-top:1px solid #eef0ea;padding-top:4px}',
    '.anc-det{display:flex;flex-direction:column;gap:8px;margin:2px 0 10px 32px}',
    '.mail{align-self:stretch;background:#fff;border:1.5px dashed #8cc10f;border-radius:14px;padding:12px}',
    '.mail strong{display:block;margin:0 0 6px;font-size:13px;color:#3f5a0c}',
    '.mail pre{margin:0;white-space:pre-wrap;overflow-wrap:anywhere;font:12.5px/1.5 ui-monospace,Menlo,Consolas,monospace;color:#1d211c}',
    '.composer{display:flex;gap:8px;align-items:flex-end;padding:10px 12px;border-top:1px solid #e3e6dd;background:#fff;margin:0;flex:none}',
    '.composer textarea{flex:1;resize:none;height:46px;max-height:120px;font:16px/1.35 ' + F + ';padding:11px 13px;border:1.5px solid #cfd5c6;border-radius:14px;color:#1d211c;background:#fff}',
    '.composer textarea:focus{outline:none;border-color:#8cc10f}',
    '.send{width:46px;height:46px;flex:none;border-radius:50%;border:0;background:#aae61e;color:#1d211c;display:grid;place-items:center;cursor:pointer}',
    '.send:disabled{opacity:.45;cursor:default}',
    '.send:focus-visible{outline:3px solid #24292a;outline-offset:2px}',
    '.send svg{width:22px;height:22px}',
    '.foot{margin:0;padding:7px 14px 9px;font-size:11.5px;line-height:1.35;color:#5f665a;background:#fff;border-top:1px solid #eef0ea;text-align:center;flex:none}',
    '.foot a{color:#3f5a0c;margin-left:4px}',
    '@media (max-width:600px){.panel{right:0;bottom:0;width:100%;max-width:none;height:100%;border-radius:0}.launcher.is-open,.teaser{display:none!important}}',
    '@media (max-width:600px) and (min-height:1px){.panel{height:100dvh}}',
    '@media (prefers-reduced-motion:reduce){.typing i{animation:none}.launcher{transition:none}}'
  ].join('\n');

  var ICON_CHAT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-4.9A8 8 0 1 1 21 12z"/><path d="M8.5 11h.01M12 11h.01M15.5 11h.01" stroke-width="2.6"/></svg>';
  var ICON_X = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  var ICON_RESET = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/></svg>';
  var ICON_SEND = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h13M13 6l6 6-6 6"/></svg>';

  var logoHtml = /^data:image\/|^https:\/\//.test(CFG.logo) ? '<img class="logo" alt="" src="' + CFG.logo + '">' : '<span class="logo" aria-hidden="true">D</span>';
  var HTML =
    '<div class="teaser" hidden><button class="teaser-txt" type="button">Un devis ? Une question ?</button>' +
    '<button class="teaser-x" type="button" aria-label="Masquer ce message">×</button></div>' +
    '<button class="launcher" type="button" aria-label="Ouvrir la discussion : devis ou question" aria-expanded="false">' + ICON_CHAT + '</button>' +
    '<section class="panel" role="dialog" aria-label="Discussion avec Diagproeco" hidden>' +
      '<div class="hd">' + logoHtml +
        '<div class="hd-txt"><strong>Diagproeco</strong><span>Assistant automatique' + (SANS_IA ? '' : ' (IA)') + '</span></div>' +
        '<button class="hd-btn reset" type="button" aria-label="Recommencer la discussion" title="Recommencer">' + ICON_RESET + '</button>' +
        '<button class="hd-btn close" type="button" aria-label="Fermer la discussion" title="Fermer">' + ICON_X + '</button>' +
      '</div>' +
      '<div class="msgs" aria-live="polite"></div>' +
      '<form class="composer" hidden><textarea rows="1" maxlength="500" placeholder="Votre question…" aria-label="Votre question"></textarea>' +
        '<button class="send" type="submit" aria-label="Envoyer la question">' + ICON_SEND + '</button></form>' +
      '<p class="foot">Réponses automatiques et indicatives : Diagproeco confirme tout dans le devis.' +
        (/^https:\/\//.test(CFG.viePrivee) ? '<a href="' + CFG.viePrivee + '" target="_blank" rel="noopener">Vie privée</a>' : '') + '</p>' +
    '</section>';

  var host = document.createElement('div');
  host.id = 'bulle-diagproeco';
  var root = host.attachShadow ? host.attachShadow({ mode: 'open' }) : host;
  root.innerHTML = '<style>' + CSS + '</style>' + HTML;
  document.body.appendChild(host);
  function $(s) { return root.querySelector(s); }
  var E = {
    launcher: $('.launcher'), panel: $('.panel'), msgs: $('.msgs'), composer: $('.composer'),
    input: $('.composer textarea'), send: $('.send'), teaser: $('.teaser')
  };

  /* ---------- petits outils d'affichage ---------- */
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function minuscule(s) { s = String(s || ''); return s.charAt(0).toLowerCase() + s.slice(1); }
  function scroll() { E.msgs.scrollTop = E.msgs.scrollHeight; }
  function say(k, t, garder) {
    var e = el('div', 'm ' + k, t);
    E.msgs.appendChild(e);
    if (garder !== false) { S.log.push({ k: k, t: t }); save(); }
    scroll();
    return e;
  }
  function mailBox(sujet, corps, garder) {
    var box = el('div', 'mail');
    box.appendChild(el('strong', null, (ESSAI ? 'Essai' : 'Démo') + ' : voici le mail que tu recevrais sur diagproeco@gmail.com'));
    box.appendChild(el('pre', null, 'Objet : ' + sujet + '\n\n' + corps));
    E.msgs.appendChild(box);
    if (garder !== false) { S.log.push({ k: 'mail', t: sujet, b: corps }); save(); }
    scroll();
  }
  /* Boutons de choix : ils disparaissent une fois le choix fait */
  function chips(list, onPick, cls) {
    var wrap = el('div', 'chips' + (cls ? ' ' + cls : ''));
    list.forEach(function (o) {
      var b = el('button', 'chip' + (o.cls ? ' ' + o.cls : ''), o.l);
      b.type = 'button';
      b.addEventListener('click', function () {
        if (wrap.getAttribute('data-done')) return;
        wrap.setAttribute('data-done', '1');
        wrap.remove();
        onPick(o);
      });
      wrap.appendChild(b);
    });
    E.msgs.appendChild(wrap);
    scroll();
    return wrap;
  }
  function retirerEnAttente() { Array.prototype.forEach.call(E.msgs.querySelectorAll('.chips.attente'), function (c) { c.remove(); }); }
  function montrerSaisie(oui) {
    E.composer.hidden = !oui;
    if (oui) { E.input.value = ''; ajusterSaisie(); }
  }
  function ajusterSaisie() { E.input.style.height = '46px'; E.input.style.height = Math.min(120, E.input.scrollHeight + 3) + 'px'; }
  function attente() {
    var b = el('div', 'm bot');
    var t = el('span', 'typing');
    t.setAttribute('aria-label', 'Réponse en cours');
    t.innerHTML = '<i></i><i></i><i></i>';
    b.appendChild(t);
    E.msgs.appendChild(b);
    scroll();
    return {
      texte: function (s) { b.textContent = s; scroll(); },
      fin: function (s) { b.textContent = s; S.log.push({ k: 'bot', t: s }); save(); scroll(); },
      retirer: function () { b.remove(); }
    };
  }
  function focusSur(sel) {
    if (window.matchMedia && window.matchMedia('(max-width:600px)').matches) return; // pas de clavier qui saute au visage sur téléphone
    var x = E.panel.querySelector(sel);
    if (x) try { x.focus(); } catch (e) { /* rien */ }
  }

  /* ---------- démarrage ---------- */
  function demarrer() {
    S.phase = 'start'; save();
    say('bot', "Bonjour, je suis l'assistant automatique" + (SANS_IA ? '' : ' (IA)') + " de Diagproeco. Vous souhaitez :");
    choixDepart();
  }
  function choixDepart() {
    chips([{ v: 'devis', l: 'Un devis', cls: 'main' }, { v: 'question', l: 'Poser une question' }], function (o) {
      say('me', o.l);
      if (o.v === 'devis') demarrerDevis(); else demarrerQuestion();
    });
  }

  /* ---------- devis guidé (sans IA) ---------- */
  function hab(r) { return ['maison', 'appartement', 'immeuble', 'autre', 'mixte'].indexOf(r.type) !== -1; }
  function bienDecrit(r) { return ['vente', 'location', 'travaux', 'audit'].indexOf(r.projet) !== -1; }
  var TRANCHES = [['moins30', 'Moins de 30 m²'], ['30_60', '30 à 60 m²'], ['60_90', '60 à 90 m²'], ['90_120', '90 à 120 m²'], ['120_160', '120 à 160 m²'], ['160_200', '160 à 200 m²'], ['200_240', '200 à 240 m²'], ['plus240', 'Plus de 240 m²']];
  var TRANCHES_DEP = [['moins30', 'Moins de 30 m²'], ['30_60', '30 à 60 m²'], ['60_90', '60 à 90 m²'], ['90_120', '90 à 120 m²'], ['plus120', 'Plus de 120 m²']];
  var ETAPES = [
    { id: 'projet', q: "C'est pour quel projet ?", opts: function () {
      return [['vente', 'Vente'], ['location', 'Location'], ['travaux', 'Travaux ou rénovation'], ['construction', 'Construction neuve'], ['audit', 'Audit énergétique'], ['autre', 'Autre']];
    } },
    { id: 'type', q: 'Quel type de bien ?', si: function (r) { return r.projet !== 'autre'; }, opts: function (r) {
      if (r.projet === 'construction') return [['maison', 'Maison'], ['immeuble', 'Logements collectifs'], ['autre', 'Autre bâtiment']];
      if (r.projet === 'audit') return [['maison', 'Maison'], ['mixte', 'Logement avec commerce'], ['autre', 'Autre bien']];
      return [['maison', 'Maison'], ['appartement', 'Appartement'], ['immeuble', 'Immeuble collectif'], ['local', 'Local commercial'], ['bureau', 'Bureau'], ['autre', 'Autre']];
    } },
    { id: 'copro', q: 'Le bien est-il en copropriété ?', si: function (r) {
      return (r.projet === 'vente' || r.projet === 'location') && ['appartement', 'local', 'bureau', 'autre'].indexOf(r.type) !== -1;
    }, opts: function () { return [['oui', 'En copropriété'], ['non', 'Hors copropriété'], ['nsp', 'Je ne sais pas']]; } },
    { id: 'construction', q: 'Il a été construit quand ?', si: function (r) {
      return ['vente', 'location', 'travaux', 'audit'].indexOf(r.projet) !== -1;
    }, opts: function () { return [['avant1949', 'Avant 1949'], ['1949_1997', 'De 1949 au 1er juillet 1997'], ['apres1997', 'Après le 1er juillet 1997'], ['nsp', 'Je ne sais pas']]; } },
    { id: 'surface', q: 'Quelle surface habitable, à peu près ?', si: bienDecrit, opts: function () { return TRANCHES; } },
    { id: 'pieces', q: 'Combien de pièces principales (séjour et chambres) ?', si: function (r) { return bienDecrit(r) && hab(r); },
      opts: function () { return [['1', '1 pièce'], ['2', '2 pièces'], ['3', '3 pièces'], ['4', '4 pièces'], ['5', '5 pièces'], ['6plus', '6 pièces ou plus']]; } },
    { id: 'dependances', q: 'Et les dépendances (garage, cave, grenier, abri, grange…), à peu près ?', si: bienDecrit,
      opts: function () { return [['aucune', 'Pas de dépendance']].concat(TRANCHES_DEP); } },
    { id: 'elec', q: "L'installation électrique a plus de 15 ans ?", si: function (r) { return (r.projet === 'vente' || r.projet === 'location') && hab(r); },
      opts: function () { return [['plus15', 'Plus de 15 ans'], ['moins15', 'Moins de 15 ans'], ['nsp', 'Je ne sais pas']]; } },
    { id: 'consuel', si: function (r) { return (r.projet === 'vente' || r.projet === 'location') && hab(r) && r.elec === 'moins15'; },
      q: function (r) {
        return "Avez-vous une attestation de conformité Consuel de moins de " + (r.projet === 'location' ? '6' : '3') +
          " ans pour l'électricité ? Si oui, elle remplace le diagnostic électricité.";
      },
      opts: function () { return [['oui', 'Oui'], ['non', 'Non'], ['nsp', 'Je ne sais pas']]; } },
    { id: 'gaz', q: 'Et le gaz ?', si: function (r) { return (r.projet === 'vente' || r.projet === 'location') && hab(r); },
      opts: function () { return [['plus15', 'Installation de plus de 15 ans'], ['moins15', 'Moins de 15 ans'], ['aucun', 'Pas de gaz'], ['nsp', 'Je ne sais pas']]; } },
    { id: 'anciens', type: 'anciens', si: function (r) { return !!R && (r.projet === 'vente' || r.projet === 'location'); },
      q: "Avez-vous déjà des diagnostics sur ce bien ? Je vous le demande parce que certains restent valables (un DPE de moins de 10 ans, l'amiante ou le plomb quand il n'y en a pas, le Carrez…) : pas besoin de les refaire, et votre devis sera moins cher." },
    { id: 'adresse', type: 'adresse', q: "Quelle est l'adresse du bien ? Elle est nécessaire pour préparer le devis." },
    { id: 'dispo', q: 'Pour la visite, ce serait :', opts: function () { return [['asap', 'Dès que possible'], ['semaine', 'Cette semaine'], ['prochaine', 'Semaine prochaine'], ['convenir', 'À convenir']]; } },
    { id: 'contact', type: 'contact', q: 'Dernière étape : où vous envoyer le devis ?' }
  ];

  function demarrerDevis() {
    S.phase = 'devis'; S.rep = {}; S.step = -1; save();
    montrerSaisie(false); retirerEnAttente();
    say('bot', 'Très bien. Quelques questions rapides, puis Diagproeco vous envoie le devis, gratuit, sous 2 h en semaine.');
    suivante();
  }
  function suivante() {
    var i = S.step + 1;
    while (i < ETAPES.length && ETAPES[i].si && !ETAPES[i].si(S.rep)) i++;
    S.step = i; save();
    if (i >= ETAPES.length) return recap();
    poserEtape(ETAPES[i]);
  }
  function poserEtape(et, silencieux) {
    if (!silencieux) say('bot', typeof et.q === 'function' ? et.q(S.rep) : et.q);
    if (et.type === 'adresse') return formAdresse();
    if (et.type === 'contact') return formContact();
    if (et.type === 'anciens') return choixAnciens();
    chips(et.opts(S.rep).map(function (x) { return { v: x[0], l: x[1] }; }), function (o) {
      S.rep[et.id] = o.v; S.rep[et.id + '_l'] = o.l; save();
      say('me', o.l);
      if (et.id === 'type' && S.rep.projet === 'audit' && o.v === 'autre') {
        say('info', "L'audit énergétique de Diagproeco concerne les maisons et les bâtiments d'un seul logement. Décrivez votre bien dans le message : Diagproeco vous dira ce qui est possible.");
      }
      suivante();
    });
  }

  /* Secteur : comme l'appli agences */
  var EXCLUS_CP = ['69001', '69002', '69003', '69004', '69005', '69006', '69007', '69008', '69009', '69100', '69120'];
  var EXCLUS_INSEE = ['69123', '69266', '69256', '69381', '69382', '69383', '69384', '69385', '69386', '69387', '69388', '69389'];
  var DEPTS = ['01', '71', '39', '69'];
  function sansAccents(s) { return String(s).toLowerCase().normalize('NFD').replace(/\p{M}/gu, ''); }
  function zone(cp, ville, insee) {
    var t = sansAccents(ville).trim();
    if (EXCLUS_CP.indexOf(cp) !== -1 || (insee && EXCLUS_INSEE.indexOf(insee) !== -1) || /^lyon\b/.test(t) || /villeurbanne/.test(t) || /vaulx[\s-]*en[\s-]*velin/.test(t)) {
      return { bloque: true, texte: "Nous n'intervenons pas à Lyon, Villeurbanne ni Vaulx-en-Velin. Merci de votre compréhension." };
    }
    if (cp && DEPTS.indexOf(cp.slice(0, 2)) === -1) {
      return { texte: "Ce bien est hors de notre secteur habituel (Ain, Saône-et-Loire, Jura, Beaujolais). Envoyez quand même la demande : nous vous disons vite si c'est possible." };
    }
    return {};
  }

  function carte(html) {
    var c = el('form', 'card');
    c.noValidate = true;
    c.innerHTML = html;
    E.msgs.appendChild(c);
    scroll();
    var err = c.querySelector('.err');
    c.addEventListener('input', function () { if (err) err.hidden = true; });
    return {
      c: c,
      v: function (n) { var x = c.elements[n]; return x ? String(x.value || '').trim() : ''; },
      erreur: function (msg, champ) { err.textContent = msg; err.hidden = false; if (champ && c.elements[champ]) c.elements[champ].focus(); }
    };
  }

  function adresseComplete(r) { return [r.adresse, [r.cp, r.lieu].filter(Boolean).join(' ')].filter(Boolean).join(', '); }

  /* Communes du secteur (liste officielle embarquée) : 2 ou 3 lettres suffisent pour choisir la sienne */
  function cle(s) {
    return sansAccents(s).replace(/['’\-]/g, ' ').replace(/\bsainte\b/g, 'ste').replace(/\bsaint\b/g, 'st').replace(/\s+/g, ' ').trim();
  }
  var COMMUNES = null;
  function communes() {
    if (!COMMUNES) {
      COMMUNES = String(window.BULLE_COMMUNES || '').split('\n').filter(Boolean).map(function (l) {
        var p = l.split('|');
        return { n: p[0], cps: (p[1] || '').split(','), i: p[2], pop: +p[3] || 0, k: cle(p[0]) };
      });
    }
    return COMMUNES;
  }
  function chercherCommunes(q) {
    q = String(q || '').replace(/\(\d{5}\)/, '').trim();
    var res = [];
    if (/^\d{2,5}$/.test(q)) {
      communes().forEach(function (c) { c.cps.forEach(function (cp) { if (cp.indexOf(q) === 0) res.push({ c: c, cp: cp, r: 0 }); }); });
    } else {
      var k = cle(q);
      if (k.length < 2) return [];
      communes().forEach(function (c) {
        var r = c.k.indexOf(k) === 0 ? 0 : ((' ' + c.k).indexOf(' ' + k) !== -1 ? 1 : -1);
        if (r >= 0) c.cps.forEach(function (cp) { res.push({ c: c, cp: cp, r: r }); });
      });
    }
    res.sort(function (a, b) { return a.r - b.r || b.c.pop - a.c.pop || a.cp.localeCompare(b.cp); });
    return res.slice(0, 6).map(function (x) { return { ville: x.c.n, cp: x.cp, insee: x.c.i }; });
  }
  /* ---------- adresse : un seul champ qui se complète tout seul ----------
     Vrai site et page d'essai : service d'adresses de l'IGN (Géoplateforme, gratuit), réglé comme l'appli agences :
     on tape « 250 route de Polliat », « 250 Route de Polliat, 01340 Attignat » est proposé, on le touche, c'est fait.
     Page de démo Claude : ce service y est bloqué, l'adresse est proposée dès que la commune est tapée après la rue. */
  var BONUS_DEP = { '01': 0.2, '71': 0.1, '39': 0.1, '69': 0.08 };
  var PETITS_MOTS = ['de', 'du', 'des', 'la', 'le', 'les', 'l', 'd', 'a', 'au', 'aux', 'en', 'sur', 'sous', 'et', 'pres', 'chez', 'saint', 'sainte', 'st', 'ste'];
  function propre(t) { return String(t || '').replace(/\s+/g, ' ').replace(/^[\s,]+|[\s,]+$/g, ''); }
  /* Numéro tapé en tête : « 250 route… », « 12 bis rue… » */
  function numeroDe(t) {
    var m = /^\s*(\d{1,4})\s*(bis|ter|quater)?[\s,]+(?=\S)/i.exec(String(t || ''));
    return m ? m[1] + (m[2] ? ' ' + m[2].toLowerCase() : '') : '';
  }
  var ctrlAdr = null;
  function chercherAdresses(q, commune) {
    q = propre(q);
    if (q.length < 3) return Promise.resolve([]);
    if (!ADRESSES_IGN || typeof fetch !== 'function') return Promise.resolve(adressesHorsLigne(q, commune));
    if (ctrlAdr) { try { ctrlAdr.abort(); } catch (e) { /* rien */ } }
    var ctrl = ctrlAdr = typeof AbortController !== 'undefined' ? new AbortController() : null;
    // 20 résultats autour d'Attignat (ou dans la commune choisie), ceux du secteur remontés en tête, 6 affichés
    var url = 'https://data.geopf.fr/geocodage/search?autocomplete=1&limit=20&q=' + encodeURIComponent(q) +
      (commune && commune.insee ? '&citycode=' + commune.insee : '&lat=46.29&lon=5.16');
    var num = numeroDe(q);
    return fetch(url, ctrl ? { signal: ctrl.signal } : {}).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).then(function (j) {
      var vus = {};
      return (j.features || []).map(function (ft, i) {
        var p = ft.properties || {}, dep = String(p.context || '').split(',')[0].trim();
        var estCommune = p.type === 'municipality';
        var rue = estCommune ? '' : propre(p.name);
        // rue ou lieu-dit trouvé sans le numéro tapé (numéro absent de la base) : on garde celui de la personne
        if (num && rue && !numeroDe(rue) && !/^\d/.test(rue)) rue = num + ' ' + rue;
        return {
          titre: estCommune ? String(p.city || '') : rue,
          detail: estCommune ? String(p.postcode || '') + ' · ajoutez ensuite la rue' : [p.postcode, p.city].filter(Boolean).join(' '),
          val: { rue: rue, cp: String(p.postcode || ''), ville: String(p.city || ''), insee: String(p.citycode || ''), commune: estCommune },
          rang: (typeof p.score === 'number' ? p.score : 1 - i / 40) + (BONUS_DEP[dep] || 0)
        };
      }).filter(function (x) {
        var k = x.titre + '|' + x.val.cp + '|' + x.val.ville;   // plusieurs communes partagent un code postal
        if (!x.titre || !/^\d{5}$/.test(x.val.cp) || !x.val.ville || vus[k] || (commune && x.val.commune)) return false;
        vus[k] = true;
        return true;
      }).sort(function (a, b) { return b.rang - a.rang; }).slice(0, 6);
    }, function (err) {
      if (err && err.name === 'AbortError') return null;   // une recherche plus récente a pris le relais
      throw err;
    });
  }
  /* Démo, sans le service IGN : « 250 route de Polliat Attignat » donne « 250 route de Polliat, 01340 Attignat » */
  function adressesHorsLigne(q, commune) {
    if (commune) {
      return [{ titre: q, detail: commune.cp + ' ' + commune.ville, val: { rue: q, cp: commune.cp, ville: commune.ville, insee: commune.insee || '', commune: false } }];
    }
    var mots = q.split(/[\s,]+/).filter(Boolean), res = [], vus = {};
    for (var k = Math.min(4, mots.length); k >= 1; k--) {
      var rue = mots.slice(0, mots.length - k).join(' '), cherche = mots.slice(mots.length - k).join(' ');
      if (rue && (!/[a-zà-ÿ]/i.test(rue) || cle(cherche).length < 3)) continue;
      if (rue && PETITS_MOTS.indexOf(cle(mots[mots.length - k - 1])) !== -1) continue;   // « route de Polliat » : Polliat est dans le nom de la rue
      chercherCommunes(cherche).forEach(function (x) {
        var cleC = x.cp + '|' + x.ville;
        if (vus[cleC]) return;
        vus[cleC] = true;
        res.push(rue
          ? { titre: rue, detail: x.cp + ' ' + x.ville, val: { rue: rue, cp: x.cp, ville: x.ville, insee: x.insee, commune: false } }
          : { titre: x.ville, detail: x.cp + ' · ajoutez ensuite la rue', val: { rue: '', cp: x.cp, ville: x.ville, insee: x.insee, commune: true } });
      });
      if (!rue && res.length) break;   // tout le texte est une commune : pas de découpage rue + commune
    }
    return res.slice(0, 6);
  }
  /* Liste de suggestions sous un champ : on tape, on touche la bonne ligne */
  function suggestions(input, liste, chercher, choisir, opts) {
    opts = opts || {};
    var items = [], actif = -1, minuteur = null, jeton = 0;
    function fermer() { liste.hidden = true; liste.innerHTML = ''; items = []; actif = -1; input.setAttribute('aria-expanded', 'false'); }
    function prendre(i) {
      var it = items[i];
      if (!it) return;
      clearTimeout(minuteur); jeton++;   // une recherche encore en route ne rouvre pas la liste
      fermer();
      choisir(it);
    }
    function afficher(res) {
      liste.innerHTML = ''; items = res; actif = -1;
      if (!res.length) { fermer(); return; }
      res.forEach(function (it, i) {
        var li = el('li');
        li.setAttribute('role', 'option');
        li.appendChild(el('b', null, it.titre));
        if (it.detail) li.appendChild(el('span', null, it.detail));
        li.addEventListener('mousedown', function (e) { e.preventDefault(); prendre(i); });
        liste.appendChild(li);
      });
      liste.hidden = false;
      input.setAttribute('aria-expanded', 'true');
      try { liste.scrollIntoView({ block: 'nearest' }); } catch (e) { /* rien */ }
    }
    input.addEventListener('input', function () {
      clearTimeout(minuteur);
      var q = input.value, n = ++jeton;
      minuteur = setTimeout(function () {
        Promise.resolve(chercher(q)).then(function (res) { if (n === jeton) afficher(res || []); }, function () { if (n === jeton) fermer(); });
      }, opts.delai || 120);
    });
    input.addEventListener('keydown', function (e) {
      if (liste.hidden) return;
      var lis = liste.querySelectorAll('li');
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        actif = (actif + (e.key === 'ArrowDown' ? 1 : -1) + lis.length) % lis.length;
        Array.prototype.forEach.call(lis, function (li, i) { li.setAttribute('aria-selected', i === actif ? 'true' : 'false'); });
      } else if (e.key === 'Enter' && (actif >= 0 || opts.entree)) { e.preventDefault(); prendre(actif >= 0 ? actif : 0); }
      else if (e.key === 'Escape') fermer();
    });
    input.addEventListener('blur', function () { setTimeout(fermer, 200); });
    return { fermer: function () { clearTimeout(minuteur); jeton++; fermer(); } };
  }

  function formAdresse() {
    var commune = null, rueChoisie = null, manuel = false;
    var AIDE = DEMO
      ? "Démo : tape la rue puis la commune (ex. : 250 route de Polliat Attignat). Sur le site, l'adresse complète est proposée dès la rue."
      : "Commencez à taper : les adresses s'affichent.";
    var AIDE_COMMUNE = DEMO ? "Tape le numéro et la rue, puis touche l'adresse proposée." : "Tapez la rue : les adresses de la commune s'affichent.";
    var f = carte(
      '<div class="choisi" hidden><span data-choisi></span><button class="lien" type="button" data-changer>Changer</button></div>' +
      '<label data-bloc-adr><span data-titre>Adresse du bien</span><input name="adresse" autocomplete="off" maxlength="140" placeholder="Ex. : 250 route de Polliat" role="combobox" aria-autocomplete="list" aria-expanded="false"></label>' +
      '<ul class="sugg adr" role="listbox" aria-label="Adresses proposées" hidden data-l="adr"></ul>' +
      '<label data-bloc-num hidden><span>Numéro <span class="small">(s\'il y en a un)</span></span><input name="num" inputmode="numeric" maxlength="10" autocomplete="off" placeholder="Ex. : 12"></label>' +
      '<div class="row2" data-manuel hidden>' +
        '<label>Code postal<input name="cp" inputmode="numeric" maxlength="5" autocomplete="postal-code"></label>' +
        '<label>Commune<input name="ville" autocomplete="off" maxlength="80" role="combobox" aria-autocomplete="list" aria-expanded="false"></label>' +
      '</div>' +
      '<ul class="sugg" role="listbox" aria-label="Communes proposées" hidden data-l="ville"></ul>' +
      '<p class="small" data-etat aria-live="polite"></p>' +
      '<button class="lien" type="button" data-hors>Mon adresse n\'est pas proposée</button>' +
      '<p class="err" hidden></p><button class="btn" type="submit">Valider</button>');
    function $c(s) { return f.c.querySelector(s); }
    var inAdr = f.c.elements.adresse, inNum = f.c.elements.num, inCp = f.c.elements.cp, inVille = f.c.elements.ville;
    var boxChoisi = $c('.choisi'), txtChoisi = $c('[data-choisi]'), titre = $c('[data-titre]');
    var blocAdr = $c('[data-bloc-adr]'), blocNum = $c('[data-bloc-num]'), blocManuel = $c('[data-manuel]');
    var lienHors = $c('[data-hors]'), etatEl = $c('[data-etat]'), err = $c('.err');
    function etat(t) { etatEl.textContent = t || ''; etatEl.hidden = !t; }
    etat(AIDE);

    function valider(rue, cp, ville, insee) {
      var z = zone(cp, ville, insee);
      if (z.bloque) return f.erreur(z.texte);
      S.rep.adresse = rue; S.rep.cp = cp; S.rep.lieu = ville; S.rep.insee = insee || ''; save();
      f.c.remove();
      say('me', adresseComplete(S.rep));
      if (z.texte) say('info', z.texte);
      suivante();
    }
    function choisi(t) { txtChoisi.textContent = t; boxChoisi.hidden = false; }
    function prendreCommune(c) {   // commune seule : on tape ensuite la rue, dans cette commune
      commune = c;
      choisi('Commune : ' + c.cp + ' ' + c.ville);
      titre.textContent = 'Numéro et rue (ou lieu-dit)';
      inAdr.value = ''; inAdr.placeholder = 'Ex. : 12 grande rue';
      etat(AIDE_COMMUNE);
      inAdr.focus();
    }
    function prendre(it) {
      var v = it.val;
      err.hidden = true;
      if (v.commune) return prendreCommune({ cp: v.cp, ville: v.ville, insee: v.insee });
      if (!numeroDe(v.rue)) {   // rue ou lieu-dit sans numéro : on demande le numéro, s'il y en a un
        rueChoisie = v;
        choisi(v.rue + ', ' + v.cp + ' ' + v.ville);
        blocAdr.hidden = true; sugAdr.fermer(); blocNum.hidden = false; lienHors.hidden = true; blocManuel.hidden = true;
        etat("Indiquez le numéro, ou touchez Valider s'il n'y en a pas.");
        inNum.focus();
        return;
      }
      valider(v.rue, v.cp, v.ville, v.insee);
    }
    function ouvrirManuel() {
      manuel = true;
      lienHors.hidden = true; blocManuel.hidden = false;
      titre.textContent = 'Numéro et rue (ou lieu-dit)';
      if (commune) { inCp.value = commune.cp; inVille.value = commune.ville; commune = null; boxChoisi.hidden = true; }
      etat('');
      (inAdr.value ? inCp : inAdr).focus();
    }
    $c('[data-changer]').addEventListener('click', function () {
      var texte = rueChoisie ? inAdr.value : '';
      commune = null; rueChoisie = null; inNum.value = '';
      boxChoisi.hidden = true; blocNum.hidden = true; blocAdr.hidden = false;
      blocManuel.hidden = !manuel; lienHors.hidden = manuel;
      titre.textContent = manuel ? 'Numéro et rue (ou lieu-dit)' : 'Adresse du bien';
      inAdr.placeholder = 'Ex. : 250 route de Polliat';
      inAdr.value = texte;
      etat(manuel ? '' : AIDE); err.hidden = true;
      inAdr.focus();
    });
    lienHors.addEventListener('click', ouvrirManuel);

    var sugAdr = suggestions(inAdr, $c('[data-l=adr]'), function (texte) {
      if (manuel && !ADRESSES_IGN) return [];
      var t = propre(texte);
      return chercherAdresses(t, commune).then(function (res) {
        if (res === null) return null;
        if (res.length) etat('');
        else if (manuel) etat('');
        else if (t.length < 3 || !ADRESSES_IGN) etat(commune ? AIDE_COMMUNE : AIDE);
        else etat("Aucune adresse trouvée : vérifiez l'orthographe, ou touchez « Mon adresse n'est pas proposée ».");
        return res;
      }, function () {
        if (!manuel) ouvrirManuel();
        etat("Le service d'adresses ne répond pas : complétez le code postal et la commune.");
        return [];
      });
    }, prendre, { delai: ADRESSES_IGN ? 220 : 80, entree: true });
    suggestions(inVille, $c('[data-l=ville]'), function (texte) {
      return chercherCommunes(texte).map(function (x) { return { titre: x.ville, detail: x.cp, val: x }; });
    }, function (it) { inVille.value = it.val.ville; inCp.value = it.val.cp; err.hidden = true; }, { entree: true });
    inCp.addEventListener('input', function () {
      var cp = inCp.value.replace(/\D/g, '');
      if (cp.length === 5 && !propre(inVille.value)) {
        var l = chercherCommunes(cp);
        if (l.length === 1) inVille.value = l[0].ville;
      }
    });
    focusSur('.card input');

    f.c.addEventListener('submit', function (e) {
      e.preventDefault();
      var MANQUE = "Indiquez le numéro et la rue (ou le lieu-dit) : Diagproeco en a besoin pour le devis.";
      if (rueChoisie) {
        var n = propre(f.v('num'));
        if (n && !/^\d{1,4}\s*(bis|ter|quater|[a-z])?$/i.test(n)) return f.erreur('Indiquez seulement le numéro, par exemple 12 ou 12 bis.', 'num');
        return valider((n ? n + ' ' : '') + rueChoisie.rue, rueChoisie.cp, rueChoisie.ville, rueChoisie.insee);
      }
      var rue = propre(f.v('adresse'));
      if (commune) {
        if (rue.length < 3) return f.erreur(MANQUE, 'adresse');
        return valider(rue, commune.cp, commune.ville, commune.insee);
      }
      if (manuel) {
        var cp = f.v('cp').replace(/\s/g, ''), ville = propre(f.v('ville').replace(/\(\d{5}\)/, '')), insee = '';
        if (rue.length < 3) return f.erreur(MANQUE, 'adresse');
        if (!/^\d{5}$/.test(cp)) return f.erreur('Indiquez le code postal, en 5 chiffres.', 'cp');
        if (ville.length < 2) return f.erreur('Indiquez la commune.', 'ville');
        var memes = chercherCommunes(ville).filter(function (x) { return cle(x.ville) === cle(ville) && x.cp === cp; });
        if (memes.length) { ville = memes[0].ville; insee = memes[0].insee; }
        return valider(rue, cp, ville, insee);
      }
      if (rue.length < 3) return f.erreur("Tapez l'adresse du bien.", 'adresse');
      return f.erreur(DEMO
        ? "Ajoute la commune après la rue, puis touche l'adresse proposée. Ou touche « Mon adresse n'est pas proposée »."
        : "Touchez votre adresse dans la liste. Si elle n'y est pas, touchez « Mon adresse n'est pas proposée ».", 'adresse');
    });
  }

  /* Anciens diagnostics : ceux encore valables ne sont pas à refaire (règles de l'appli agences) */
  var RESULTATS = {
    amiante: [['absence', "Pas d'amiante repéré"], ['presence', 'Amiante repéré']],
    plomb: [['absence', 'Pas de plomb au-dessus du seuil'], ['presence', 'Plomb au-dessus du seuil']]
  };
  function choixAnciens() {
    chips([{ v: 'oui', l: "Oui, j'en ai", cls: 'main' }, { v: 'non', l: 'Non, ou je ne sais pas' }], function (o) {
      say('me', o.l);
      if (o.v === 'oui') formAnciens();
      else { S.rep.anciens = 'non'; S.rep.existants = {}; save(); suivante(); }
    });
  }
  function codesAnciens(r) {
    return ((R.CODES_VALIDITE && R.CODES_VALIDITE[r.projet]) || []).filter(function (c) {
      if (c === 'carrez') return r.copro === 'oui' || r.type === 'appartement';
      if (c === 'audit') return r.type === 'maison' || r.type === 'immeuble';
      if (c === 'plomb') return r.construction === 'avant1949' || r.construction === 'nsp';
      if (c === 'amiante') return r.construction !== 'apres1997';
      if (c === 'elec') return hab(r);
      if (c === 'gaz') return hab(r) && r.gaz !== 'aucun';
      return true;
    });
  }
  function etatAncien(c, e, projet) {
    var v = R.validite(c, projet, e);
    switch (v.etat) {
      case 'valable': return "encore valable jusqu'au " + R.fmt(v.fin);
      case 'bientot': return "valable jusqu'au " + R.fmt(v.fin) + ', bientôt à refaire';
      case 'illimite': return 'valable sans limite de durée';
      case 'suivi': return 'valable, mais de l\'amiante a été repéré : suivez les recommandations du rapport';
      case 'perime': return v.fin ? 'fin de validité le ' + R.fmt(v.fin) + ', à refaire' : 'fait avant le 1er avril 2013, à refaire';
      default: return minuscule(v.texte || 'à vérifier');
    }
  }
  function bilanAnciens(r) {
    var ex = r.existants || {};
    return Object.keys(ex).map(function (c) {
      return '- ' + R.nom(c, r.projet, r.copro) + ' du ' + R.fmtIso(ex[c].date) + ' : ' + etatAncien(c, ex[c], r.projet);
    });
  }
  function formAnciens() {
    var r = S.rep, codes = codesAnciens(r), auj = R.isoAujourdhui();
    var html = '<p class="small">Cochez ceux que vous avez et indiquez la date du rapport : on vous dit tout de suite lesquels sont encore valables.</p>';
    codes.forEach(function (c) {
      var res = RESULTATS[c];
      html += '<div class="anc"><label class="chk"><input type="checkbox" name="on_' + c + '">' + esc(R.nom(c, r.projet, r.copro)) + '</label>' +
        '<div class="anc-det" hidden><label>Date du rapport<input type="date" name="date_' + c + '" max="' + auj + '"></label>' +
        (res ? '<label>Résultat<select name="res_' + c + '"><option value="">Choisir…</option>' +
          res.map(function (x) { return '<option value="' + x[0] + '">' + esc(x[1]) + '</option>'; }).join('') + '</select></label>' : '') +
        '</div></div>';
    });
    html += '<p class="err" hidden></p><button class="btn" type="submit">Valider</button>' +
      '<button class="btn sec" type="button" data-aucun>Finalement, je n\'en ai pas</button>';
    var f = carte(html);
    f.c.addEventListener('change', function (e) {
      var t = e.target;
      if (t.type === 'checkbox') { t.closest('.anc').querySelector('.anc-det').hidden = !t.checked; }
    });
    f.c.querySelector('[data-aucun]').addEventListener('click', function () {
      S.rep.anciens = 'non'; S.rep.existants = {}; save();
      f.c.remove();
      say('me', "Finalement, je n'en ai pas");
      suivante();
    });
    f.c.addEventListener('submit', function (e) {
      e.preventDefault();
      var ex = {}, n = 0;
      for (var i = 0; i < codes.length; i++) {
        var c = codes[i], nom = R.nom(c, r.projet, r.copro);
        if (!f.c.elements['on_' + c].checked) continue;
        var date = f.v('date_' + c);
        if (!R.parseDate(date)) return f.erreur('Indiquez la date du rapport : ' + nom + '.', 'date_' + c);
        if (date > auj) return f.erreur('Cette date est dans le futur : ' + nom + '.', 'date_' + c);
        var res = RESULTATS[c] ? f.v('res_' + c) : '';
        if (RESULTATS[c] && !res) return f.erreur('Indiquez le résultat : ' + nom + '.', 'res_' + c);
        ex[c] = { on: true, date: date, resultat: res };
        n++;
      }
      if (!n) return f.erreur("Cochez au moins un diagnostic, ou touchez « Finalement, je n'en ai pas ».");
      S.rep.anciens = 'oui'; S.rep.existants = ex; save();
      f.c.remove();
      say('me', Object.keys(ex).map(function (c) { return R.nom(c, r.projet, r.copro) + ' (' + R.fmtIso(ex[c].date) + ')'; }).join(', '));
      say('bot', 'Merci. Voici où en sont vos diagnostics :\n' + bilanAnciens(S.rep).join('\n') + '\nGardez les rapports : Diagproeco vous les demandera pour vérifier.');
      suivante();
    });
  }

  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  function telOk(t) { var d = t.replace(/[^\d+]/g, ''); return /^(\+33|0033|0)[1-9]\d{8}$/.test(d) || /^\+\d{8,15}$/.test(d); }

  function formContact() {
    var autre = S.rep.projet === 'autre';
    var f = carte(
      '<label>Nom et prénom<input name="nom" autocomplete="name" maxlength="80"></label>' +
      '<label>E-mail<input name="email" type="email" autocomplete="email" inputmode="email" maxlength="120"></label>' +
      '<label><span>Téléphone <span class="small">(conseillé, pour caler la visite)</span></span><input name="tel" type="tel" autocomplete="tel" inputmode="tel" maxlength="20"></label>' +
      (autre ? '' : '<button class="lien" type="button" data-msg>+ Ajouter un message (facultatif)</button>') +
      '<label' + (autre ? '' : ' hidden') + ' data-champ-msg><span>' + (autre ? 'Votre besoin' : 'Message') + '</span><textarea name="message" rows="3" maxlength="800"></textarea></label>' +
      '<p class="small">Vos coordonnées servent uniquement à vous répondre.</p>' +
      '<p class="err" hidden></p><button class="btn" type="submit">Voir le récapitulatif</button>');
    var lienMsg = f.c.querySelector('[data-msg]');
    if (lienMsg) lienMsg.addEventListener('click', function () {
      lienMsg.hidden = true;
      f.c.querySelector('[data-champ-msg]').hidden = false;
      f.c.elements.message.focus();
    });
    focusSur('.card input');
    f.c.addEventListener('submit', function (e) {
      e.preventDefault();
      var nom = f.v('nom'), email = f.v('email'), tel = f.v('tel'), msg = f.v('message');
      if (nom.length < 2) return f.erreur('Indiquez votre nom.', 'nom');
      if (!EMAIL_RE.test(email)) return f.erreur('Indiquez une adresse mail valide : le devis part par mail.', 'email');
      if (tel && !telOk(tel)) return f.erreur('Ce numéro de téléphone ne semble pas complet.', 'tel');
      if (autre && msg.length < 5) return f.erreur('Décrivez votre besoin en quelques mots.', 'message');
      S.rep.nom = nom; S.rep.email = email; S.rep.tel = tel; S.rep.message = msg; save();
      f.c.remove();
      say('me', [nom, email, tel].filter(Boolean).join(' · ') + (msg ? '\n' + msg : ''));
      suivante();
    });
  }

  /* Diagnostics à prévoir, avec les règles de l'appli agences */
  function diagnostics(r) {
    var res = { liste: [], infos: [] };
    if (R && (r.projet === 'vente' || r.projet === 'location')) {
      res = R.aPrevoir({ projet: r.projet, type: r.type === 'mixte' ? 'autre' : r.type, copro: r.copro, construction: r.construction, elec: r.elec, gaz: r.gaz });
      /* Électricité de moins de 15 ans : une attestation Consuel récente remplace le diagnostic
         (moins de 3 ans pour une vente, art. R134-50 du code de la construction ; moins de 6 ans pour une location, décret 2016-1105) */
      if (r.elec === 'moins15' && hab(r)) {
        if (r.consuel === 'oui') {
          res.infos.push('Votre attestation Consuel de moins de ' + (r.projet === 'location' ? '6' : '3') + ' ans remplace le diagnostic électricité : gardez-la pour le dossier.');
        } else {
          res.liste.push({ code: 'elec', nom: R.nom('elec', r.projet, r.copro), statut: 'confirm', raison: "Installation de moins de 15 ans sans attestation Consuel récente : Diagproeco vous dira s'il faut le diagnostic" });
        }
      }
      if (r.existants && Object.keys(r.existants).length) res.liste = R.fusion(res.liste, r.existants, r.projet);
    } else if (R && r.projet === 'travaux') {
      res = R.aPrevoir({ projet: 'renovation', type: r.type, construction: r.construction });
    } else if (r.projet === 'audit') {
      res.liste.push({ nom: 'Audit énergétique', statut: r.type === 'autre' ? 'confirm' : 'oblig', raison: r.type === 'autre' ? 'Selon le bien' : '' });
    } else if (r.projet === 'construction') {
      res.liste.push({ nom: "Test d'étanchéité à l'air", statut: 'cond', raison: 'Selon votre projet' });
      res.liste.push({ nom: 'Contrôle des ventilations (VMC)', statut: 'cond', raison: 'Selon votre projet' });
      res.infos.push('Précisez dans le message ce qu\'il vous faut (RE2020, attestations).');
    }
    return res;
  }
  function texteDiagnostics(d) {
    if (!d.liste.length && !d.infos.length) return '';
    var oblig = d.liste.filter(function (x) { return x.statut === 'oblig'; });
    var valides = d.liste.filter(function (x) { return x.statut === 'valide'; });
    var autres = d.liste.filter(function (x) { return x.statut === 'confirm' || x.statut === 'cond'; });
    var t = [];
    if (oblig.length) {
      t.push("D'après vos réponses, il faudra sans doute :");
      oblig.forEach(function (x) { t.push('- ' + x.nom + (/^Rapport existant/.test(x.raison || '') ? ' (à refaire)' : '')); });
    }
    if (valides.length) t.push('Déjà valable, pas à refaire : ' + valides.map(function (x) { return x.nom; }).join(', ') + '.');
    autres.forEach(function (x) { t.push((x.statut === 'confirm' ? 'À confirmer : ' : 'Selon le cas : ') + x.nom + (x.raison ? ' (' + minuscule(x.raison) + ')' : '')); });
    d.infos.forEach(function (i) { t.push(i); });
    t.push('Diagproeco vous confirme la liste exacte dans le devis.');
    return t.join('\n');
  }
  function lignesDemande(r) {
    var l = [];
    var bien = [r.type_l, r.copro === 'oui' ? 'en copropriété' : (r.copro === 'non' ? 'hors copropriété' : '')].filter(Boolean).join(', ');
    l.push([r.projet_l, bien].filter(Boolean).join(' · '));
    if (r.construction_l) l.push('Construction : ' + r.construction_l);
    var b2 = [r.surface_l ? 'Surface habitable : ' + r.surface_l : '', r.pieces_l || ''].filter(Boolean).join(' · ');
    if (b2) l.push(b2);
    if (r.dependances_l) l.push('Dépendances : ' + minuscule(r.dependances_l));
    if (r.elec_l || r.gaz_l) l.push(['Électricité : ' + minuscule(r.elec_l || '?') + (r.consuel_l ? ' (Consuel récent : ' + minuscule(r.consuel_l) + ')' : ''), 'Gaz : ' + minuscule(r.gaz_l || '?')].join(' · '));
    l.push('Adresse : ' + adresseComplete(r));
    if (r.dispo_l) l.push('Visite : ' + r.dispo_l);
    return l;
  }

  function recap(silencieux) {
    S.phase = 'recap'; save();
    if (!silencieux) {
      var t = 'Voici votre demande :\n' + lignesDemande(S.rep).join('\n');
      var d = texteDiagnostics(diagnostics(S.rep));
      if (d) t += '\n\n' + d;
      say('bot', t);
    }
    chips([{ v: 'ok', l: 'Envoyer ma demande', cls: 'main' }, { v: 'corr', l: 'Corriger', cls: 'ghost' }], function (o) {
      say('me', o.l);
      if (o.v === 'ok') envoyer('devis');
      else { say('bot', "D'accord, on reprend depuis le début."); demarrerDevis(); }
    });
  }

  /* ---------- questions libres : l'IA ---------- */
  var SUGGESTIONS = ['Quels diagnostics pour vendre ?', 'Quels diagnostics pour louer ?', 'Un DPE est valable combien de temps ?', 'Vous intervenez où ?'];
  var occupe = false;

  function demarrerQuestion() {
    if (SANS_IA) {
      S.phase = 'rappelQ'; save();
      montrerSaisie(false); retirerEnAttente();
      say('bot', 'Écrivez votre question et laissez votre numéro : Diagproeco vous rappelle (du lundi au vendredi de 8 h 30 à 20 h, le samedi de 9 h à 12 h).');
      return formRappel(true);
    }
    S.phase = 'question'; save();
    say('bot', 'Posez votre question, je vous réponds tout de suite. Je suis une IA : mes réponses sont indicatives, Diagproeco confirme tout dans le devis.');
    suiteQuestion(true);
  }
  function suiteQuestion(premiere) {
    if (S.nbQ >= CFG.maxQuestions) return limite(!premiere);
    montrerSaisie(true);
    if (S.nbQ === 0) {
      chips(SUGGESTIONS.map(function (s) { return { v: s, l: s, cls: 'ghost' }; }), function (o) { poser(o.l); }, 'attente');
    } else if (!premiere) {
      apresReponse();
    }
    focusSur('.composer textarea');
  }
  function apresReponse() {
    chips([{ v: 'devis', l: 'Faire mon devis', cls: 'main' }, { v: 'rappel', l: 'Être rappelé', cls: 'ghost' }], function (o) {
      say('me', o.l);
      if (o.v === 'devis') demarrerDevis(); else demarrerRappel();
    }, 'attente');
  }
  function limite(silencieux) {
    montrerSaisie(false);
    if (!silencieux) say('bot', 'Pour aller plus loin, le plus simple est que Diagproeco vous réponde directement.');
    chips([{ v: 'devis', l: 'Faire mon devis', cls: 'main' }, { v: 'rappel', l: 'Être rappelé', cls: 'ghost' }], function (o) {
      say('me', o.l);
      if (o.v === 'devis') demarrerDevis(); else demarrerRappel();
    });
  }
  function nettoyer(t) {
    return String(t || '').replace(/\*\*(.+?)\*\*/g, '$1').replace(/__(.+?)__/g, '$1').replace(/^#+\s*/gm, '')
      .replace(/^\s*[*•]\s+/gm, '- ').replace(/\n{3,}/g, '\n\n').trim().slice(0, 1500);
  }

  function poser(q) {
    q = String(q || '').trim().slice(0, 500);
    if (!q || occupe) return;
    if (S.phase !== 'question') { S.phase = 'question'; }
    if (S.nbQ >= CFG.maxQuestions) return limite();
    occupe = true; E.send.disabled = true;
    retirerEnAttente();
    E.input.value = ''; ajusterSaisie();
    say('me', q);
    var bulle = attente();
    demander(q, function (t) { bulle.texte(nettoyer(t)); }).then(function (txt) {
      var propre = nettoyer(txt);
      if (!propre) throw { code: 'vide' };
      bulle.fin(propre);
      S.hist.push({ role: 'user', content: q }, { role: 'assistant', content: propre });
      S.questions.push({ q: q, r: propre });
      S.nbQ++; save();
      if (S.nbQ >= CFG.maxQuestions) limite(); else apresReponse();
    }).catch(function (e) {
      bulle.retirer();
      echecIA(e, q);
    }).then(function () {
      occupe = false; E.send.disabled = false;
    });
  }
  function echecIA(e, q) {
    var code = e && e.code;
    S.questions.push({ q: q, r: '(pas de réponse de l\'IA)' }); save();
    if (code === 'essai') {
      say('info', "Sur cette page d'essai, l'IA ne répond pas : elle se teste dans la démo Claude, et sera branchée à la mise en ligne.");
    } else if (code === 'rate_limited' || code === 'limite') {
      say('info', 'Beaucoup de questions en ce moment. Réessayez dans une minute, ou laissez votre numéro : Diagproeco vous rappelle.');
    } else {
      say('info', 'Je ne peux pas répondre pour le moment. Laissez votre question et votre numéro : Diagproeco vous rappelle.');
    }
    chips([{ v: 'rappel', l: 'Être rappelé', cls: 'main' }, { v: 'devis', l: 'Faire mon devis', cls: 'ghost' }], function (o) {
      say('me', o.l);
      if (o.v === 'devis') demarrerDevis(); else demarrerRappel();
    }, 'attente');
  }

  function dateDuJour() {
    try { return new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }); }
    catch (e) { return new Date().toISOString().slice(0, 10); }
  }
  var samplePromesse = null;
  function capaciteSample() {
    if (!samplePromesse) {
      samplePromesse = (window.claude && typeof window.claude.use === 'function')
        ? window.claude.use('sample').catch(function () { return null; })
        : Promise.resolve(null);
    }
    return samplePromesse;
  }
  function demander(q, enDirect) {
    if (ESSAI) return Promise.reject({ code: 'essai' });
    if (DEMO) {
      return capaciteSample().then(function (sample) {
        if (!sample) { samplePromesse = null; throw { code: 'indispo' }; }
        var intro = CFG.fiche + '\n\nDate du jour : ' + dateDuJour() + '.\n\nQuestion du visiteur :\n';
        var msgs = [];
        if (!S.hist.length) msgs.push({ role: 'user', content: intro + q });
        else {
          msgs.push({ role: 'user', content: intro + S.hist[0].content });
          for (var i = 1; i < S.hist.length; i++) msgs.push(S.hist[i]);
          msgs.push({ role: 'user', content: q });
        }
        var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
        var minuteur = setTimeout(function () { if (ctrl) ctrl.abort(); }, 90000);
        return sample(msgs, {
          model: 'claude-opus-5-5', modelTier: 'complex', cache: false, signal: ctrl ? ctrl.signal : undefined,
          onText: function (x) { var t = x && x.text; if (t && !/^thinking/i.test(t.trim())) enDirect(t); }
        }).then(function (res) { clearTimeout(minuteur); return res && res.text; }, function (err) { clearTimeout(minuteur); throw err || { code: 'erreur' }; });
      });
    }
    return poster({ cle: CFG.cle, action: 'question', session: S.id, messages: S.hist.concat([{ role: 'user', content: q }]) }, CFG.relaisIA || CFG.relais)
      .then(function (rep) { if (rep && rep.ok && rep.texte) return rep.texte; throw { code: rep && rep.erreur || 'erreur' }; });
  }

  /* ---------- être rappelé ---------- */
  function demarrerRappel() {
    S.phase = 'rappel'; save();
    montrerSaisie(false); retirerEnAttente();
    say('bot', 'Laissez votre numéro : Diagproeco vous rappelle (du lundi au vendredi de 8 h 30 à 20 h, le samedi de 9 h à 12 h).');
    formRappel();
  }
  /* questionDabord : sur le site sans IA, « Poser une question » arrive ici, la question en premier et obligatoire */
  function formRappel(questionDabord) {
    var derniere = S.questions.length ? S.questions[S.questions.length - 1].q : '';
    var champQuestion = questionDabord
      ? '<label>Votre question<textarea name="question" rows="3" maxlength="800"></textarea></label>'
      : '<label><span>Votre question <span class="small">(facultatif)</span></span><textarea name="question" rows="3" maxlength="800"></textarea></label>';
    var f = carte(
      (questionDabord ? champQuestion : '') +
      '<label>Nom et prénom<input name="nom" autocomplete="name" maxlength="80"></label>' +
      '<label>Téléphone<input name="tel" type="tel" autocomplete="tel" inputmode="tel" maxlength="20"></label>' +
      '<label>Le meilleur moment<select name="moment"><option>Peu importe</option><option>Le matin</option><option>Le midi</option><option>L\'après-midi</option><option>En fin de journée</option></select></label>' +
      (questionDabord ? '' : champQuestion) +
      '<p class="small">Votre numéro sert uniquement à vous rappeler.</p>' +
      '<p class="err" hidden></p><button class="btn" type="submit">Envoyer</button>');
    if (derniere) f.c.elements.question.value = derniere;
    focusSur(questionDabord ? '.card textarea' : '.card input');
    f.c.addEventListener('submit', function (e) {
      e.preventDefault();
      var nom = f.v('nom'), tel = f.v('tel'), question = f.v('question');
      if (questionDabord && question.length < 5) return f.erreur('Écrivez votre question en quelques mots.', 'question');
      if (nom.length < 2) return f.erreur('Indiquez votre nom.', 'nom');
      if (!telOk(tel)) return f.erreur('Indiquez un numéro de téléphone complet.', 'tel');
      S.rappel = { nom: nom, tel: tel, moment: f.v('moment'), question: question }; save();
      f.c.remove();
      say('me', (questionDabord ? question + '\n' : '') + nom + ' · ' + tel + ' · ' + S.rappel.moment.toLowerCase());
      envoyer('rappel');
    });
  }


  /* 07/12/2026 : la personne arrive par le lien du SMS envoyé après un appel manqué (adresse avec ?sms) :
   * le mail « À rappeler » le dit, en tête de « Sa question ». */
  function rappelAEnvoyer() {
    var r = S.rappel;
    if (!r || !S.sms) return r;
    var c = Object.assign({}, r);
    c.question = 'Venu par le SMS envoyé après un appel manqué.' + (r.question ? '\n' + r.question : '');
    return c;
  }

  /* ---------- envoi ---------- */
  function contenu(type) {
    return {
      cle: CFG.cle, action: type, essai: ESSAI || /[?&]bulle-essai\b/.test(location.search), id: 'b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      session: S.id, page: String(location.href).slice(0, 300),
      rep: type === 'devis' ? S.rep : {}, rappel: type === 'rappel' ? rappelAEnvoyer() : null,
      diagnostics: type === 'devis' ? diagnostics(S.rep) : null,
      anciens: type === 'devis' && R && S.rep.anciens === 'oui' ? bilanAnciens(S.rep) : [],
      questions: S.questions.slice(-CFG.maxQuestions)
    };
  }
  /* Même mise en forme que le relais Google sur le vrai site */
  function mail(p) {
    var l = [], r = p.rep || {}, sujet;
    if (p.action === 'devis') {
      sujet = 'Devis bulle du site – ' + [r.projet_l, r.type_l, r.lieu].filter(Boolean).join(' – ');
      l.push('Nouvelle demande de devis depuis la bulle de diagproeco.fr', '');
      l.push('Projet : ' + (r.projet_l || ''));
      if (r.type_l) l.push('Bien : ' + r.type_l + (r.copro === 'oui' ? ', en copropriété' : r.copro === 'non' ? ', hors copropriété' : r.copro === 'nsp' ? ', copropriété ? (ne sait pas)' : ''));
      if (r.construction_l) l.push('Construction : ' + r.construction_l);
      if (r.surface_l) l.push('Surface habitable : ' + r.surface_l);
      if (r.pieces_l) l.push('Pièces principales : ' + r.pieces_l);
      if (r.dependances_l) l.push('Dépendances : ' + r.dependances_l);
      if (r.elec_l) l.push('Électricité : ' + r.elec_l);
      if (r.consuel_l) l.push('Attestation Consuel de moins de ' + (r.projet === 'location' ? '6' : '3') + ' ans : ' + r.consuel_l);
      if (r.gaz_l) l.push('Gaz : ' + r.gaz_l);
      l.push('Adresse : ' + adresseComplete(r));
      if (r.dispo_l) l.push('Visite souhaitée : ' + r.dispo_l);
      if (p.anciens && p.anciens.length) {
        l.push('', 'Diagnostics déjà faits (dates données par le client, rapports à demander) :');
        p.anciens.forEach(function (x) { l.push(x); });
      } else if (r.anciens === 'non') {
        l.push('', 'Diagnostics déjà faits : aucun, ou ne sait pas');
      }
      var d = p.diagnostics || { liste: [], infos: [] };
      if (d.liste.length) {
        l.push('', "Diagnostics à prévoir (d'après ses réponses) :");
        d.liste.forEach(function (x) {
          var etat = x.statut === 'confirm' ? ' (à confirmer)' : x.statut === 'cond' ? ' (selon le cas)' : x.statut === 'valide' ? ' (déjà valable, pas à refaire)' : '';
          l.push('- ' + x.nom + etat + (x.raison && x.statut !== 'valide' ? ' : ' + x.raison : ''));
        });
      }
      l.push('', 'Contact :', 'Nom : ' + (r.nom || ''), 'E-mail : ' + (r.email || ''), 'Téléphone : ' + (r.tel || 'non indiqué'));
      if (r.message) l.push('', 'Message :', r.message);
    } else {
      var rp = p.rappel || {};
      sujet = 'À rappeler – ' + rp.nom + ' – ' + rp.tel;
      l.push('Demande de rappel depuis la bulle de diagproeco.fr', '');
      l.push('Nom : ' + rp.nom, 'Téléphone : ' + rp.tel, 'Moment souhaité : ' + rp.moment);
      if (rp.question) l.push('', 'Sa question :', rp.question);
    }
    if (p.questions && p.questions.length) {
      l.push('', 'Questions posées à l\'IA avant :');
      p.questions.forEach(function (x) { l.push('Q : ' + x.q, 'R : ' + x.r, ''); });
    }
    l.push('', 'Page : ' + p.page);
    return { sujet: sujet, corps: l.join('\n').replace(/\n{3,}/g, '\n\n').trim() };
  }
  function poster(p, adresse) {
    adresse = adresse || CFG.relais;
    if (!/^https:\/\//.test(adresse)) return Promise.resolve({ ok: false, erreur: 'config' });
    var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var t = setTimeout(function () { if (ctrl) ctrl.abort(); }, 45000);
    return fetch(adresse, { method: 'POST', body: JSON.stringify(p), redirect: 'follow', signal: ctrl ? ctrl.signal : undefined })
      .then(function (r) { clearTimeout(t); return r.json(); })
      .catch(function () { clearTimeout(t); return { ok: false, erreur: 'reseau' }; });
  }
  /* 05/12/2026 : une demande de devis partie de la bulle est comptée dans Google Ads, par le même chemin que
   * l'appli de devis et l'ancien formulaire : le site s'en charge (balise Google Ads, avec l'accord cookies du visiteur).
   * Seulement sur les pages qui ont la balise (celles du formulaire de devis) ; jamais en démo ni en essai. */
  function compterDevisGoogle(p) {
    if (DEMO || ESSAI || APERCU || (p && p.essai)) return;
    try { if (window.jQuery) window.jQuery(document).trigger('NEXForms_entry_submission'); } catch (e) { /* rien */ }
  }
  function envoyer(type) {
    var p = contenu(type);
    var bulle = attente();
    var promesse = APERCU
      ? new Promise(function (res) { setTimeout(function () { var m = mail(p); res({ ok: true, sujet: m.sujet, corps: m.corps }); }, 700); })
      : poster(p);
    promesse.then(function (rep) {
      bulle.retirer();
      if (rep && rep.ok) {
        S.phase = 'fini'; save();
        if (type === 'devis') compterDevisGoogle(p);
        if (type === 'devis') say('bot', "C'est envoyé, merci ! Diagproeco vous répond sous 2 h en semaine, par mail à " + S.rep.email + '.');
        else say('bot', "C'est noté, merci ! Diagproeco vous rappelle au " + S.rappel.tel + '.');
        if (APERCU) mailBox(rep.sujet, rep.corps);
        fin();
      } else {
        say('bad', rep && rep.erreur === 'limite'
          ? 'Beaucoup de demandes sont parties de cet appareil. Appelez-nous au ' + CFG.tel + ', on s\'en occupe.'
          : "La demande n'a pas pu partir. Réessayez dans un instant, ou appelez-nous au " + CFG.tel + '.');
        chips([{ v: 'r', l: 'Réessayer', cls: 'main' }], function () { envoyer(type); });
      }
    });
  }
  function fin() {
    chips([{ v: 'q', l: 'Poser une question', cls: 'ghost' }, { v: 'x', l: 'Fermer', cls: 'ghost' }], function (o) {
      if (o.v === 'x') { fermer(); fin(); return; }
      say('me', o.l);
      demarrerQuestion();
    });
  }

  /* ---------- reprise après un changement de page ---------- */
  function restaurer() {
    S.log.forEach(function (x) { if (x.k === 'mail') mailBox(x.t, x.b, false); else say(x.k, x.t, false); });
    switch (S.phase) {
      case 'devis': if (S.step >= 0 && S.step < ETAPES.length) poserEtape(ETAPES[S.step], true); else suivante(); break;
      case 'recap': recap(true); break;
      case 'question': suiteQuestion(false); break;
      case 'rappel': formRappel(); break;
      case 'rappelQ': formRappel(true); break;
      case 'fini': fin(); break;
      default: choixDepart();
    }
  }

  /* ---------- ouvrir, fermer ---------- */
  function ouvrir() {
    E.panel.hidden = false;
    E.launcher.setAttribute('aria-expanded', 'true');
    E.launcher.classList.add('is-open');
    E.teaser.hidden = true;
    S.teaserVu = true; save();
    if (!E.msgs.childElementCount) { if (S.log.length) restaurer(); else demarrer(); }
    scroll();
    focusSur('.chips button, .card input, .composer:not([hidden]) textarea');
  }
  function fermer() {
    E.panel.hidden = true;
    E.launcher.setAttribute('aria-expanded', 'false');
    E.launcher.classList.remove('is-open');
    try { E.launcher.focus(); } catch (e) { /* rien */ }
  }
  E.launcher.addEventListener('click', function () { if (E.panel.hidden) ouvrir(); else fermer(); });
  $('.close').addEventListener('click', fermer);
  $('.reset').addEventListener('click', function () {
    var garde = S.teaserVu;
    S = fresh(); S.teaserVu = garde; save();
    E.msgs.innerHTML = ''; montrerSaisie(false);
    demarrer();
  });
  $('.teaser-txt').addEventListener('click', ouvrir);
  $('.teaser-x').addEventListener('click', function () { E.teaser.hidden = true; S.teaserVu = true; save(); });
  root.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !E.panel.hidden) fermer(); });
  E.composer.addEventListener('submit', function (e) { e.preventDefault(); poser(E.input.value); });
  E.input.addEventListener('input', ajusterSaisie);
  E.input.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); poser(E.input.value); }
  });
  if (!S.teaserVu) setTimeout(function () { if (E.panel.hidden && !S.teaserVu) E.teaser.hidden = false; }, 2500);

  /* Sur le vrai site, la bulle remplace la bulle Crisp, peu pratique */
  if (CFG.masquerCrisp) {
    var styleCrisp = document.createElement('style');
    styleCrisp.textContent = '#crisp-chatbox,.crisp-client{display:none!important}';
    (document.head || document.documentElement).appendChild(styleCrisp);
    try { if (window.$crisp && typeof window.$crisp.push === 'function') window.$crisp.push(['do', 'chat:hide']); } catch (e) { /* rien */ }
  }

  /* 07/12/2026 - Lien du SMS envoyé après un appel manqué : https://diagproeco.fr/nous-contacter/?sms#rappel
   * La bulle s'ouvre tout de suite sur « Être rappelé » (plein écran sur téléphone).
   * Le mail « À rappeler » dit que la personne vient du SMS. Sans #rappel dans l'adresse, rien ne change. */
  function ouvrirSurRappel() {
    if (DEMO || !/^#rappel$/i.test(location.hash || '')) return;
    if (S.lienRappel && (S.phase === 'rappel' || S.phase === 'fini')) { ouvrir(); return; }   // déjà commencé ou envoyé : on reprend
    S = fresh(); S.teaserVu = true; S.lienRappel = true; S.sms = /[?&]sms\b/i.test(location.search); save();
    E.msgs.innerHTML = '';
    E.panel.hidden = false;
    E.launcher.setAttribute('aria-expanded', 'true');
    E.launcher.classList.add('is-open');
    E.teaser.hidden = true;
    say('bot', "Bonjour, vous avez appelé Diagproeco et nous n'avons pas pu vous répondre.");
    demarrerRappel();
    scroll();
  }
  ouvrirSurRappel();
  window.addEventListener('hashchange', ouvrirSurRappel);

  window.BulleDiagproeco = { ouvrir: ouvrir, fermer: fermer, version: '1.3' };
})();
