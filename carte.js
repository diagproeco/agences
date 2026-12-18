/* Diagproeco - carte de visite : nos coordonnées à ranger dans le téléphone en un geste (17/12/2026) */
/* Le bandeau « Nos coordonnées » est dans index.html ; app.js décide quand il se voit
   et donne les coordonnées à afficher (window.DiagContact : une seule liste pour toute l'appli).
   Ici : la carte qui s'ouvre (elle se penche sous le doigt, se retourne quand on la touche)
   et le bouton « Ajouter à mes contacts », qui ouvre la fiche diagproeco.vcf dans le téléphone.
   Lien direct vers la carte, à mettre dans un SMS ou un mail : https://diagproeco.github.io/agences/#carte
   18/12/2026 (appli 1.44) : après le toucher, un guide en 2 étapes numérotées selon le téléphone (le téléphone impose ces gestes,
   une page web n'a pas le droit d'écrire dans les contacts) ; la fête ne se lance qu'au retour des contacts, pas avant.
   Sur les appareils de l'équipe : « Faire scanner la carte » montre un QR code que l'appareil photo d'un autre téléphone
   enregistre directement comme contact, sans rien télécharger (fichier qr-contact.svg, fait à partir de diagproeco.vcf sans la photo).
   18/12/2026 (appli 1.45) : un seul toucher. Sur un téléphone, toucher « Nos coordonnées » (ou le lien du bas) lance tout de suite
   la fiche, sans 2e toucher sur le bouton vert ; la carte s'ouvre en même temps, avec le guide (voir « démarrage », en bas).
   18/12/2026 (appli 1.46) : sur Android, le guide annonce les 3 vraies étapes du téléphone, dans l'ordre : Ouvrir, choisir où
   enregistrer le contact, Importer (avant, il n'en annonçait que 2). Aucune ne peut être enlevée par une page web. */
(function () {
  'use strict';

  var FICHE = 'diagproeco.vcf';   // la fiche contact : société, téléphone, mail, adresse, site, lien du devis, logo en photo
  var QR = 'qr-contact.svg';      // les mêmes coordonnées en QR code (sans la photo), pour l'appareil photo d'un autre téléphone
  var LIEN_CARTE = 'https://diagproeco.github.io/agences/#carte';
  var C = window.DiagContact || {};
  var CLE = 'dpe_carte';          // sur cet appareil : la carte a déjà été enregistrée (le bandeau se fait alors tout petit)

  var nav = navigator.userAgent || '';
  var IOS = /iphone|ipad|ipod/i.test(nav) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var ANDROID = /android/i.test(nav);
  var SAMSUNG = /SamsungBrowser/i.test(nav);   // navigateur « Samsung Internet » : il demande d'abord de confirmer le téléchargement
  // Ouverte depuis Facebook, Messenger, Instagram… : ces applis ne savent pas enregistrer un contact
  var DANS_UNE_APPLI = /FBAN|FBAV|FB_IAB|Instagram|Messenger|LinkedInApp|Line\/|TikTok|Snapchat/i.test(nav);
  var CALME = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  function $(s, el) { return (el || document).querySelector(s); }
  function $$(s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function dejaPrise() { try { return localStorage.getItem(CLE) === '1'; } catch (e) { return false; } }
  function noterPrise() { try { localStorage.setItem(CLE, '1'); } catch (e) { /* stockage bloqué : tant pis */ } }
  function equipe() { try { return localStorage.getItem('dpe_equipe') === 'true'; } catch (e) { return false; } }

  var IC = {
    contact: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M19 8v6M22 11h-6"/></svg>',
    ok: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>',
    tel: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.8 19.8 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.12 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"/></svg>',
    mail: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="4" width="20" height="16" rx="3"/><path d="M2.5 7l9.5 6.5L21.5 7"/></svg>',
    lieu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0z"/><circle cx="12" cy="10" r="3"/></svg>',
    site: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15.3 15.3 0 0 1 0 20M12 2a15.3 15.3 0 0 0 0 20"/></svg>',
    tourner: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-3-6.7"/><polyline points="21 3 21 9 15 9"/></svg>',
    fermer: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    envoyer: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 2L11 13"/><path d="M22 2l-7 20-4-9-9-4z"/></svg>',
    maison: '<svg viewBox="0 0 100 100" fill="currentColor" aria-hidden="true"><path d="M50 8L4 46h12v46h26V64h16v28h26V46h12z"/></svg>',
    qr: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM20 14v.01M14 20v.01M17 20h4v-3"/></svg>'
  };

  var STYLE =
    '.cv{position:fixed;top:0;right:0;bottom:0;left:0;z-index:1000;display:flex;flex-direction:column;align-items:center;overflow:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;' +
      'background:radial-gradient(120% 62% at 50% 30%,rgba(170,230,30,.2),rgba(170,230,30,0) 62%),#161918;color:#fff;opacity:0;transition:opacity .28s;' +
      'padding:calc(8px + env(safe-area-inset-top)) 18px calc(20px + env(safe-area-inset-bottom));font:16px/1.4 system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif}' +
    '.cv.cv-la{opacity:1}' +
    '.cv-fete{position:fixed;top:0;left:0;width:100%;height:100%;pointer-events:none;z-index:3}' +
    '.cv-in{width:100%;max-width:400px;margin:auto;display:flex;flex-direction:column;align-items:center;position:relative;z-index:2;outline:none}' +
    '.cv-haut{width:100%;display:flex;align-items:center;justify-content:space-between;margin-bottom:4px}' +
    '.cv-titre{margin:0;font-size:13px;font-weight:700;letter-spacing:.13em;text-transform:uppercase;color:#cfd6c8}' +
    '.cv-fermer{width:44px;height:44px;margin-right:-6px;border-radius:50%;border:1.5px solid rgba(255,255,255,.3);background:rgba(255,255,255,.07);color:#fff;display:grid;place-items:center;cursor:pointer;padding:0}' +
    '.cv-fermer svg{width:20px;height:20px}' +
    /* la carte : --u vaut un centième de sa largeur, pour que tout garde ses proportions */
    '.cv-scene{width:100%;padding:16px 0 10px;touch-action:none;-webkit-user-select:none;user-select:none}' +
    '.cv-flotte{animation:cv-arrive .7s cubic-bezier(.2,.9,.25,1.2) both,cv-flotte 5.5s ease-in-out .7s infinite}' +
    '.cv-flotte.cv-part{animation:cv-part .9s cubic-bezier(.3,.7,.3,1) both}' +
    '.cv-carte{position:relative;width:100%;transform-style:preserve-3d;-webkit-transform-style:preserve-3d;cursor:pointer;outline:none;-webkit-tap-highlight-color:transparent;' +
      'transform:perspective(1000px) rotateX(var(--rx,0deg)) rotateY(calc(var(--ry,0deg) + var(--tour,0deg)));transition:transform .8s cubic-bezier(.2,.85,.25,1.12)}' +
    '.cv-carte::before{content:"";display:block;padding-top:63.06%}' +
    '.cv-carte.cv-main{transition:transform .09s linear}' +
    '.cv-carte:focus-visible .cv-face{box-shadow:0 0 0 3px #fff,0 22px 44px rgba(0,0,0,.5)}' +
    '.cv-face{position:absolute;top:0;right:0;bottom:0;left:0;border-radius:calc(var(--u,3.4px)*5);backface-visibility:hidden;-webkit-backface-visibility:hidden;box-shadow:0 22px 44px rgba(0,0,0,.5),inset 0 1px 0 rgba(255,255,255,.14);overflow:hidden}' +
    '.cv-recto{transform:translateZ(.1px);background:linear-gradient(135deg,#3a3f40 0%,#2b2f30 42%,#202324 100%);display:flex;align-items:center;gap:calc(var(--u)*4.5);padding:0 calc(var(--u)*5)}' +
    '.cv-recto::before{content:"";position:absolute;left:0;right:0;bottom:0;height:calc(var(--u)*1.6);background:#aae61e}' +
    '.cv-logo{width:calc(var(--u)*33);height:calc(var(--u)*33);flex:none;display:block;margin-bottom:calc(var(--u)*1.2);-webkit-user-drag:none;pointer-events:none}' +
    '.cv-id{min-width:0;flex:1;margin-bottom:calc(var(--u)*1.2)}' +
    '.cv-nom{margin:0;font-size:calc(var(--u)*7.3);font-weight:800;letter-spacing:-.01em;line-height:1.1;color:#fff}' +
    '.cv-metier{margin:calc(var(--u)*.8) 0 0;font-size:calc(var(--u)*2.75);font-weight:700;letter-spacing:.11em;text-transform:uppercase;color:#aae61e;white-space:nowrap}' +
    '.cv-infos{list-style:none;margin:calc(var(--u)*3.2) 0 0;padding:calc(var(--u)*2.8) 0 0;border-top:1px solid rgba(255,255,255,.2)}' +
    '.cv-infos li{display:flex;align-items:center;gap:calc(var(--u)*2);font-size:calc(var(--u)*3.6);line-height:1.2;color:#e3e7de;white-space:nowrap;margin-top:calc(var(--u)*1.5)}' +
    '.cv-infos li:first-child{margin-top:0;font-size:calc(var(--u)*4.7);font-weight:800;color:#fff}' +
    '.cv-infos svg{width:calc(var(--u)*4);height:calc(var(--u)*4);flex:none;color:#aae61e}' +
    '.cv-reflet{position:absolute;top:0;right:0;bottom:0;left:0;border-radius:inherit;pointer-events:none;background-repeat:no-repeat;background-size:100% 100%,300% 100%;background-position:0 0,120% 0;' +
      'background-image:radial-gradient(circle at var(--lx,26%) var(--ly,16%),rgba(255,255,255,.26),rgba(255,255,255,0) 48%),linear-gradient(110deg,rgba(255,255,255,0) 43%,rgba(214,255,120,.22) 48%,rgba(255,255,255,.26) 50%,rgba(150,220,255,.16) 52%,rgba(255,255,255,0) 57%);' +
      'animation:cv-balaye 5.2s ease-in-out 1s infinite}' +
    '.cv-verso{transform:rotateY(180deg) translateZ(.1px);background:linear-gradient(135deg,#b9f02e 0%,#aae61e 50%,#98d310 100%);color:#1a1d17;padding:calc(var(--u)*5.5) calc(var(--u)*6)}' +
    '.cv-verso .cv-fond{position:absolute;right:calc(var(--u)*-5);bottom:calc(var(--u)*-7);width:calc(var(--u)*44);height:calc(var(--u)*44);color:rgba(26,29,23,.1)}' +
    '.cv-v1{margin:0;font-size:calc(var(--u)*6.4);font-weight:800;letter-spacing:-.01em;line-height:1.12}' +
    '.cv-v2{margin:calc(var(--u)*1.2) 0 0;font-size:calc(var(--u)*3.4);font-weight:700}' +
    '.cv-v3{list-style:none;margin:calc(var(--u)*3.4) 0 0;padding:calc(var(--u)*3) 0 0;border-top:1.5px solid rgba(26,29,23,.3);font-size:calc(var(--u)*3.55);line-height:1.2;position:relative}' +
    '.cv-v3 li{margin-top:calc(var(--u)*1.5);white-space:nowrap}' +
    '.cv-v3 li:first-child{margin-top:0}' +
    '.cv-v3 b{font-weight:800}' +
    '.cv-astuce{display:flex;align-items:center;gap:7px;margin:2px 0 16px;font-size:13.5px;color:#b4bcae;transition:opacity .4s}' +
    '.cv-astuce svg{width:15px;height:15px}' +
    '.cv-astuce.cv-vu{opacity:.45}' +
    /* le bouton principal : un vrai lien vers la fiche, le téléphone fait le reste */
    '.cv-cta{position:relative;display:flex;align-items:center;justify-content:center;gap:10px;width:100%;min-height:62px;padding:12px 18px;border-radius:18px;background:#aae61e;color:#161914;font-weight:800;font-size:18.5px;line-height:1.2;text-decoration:none;text-align:center;' +
      'box-shadow:0 12px 28px rgba(170,230,30,.3);-webkit-tap-highlight-color:transparent;transition:transform .12s,background .2s}' +
    '.cv-cta:active{transform:scale(.975)}' +
    '.cv-cta:focus-visible,.cv-rond a:focus-visible,.cv-fermer:focus-visible,.cv-bas button:focus-visible{outline:3px solid #fff;outline-offset:3px}' +
    '.cv-cta svg{width:25px;height:25px;flex:none}' +
    '.cv-cta::after{content:"";position:absolute;top:-3px;right:-3px;bottom:-3px;left:-3px;border-radius:21px;border:2px solid #aae61e;opacity:0;animation:cv-appel 2.8s ease-out 1.4s infinite;pointer-events:none}' +
    '.cv-cta.cv-fait::after{animation:cv-onde .7s ease-out both}' +
    '.cv-cta.cv-fait svg{animation:cv-pop .5s cubic-bezier(.2,.9,.3,1.5) both}' +
    '.cv-suite{margin:12px 0 0;min-height:40px;font-size:14.5px;line-height:1.4;text-align:center;color:#cfd6c8}' +
    '.cv-suite b{color:#fff}' +
    '.cv-suite.cv-mode{width:100%;background:rgba(170,230,30,.13);border:1.5px solid rgba(170,230,30,.55);border-radius:14px;padding:11px 14px;color:#f1f6e6;font-size:15.5px;animation:cv-monte .45s cubic-bezier(.2,.9,.3,1.2) both}' +
    '.cv-suite small{display:block;margin-top:5px;font-size:13.5px;color:#cfd6c8}' +
    /* le guide après le toucher : 2 étapes numérotées, les boutons du téléphone écrits comme des boutons */
    '.cv-pas{list-style:none;margin:0;padding:0;text-align:left}' +
    '.cv-pas li{display:flex;align-items:center;gap:12px;margin-top:10px}' +
    '.cv-pas li:first-child{margin-top:0}' +
    '.cv-pas li>span{flex:none;width:32px;height:32px;border-radius:50%;background:#aae61e;color:#161914;font-weight:800;font-size:17px;display:grid;place-items:center}' +
    '.cv-pas li:first-child>span{animation:cv-bat 1.5s ease-in-out infinite}' +
    '.cv-pas p{margin:0;font-size:16.5px;line-height:1.35;color:#fff}' +
    '.cv-touche{display:inline-block;font-style:normal;font-weight:800;line-height:1.25;padding:1px 9px;margin:1px 0;border-radius:8px;background:#fff;color:#161914;white-space:nowrap}' +
    '.cv-suite.cv-mode small{margin-top:10px;text-align:center}' +
    '.cv-suite.cv-ok{text-align:center;font-size:16.5px}' +
    '.cv-suite .cv-encore{border:0;background:none;color:#dfe5d8;font:inherit;font-size:14px;text-decoration:underline;text-underline-offset:3px;min-height:40px;padding:6px 10px;cursor:pointer}' +
    /* pour l'équipe : le QR code à faire scanner */
    '.cv-scan{position:fixed;top:0;right:0;bottom:0;left:0;z-index:5;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;padding:24px;background:rgba(15,17,16,.96);animation:cv-monte .3s ease-out both}' +
    '.cv-scan img{display:block;width:min(78vw,340px);height:auto;background:#fff;border-radius:18px;padding:14px;box-sizing:border-box}' +
    '.cv-scan p{margin:0;max-width:340px;text-align:center;font-size:17px;line-height:1.35;color:#fff}' +
    '.cv-scan p small{display:block;margin-top:6px;font-size:14px;color:#cfd6c8}' +
    '.cv-scan button{border:1.5px solid rgba(255,255,255,.35);background:rgba(255,255,255,.08);color:#fff;font:inherit;font-weight:700;font-size:16px;min-height:48px;padding:10px 24px;border-radius:999px;cursor:pointer}' +
    '.cv-rond{display:flex;justify-content:center;gap:26px;margin:20px 0 0;padding:0;list-style:none}' +
    '.cv-rond a{display:flex;flex-direction:column;align-items:center;gap:6px;color:#dfe5d8;text-decoration:none;font-size:13px;font-weight:600;border-radius:12px;-webkit-tap-highlight-color:transparent}' +
    '.cv-rond span{width:54px;height:54px;border-radius:50%;border:1.5px solid rgba(255,255,255,.3);background:rgba(255,255,255,.07);display:grid;place-items:center;color:#fff;transition:transform .12s,background .15s}' +
    '.cv-rond a:active span{transform:scale(.93);background:rgba(255,255,255,.16)}' +
    '.cv-rond svg{width:22px;height:22px}' +
    '.cv-bas{display:flex;flex-direction:column;align-items:center;gap:2px;margin-top:14px;width:100%}' +
    '.cv-bas button{border:0;background:none;color:#dfe5d8;font:inherit;font-size:15px;font-weight:700;min-height:44px;padding:8px 14px;cursor:pointer;display:inline-flex;align-items:center;gap:8px;border-radius:12px;text-decoration:underline;text-underline-offset:3px}' +
    '.cv-bas button svg{width:18px;height:18px}' +
    '.cv-bas .cv-envoi{text-decoration:none;border:1.5px solid rgba(255,255,255,.3);border-radius:999px;margin-bottom:4px}' +
    '@keyframes cv-arrive{0%{opacity:0;transform:translateY(46px) scale(.72) rotate(-7deg)}100%{opacity:1;transform:none}}' +
    '@keyframes cv-flotte{0%,100%{transform:translateY(0)}50%{transform:translateY(-7px)}}' +
    '@keyframes cv-part{0%{transform:none}32%{transform:translateY(34px) scale(.84) rotate(-4deg)}62%{transform:translateY(-10px) scale(1.04) rotate(1.5deg)}100%{transform:none}}' +
    '@keyframes cv-balaye{0%,52%{background-position:0 0,120% 0}100%{background-position:0 0,-20% 0}}' +
    '@keyframes cv-appel{0%{opacity:.75;transform:scale(1)}45%,100%{opacity:0;transform:scale(1.07,1.32)}}' +
    '@keyframes cv-onde{0%{opacity:.9;transform:scale(1)}100%{opacity:0;transform:scale(1.1,1.5)}}' +
    '@keyframes cv-pop{0%{transform:scale(.2) rotate(-25deg)}100%{transform:none}}' +
    '@keyframes cv-monte{0%{opacity:0;transform:translateY(10px)}100%{opacity:1;transform:none}}' +
    '@keyframes cv-bat{0%,100%{box-shadow:0 0 0 0 rgba(170,230,30,.55)}60%{box-shadow:0 0 0 9px rgba(170,230,30,0)}}' +
    '@media (max-height:640px){.cv-scene{padding-top:8px}.cv-rond{margin-top:14px}.cv-rond span{width:48px;height:48px}.cv-astuce{margin-bottom:12px}}' +
    '@media (prefers-reduced-motion:reduce){.cv,.cv-carte{transition:none}.cv-flotte,.cv-flotte.cv-part,.cv-reflet,.cv-cta::after,.cv-cta.cv-fait::after,.cv-cta.cv-fait svg,.cv-suite.cv-mode,.cv-pas li:first-child>span,.cv-scan{animation:none}}';

  var boite = null, carte = null, flotte = null, cta = null, suite = null;
  var ouverte = false, pousse = false, retour = null, tour = 0, fete = 0, tFait = null, fichier = null;
  var attente = null;   // après « Ajouter à mes contacts » : on guette le retour de la personne (voir surAjout)
  var tAttente = null, scan = null;
  var TEXTE_SUITE = 'Notre numéro se range dans vos contacts, avec notre logo.';

  /* ---------- le bandeau du 1er écran ---------- */
  function majBandeau() {
    var b = $('#cv-mini'); if (!b) return;
    b.classList.toggle('cv-mini-vu', dejaPrise());   // déjà enregistrée sur cet appareil : le bandeau se fait tout petit
  }

  /* ---------- la carte ---------- */
  function construire() {
    if (boite) return;
    var st = document.createElement('style');
    st.id = 'cv-style'; st.textContent = STYLE;
    document.head.appendChild(st);

    var infos = [C.telLisible ? '<li>' + IC.tel + esc(C.telLisible) + '</li>' : '', C.mail ? '<li>' + IC.mail + esc(C.mail) + '</li>' : '', '<li>' + IC.lieu + 'Attignat (Ain)</li>'].join('');
    var ronds =
      (C.tel ? '<li><a href="tel:' + esc(C.tel) + '" aria-label="Appeler Diagproeco au ' + esc(C.telLisible) + '"><span>' + IC.tel + '</span>Appeler</a></li>' : '') +
      (C.mail ? '<li><a class="cv-ecrire" href="#" aria-label="Écrire un mail à Diagproeco"><span>' + IC.mail + '</span>E-mail</a></li>' : '') +
      (C.site ? '<li><a href="' + esc(C.site) + '" target="_blank" rel="noopener" aria-label="Ouvrir le site diagproeco.fr"><span>' + IC.site + '</span>Site</a></li>' : '');

    boite = document.createElement('div');
    boite.className = 'cv'; boite.id = 'cv'; boite.hidden = true;
    boite.setAttribute('role', 'dialog'); boite.setAttribute('aria-modal', 'true'); boite.setAttribute('aria-labelledby', 'cv-titre');
    boite.innerHTML =
      '<canvas class="cv-fete" aria-hidden="true"></canvas>' +
      '<div class="cv-in" tabindex="-1">' +
        '<div class="cv-haut"><p class="cv-titre" id="cv-titre">Notre carte de visite</p>' +
          '<button type="button" class="cv-fermer" aria-label="Fermer la carte de visite">' + IC.fermer + '</button></div>' +
        '<div class="cv-scene"><div class="cv-flotte">' +
          '<div class="cv-carte" role="button" tabindex="0" aria-label="Carte de visite Diagproeco' + (C.telLisible ? ', ' + esc(C.telLisible) : '') + '. Touchez pour la retourner.">' +
            '<div class="cv-face cv-recto">' +
              '<img class="cv-logo" src="icon-512.png" alt="" width="120" height="120" draggable="false">' +
              '<div class="cv-id"><p class="cv-nom">Diagproeco</p><p class="cv-metier">Diagnostics immobiliers</p>' +
                '<ul class="cv-infos">' + infos + '</ul></div>' +
              '<span class="cv-reflet"></span>' +
            '</div>' +
            '<div class="cv-face cv-verso" aria-hidden="true">' +
              '<span class="cv-fond">' + IC.maison + '</span>' +
              '<p class="cv-v1">Devis dans la journée</p>' +
              '<p class="cv-v2">Vente · Location · Audit énergétique</p>' +
              '<ul class="cv-v3"><li><b>Lundi au vendredi</b> · 8 h 30 – 20 h</li><li><b>Samedi</b> · 9 h – 12 h</li>' +
                (C.adresse ? '<li>' + esc(C.adresse) + '</li>' : '') + '<li><b>diagproeco.fr</b></li></ul>' +
            '</div>' +
          '</div>' +
        '</div></div>' +
        '<p class="cv-astuce" aria-hidden="true">' + IC.tourner + 'Touchez la carte pour la retourner</p>' +
        '<a class="cv-cta" href="' + FICHE + '" type="text/vcard">' + IC.contact + '<span>Ajouter à mes contacts</span></a>' +
        '<div class="cv-suite" aria-live="polite">' + TEXTE_SUITE + '</div>' +
        '<ul class="cv-rond">' + ronds + '</ul>' +
        '<div class="cv-bas">' +
          '<button type="button" class="cv-envoi cv-qr" hidden>' + IC.qr + 'Faire scanner la carte</button>' +
          '<button type="button" class="cv-envoi cv-partage" hidden>' + IC.envoyer + 'Envoyer la carte à quelqu\'un</button>' +
          '<button type="button" class="cv-devis">Demander un devis</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(boite);

    carte = $('.cv-carte', boite); flotte = $('.cv-flotte', boite); cta = $('.cv-cta', boite); suite = $('.cv-suite', boite);

    // iPhone : le lien ouvre tout de suite « Créer un nouveau contact ». Ailleurs : la fiche est téléchargée, prête à ouvrir.
    if (!IOS) cta.setAttribute('download', 'Diagproeco.vcf');
    else if (navigator.standalone) cta.setAttribute('target', '_blank');   // appli installée sur l'écran d'accueil de l'iPhone

    // le rond « E-mail » ouvre la messagerie du téléphone, comme les autres liens mail de l'appli
    var ecrire = $('.cv-ecrire', boite);
    if (ecrire && typeof C.ecrire === 'function') ecrire.addEventListener('click', function (e) { e.preventDefault(); C.ecrire(); });

    $('.cv-fermer', boite).addEventListener('click', fermer);
    $('.cv-devis', boite).addEventListener('click', fermer);
    $('.cv-partage', boite).addEventListener('click', envoyerCarte);
    $('.cv-qr', boite).addEventListener('click', montrerQr);
    cta.addEventListener('click', surAjout);
    suite.addEventListener('click', function (e) {   // « Pas enregistré ? Recommencer » : on relance la fiche
      if (e.target && e.target.classList && e.target.classList.contains('cv-encore')) { e.preventDefault(); cta.click(); }
    });
    boite.addEventListener('click', function (e) { if (e.target === boite) fermer(); });   // un toucher à côté referme
    boite.addEventListener('keydown', clavier);
    geste();
    window.addEventListener('resize', mesurer);
    // pour savoir que la personne revient de ses contacts (voir guetterRetour)
    document.addEventListener('visibilitychange', surVisibilite);
    window.addEventListener('blur', surFlou);
    window.addEventListener('focus', surFocus);
  }

  function mesurer() {
    if (!carte || !ouverte) return;
    var l = carte.offsetWidth;
    if (l) boite.style.setProperty('--u', (l / 100) + 'px');
  }

  function ouvrir(depuisLien) {
    construire();
    if (ouverte) return;
    ouverte = true;
    retour = document.activeElement;
    boite.hidden = false;
    document.documentElement.style.overflow = 'hidden';
    mesurer();
    tourner(0);
    flotte.classList.remove('cv-part');
    // on rejoue l'arrivée de la carte à chaque ouverture
    flotte.style.animation = 'none'; void flotte.offsetWidth; flotte.style.animation = '';
    $$('.cv-envoi', boite).forEach(function (b) { b.hidden = !equipe(); });   // « Faire scanner » et « Envoyer la carte » : appareils de l'équipe
    if (equipe()) preparerFichier();
    remettreSuite();
    requestAnimationFrame(function () { boite.classList.add('cv-la'); });
    try { $('.cv-in', boite).focus({ preventScroll: true }); } catch (e) { /* rien */ }
    // le bouton Retour du téléphone referme la carte au lieu de quitter l'appli
    pousse = false;
    if (!depuisLien) {
      try { history.pushState({ carte: 1 }, '', location.pathname + location.search + '#carte'); pousse = true; } catch (e) { /* rien */ }
    }
    ecouterPenche(true);
  }

  function refermer() {
    if (!ouverte) return;
    ouverte = false;
    boite.classList.remove('cv-la');
    document.documentElement.style.overflow = '';
    ecouterPenche(false);
    cancelAnimationFrame(fete);
    finAttente(); cacherQr();
    setTimeout(function () { if (!ouverte) boite.hidden = true; }, CALME ? 0 : 280);
    if (retour && retour.focus) try { retour.focus({ preventScroll: true }); } catch (e) { /* rien */ }
    majBandeau();
  }
  function fermer() {
    if (!ouverte) return;
    if (pousse) { pousse = false; try { history.back(); return; } catch (e) { /* on referme quand même, plus bas */ } }
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* rien */ }
    refermer();
  }

  function clavier(e) {
    if (e.key === 'Escape') { e.preventDefault(); if (scan) cacherQr(); else fermer(); return; }
    if (e.key !== 'Tab') return;
    // le clavier reste dans la carte tant qu'elle est ouverte
    var f = $$('a[href],button:not([hidden]),[tabindex="0"]', boite).filter(function (el) { return !el.hidden && el.offsetParent !== null; });
    if (!f.length) return;
    var premier = f[0], dernier = f[f.length - 1];
    if (e.shiftKey && (document.activeElement === premier || document.activeElement === $('.cv-in', boite))) { e.preventDefault(); dernier.focus(); }
    else if (!e.shiftKey && document.activeElement === dernier) { e.preventDefault(); premier.focus(); }
  }

  /* ---------- la carte se penche sous le doigt et se retourne quand on la touche ---------- */
  function tourner(n) {
    tour = n;
    carte.style.setProperty('--tour', (n * 180) + 'deg');
    var verso = n % 2 !== 0;
    $('.cv-recto', carte).setAttribute('aria-hidden', verso ? 'true' : 'false');
    $('.cv-verso', carte).setAttribute('aria-hidden', verso ? 'false' : 'true');
  }
  function pencher(rx, ry, lx, ly) {
    carte.style.setProperty('--rx', rx.toFixed(1) + 'deg');
    carte.style.setProperty('--ry', ry.toFixed(1) + 'deg');
    if (lx != null) { carte.style.setProperty('--lx', lx.toFixed(0) + '%'); carte.style.setProperty('--ly', ly.toFixed(0) + '%'); }
  }
  var doigt = null;
  function geste() {
    function position(e) {
      var r = flotte.getBoundingClientRect();
      return { x: Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), y: Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)) };
    }
    function suivre(e) {
      if (CALME) return;
      var p = position(e), sens = tour % 2 ? -1 : 1;
      pencher((.5 - p.y) * 22, (p.x - .5) * 28, sens > 0 ? p.x * 100 : (1 - p.x) * 100, p.y * 100);
    }
    carte.addEventListener('pointerdown', function (e) {
      doigt = { id: e.pointerId, x: e.clientX, y: e.clientY, t: Date.now(), bouge: false };
      carte.classList.add('cv-main');
      try { carte.setPointerCapture(e.pointerId); } catch (x) { /* rien */ }
      suivre(e);
    });
    carte.addEventListener('pointermove', function (e) {
      if (doigt && doigt.id === e.pointerId) {
        if (Math.abs(e.clientX - doigt.x) + Math.abs(e.clientY - doigt.y) > 10) doigt.bouge = true;
        suivre(e);
      } else if (e.pointerType === 'mouse' && !doigt) { carte.classList.add('cv-main'); suivre(e); }   // à la souris : elle suit le pointeur
    });
    function lacher(e, annule) {
      var d = doigt; doigt = null;
      carte.classList.remove('cv-main');
      pencher(0, 0);
      if (!d || annule) return;
      if (!d.bouge && Date.now() - d.t < 600) retourner();   // un simple toucher : la carte se retourne
    }
    carte.addEventListener('pointerup', function (e) { lacher(e, false); });
    carte.addEventListener('pointercancel', function (e) { lacher(e, true); });
    carte.addEventListener('pointerleave', function (e) { if (!doigt && e.pointerType === 'mouse') { carte.classList.remove('cv-main'); pencher(0, 0); } });
    carte.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); retourner(); } });
  }
  function retourner() {
    tourner(tour + 1);
    var a = $('.cv-astuce', boite); if (a) a.classList.add('cv-vu');
  }

  // Android : la carte suit aussi l'inclinaison du téléphone (sur iPhone, il faudrait une autorisation : on s'en passe)
  var base = null;
  function surPenche(e) {
    if (doigt || e.beta == null || e.gamma == null) return;
    if (!base) base = { b: e.beta, g: e.gamma };
    var rx = Math.max(-11, Math.min(11, (base.b - e.beta) * .55)), ry = Math.max(-13, Math.min(13, (e.gamma - base.g) * .6));
    pencher(rx, ry, 50 + ry * 3, 30 - rx * 2.5);
  }
  function ecouterPenche(oui) {
    if (!ANDROID || CALME || !('DeviceOrientationEvent' in window)) return;
    base = null;
    if (oui) window.addEventListener('deviceorientation', surPenche);
    else window.removeEventListener('deviceorientation', surPenche);
  }

  /* ---------- « Ajouter à mes contacts » ---------- */
  // Le lien fait le travail tout seul (la fiche s'ouvre ou se télécharge). Une page web n'a pas le droit d'écrire dans les
  // contacts : c'est le téléphone qui demande ses gestes. Ici (18/12/2026) : le guide, en 2 étapes numérotées selon le
  // téléphone, avec les boutons du téléphone écrits comme des boutons ; la fête ne vient qu'au retour des contacts.
  function touche(t) { return '<i class="cv-touche">' + t + '</i>'; }
  function guide() {
    if (DANS_UNE_APPLI) return '<b>Rien ne se passe ?</b> Ouvrez cette page dans ' + (IOS ? 'Safari' : 'Chrome') + ' (menu en haut à droite), ou notez notre numéro : <b>' + esc(C.telLisible) + '</b>.';
    var pas = IOS ? ['Touchez ' + touche('Créer un nouveau contact'), 'Puis validez en haut à droite']
      : ANDROID ? [SAMSUNG ? 'Touchez ' + touche('Télécharger') + ', puis ' + touche('Ouvrir') : 'Touchez ' + touche('Ouvrir') + ' sur le message qui s\'affiche',
        'Choisissez où l\'enregistrer (Téléphone, par exemple)',
        'Touchez ' + touche('Importer')]   // 3 étapes, dans l'ordre vu par Geoffrey sur son Samsung (18/12/2026, appli 1.46)
        : null;
    if (!pas) return 'La fiche <b>Diagproeco.vcf</b> est téléchargée : ouvrez-la pour l\'ajouter à vos contacts.';
    return '<ol class="cv-pas">' + pas.map(function (p, i) { return '<li><span aria-hidden="true">' + (i + 1) + '</span><p>' + p + '</p></li>'; }).join('') + '</ol>' +
      (ANDROID ? '<small>Rien ne s\'affiche ? Retouchez le bouton vert.</small>' : '');
  }
  function remettreBouton() {
    if (!cta) return;
    cta.classList.remove('cv-fait');
    var s = $('svg', cta); if (s) s.outerHTML = IC.contact;
    $('span', cta).textContent = 'Ajouter à mes contacts';
  }
  function remettreSuite() {   // à chaque ouverture de la carte, on repart du début
    finAttente(); clearTimeout(tFait);
    if (!suite) return;
    remettreBouton();
    suite.className = 'cv-suite'; suite.textContent = TEXTE_SUITE;
  }
  function surAjout(e) {
    if (navigator.onLine === false) {   // sans réseau, la fiche ne peut pas s'ouvrir : on ne quitte pas l'appli pour une page d'erreur
      e.preventDefault();
      suite.className = 'cv-suite cv-mode';
      suite.innerHTML = 'Pas de réseau pour le moment. Notre numéro : <b>' + esc(C.telLisible) + '</b>.<small>La carte s\'enregistrera dès que le réseau revient.</small>';
      return;
    }
    noterPrise();
    if (navigator.vibrate) try { navigator.vibrate(14); } catch (x) { /* rien */ }
    if (tour % 2) tourner(tour + 1);   // la carte se remet à l'endroit
    clearTimeout(tFait); remettreBouton();
    suite.className = 'cv-suite'; void suite.offsetWidth;
    suite.className = 'cv-suite cv-mode';
    suite.innerHTML = guide();
    void cta.offsetWidth; cta.classList.add('cv-fait');   // l'onde autour du bouton : le toucher est pris
    tFait = setTimeout(function () { cta.classList.remove('cv-fait'); }, 900);
    try { suite.scrollIntoView({ block: 'nearest', behavior: CALME ? 'auto' : 'smooth' }); } catch (x) { /* rien */ }
    guetterRetour();
  }

  // Le retour de la personne : la page a quitté l'écran (ses contacts se sont ouverts), puis elle revient.
  // iPhone : la fiche s'ouvre par-dessus la page, qui ne quitte pas l'écran ; on se fie au focus perdu puis revenu et,
  // faute de signe, on passe au mot de la fin au bout d'un moment, sans fête (on n'affirme pas ce qu'on ne sait pas).
  function guetterRetour() {
    finAttente();
    if (DANS_UNE_APPLI || (!IOS && !ANDROID)) return;
    attente = { t: Date.now(), cache: 0, flou: 0 };
    if (IOS) tAttente = setTimeout(function () { if (attente && ouverte) bravo(false); }, 25000);
  }
  function finAttente() { attente = null; clearTimeout(tAttente); }
  function surVisibilite() {
    if (!attente) return;
    if (Date.now() - attente.t > 600000) { finAttente(); return; }   // revenu bien plus tard : ce n'est plus la suite du toucher
    if (document.hidden) { attente.cache = Date.now(); return; }
    if (attente.cache && Date.now() - attente.cache > 900) bravo(true);
  }
  function surFlou() { if (attente && IOS && !attente.flou) attente.flou = Date.now(); }
  function surFocus() { if (attente && IOS && attente.flou && Date.now() - attente.flou > 2500) bravo(true); }
  function bravo(sur) {
    finAttente();
    if (!ouverte) return;
    suite.className = 'cv-suite'; void suite.offsetWidth;
    suite.className = 'cv-suite cv-mode cv-ok';
    suite.innerHTML = '<b>' + (sur ? 'C\'est fait !' : 'C\'est fait ?') + '</b> Tapez « Diag » dans vos contacts : on est là.' +
      '<small><button type="button" class="cv-encore">Pas enregistré ? Recommencer</button></small>';
    if (!sur) return;
    if (navigator.vibrate) try { navigator.vibrate([12, 60, 22]); } catch (x) { /* rien */ }
    clearTimeout(tFait);
    $('svg', cta).outerHTML = IC.ok; $('span', cta).textContent = 'C\'est fait !';
    cta.classList.remove('cv-fait'); void cta.offsetWidth; cta.classList.add('cv-fait');
    tFait = setTimeout(remettreBouton, 3200);
    if (CALME) return;
    flotte.classList.remove('cv-part'); void flotte.offsetWidth; flotte.classList.add('cv-part');
    var r = cta.getBoundingClientRect();
    feter(r.left + r.width / 2, r.top + r.height / 2);
  }

  /* ---------- pour l'équipe : faire scanner la carte (18/12/2026) ---------- */
  // L'appareil photo d'un autre téléphone lit le QR code et propose tout de suite d'ajouter le contact : rien à télécharger.
  // C'est le seul chemin vraiment direct, sur iPhone comme sur Android ; il sert en face-à-face (démarchage, rendez-vous).
  function montrerQr() {
    if (scan) return;
    scan = document.createElement('div');
    scan.className = 'cv-scan';
    scan.setAttribute('role', 'dialog'); scan.setAttribute('aria-label', 'QR code de nos coordonnées');
    scan.innerHTML = '<img src="' + QR + '" alt="QR code des coordonnées de Diagproeco" width="340" height="340">' +
      '<p>À scanner avec l\'appareil photo<small>Nos coordonnées s\'enregistrent dans ses contacts, sans rien télécharger.</small></p>' +
      '<button type="button">Fermer</button>';
    scan.addEventListener('click', cacherQr);   // un toucher n'importe où referme
    boite.appendChild(scan);
    try { $('button', scan).focus({ preventScroll: true }); } catch (e) { /* rien */ }
  }
  function cacherQr() { if (scan && scan.parentNode) scan.parentNode.removeChild(scan); scan = null; }

  /* ---------- la fête : des petites maisons vertes ---------- */
  function maison(g, t) {
    g.beginPath();
    g.moveTo(0, -t * .64); g.lineTo(t * .66, -t * .06); g.lineTo(t * .46, -t * .06); g.lineTo(t * .46, t * .52);
    g.lineTo(-t * .46, t * .52); g.lineTo(-t * .46, -t * .06); g.lineTo(-t * .66, -t * .06);
    g.closePath(); g.fill();
  }
  function feter(x, y) {
    var c = $('.cv-fete', boite); if (!c || !c.getContext) return;
    var dpr = Math.min(window.devicePixelRatio || 1, 2), L = c.clientWidth, H = c.clientHeight;
    c.width = Math.round(L * dpr); c.height = Math.round(H * dpr);
    var g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    var couleurs = ['#aae61e', '#ffffff', '#d9f58c', '#84bb12'], P = [], i;
    for (i = 0; i < 54; i++) {
      var a = -Math.PI / 2 + (Math.random() - .5) * 2.1, v = 6 + Math.random() * 11;
      P.push({ x: x + (Math.random() - .5) * 120, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 2, r: Math.random() * 6.28, vr: (Math.random() - .5) * .28,
        t: 9 + Math.random() * 11, c: couleurs[i % couleurs.length], maison: i % 4 !== 0 });
    }
    var debut = performance.now(), avant = debut, DUREE = 2100;
    cancelAnimationFrame(fete);
    (function image(t) {
      var pas = Math.min(2.5, (t - avant) / 16.7) || 1, age = t - debut;
      avant = t;
      g.clearRect(0, 0, L, H);
      if (age >= DUREE) return;
      P.forEach(function (p) {
        p.vy += .34 * pas; p.vx *= Math.pow(.985, pas); p.x += p.vx * pas; p.y += p.vy * pas; p.r += p.vr * pas;
        g.save(); g.translate(p.x, p.y); g.rotate(p.r);
        g.globalAlpha = Math.max(0, Math.min(1, (DUREE - age) / 700));
        g.fillStyle = p.c;
        if (p.maison) maison(g, p.t); else { g.beginPath(); g.arc(0, 0, p.t * .3, 0, 6.3); g.fill(); }
        g.restore();
      });
      fete = requestAnimationFrame(image);
    })(debut);
  }

  /* ---------- pour l'équipe : envoyer la carte à quelqu'un (appareils activés, comme le bouton Partager) ---------- */
  function preparerFichier() {
    if (fichier || !window.File || !navigator.canShare) return;
    fetch(FICHE).then(function (r) { if (!r.ok) throw new Error('fiche'); return r.blob(); }).then(function (b) {
      fichier = new File([b], 'Diagproeco.vcf', { type: 'text/vcard' });
    }).catch(function () { /* pas de réseau : on enverra le lien */ });
  }
  function envoyerCarte() {
    var texte = 'Les coordonnées de Diagproeco, à enregistrer en un geste :';
    function dire(msg) { suite.className = 'cv-suite cv-mode'; suite.textContent = msg; }
    function copier() {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(texte + ' ' + LIEN_CARTE).then(function () { dire('Lien copié : collez-le dans un SMS ou un mail.'); }, function () { dire(LIEN_CARTE); });
      } else dire(LIEN_CARTE);
    }
    if (!navigator.share) { copier(); return; }
    var envoi = { title: 'Diagproeco', text: texte, url: LIEN_CARTE };
    // la fiche elle-même quand le téléphone sait l'envoyer (iPhone), sinon le lien qui ouvre la carte
    try { if (fichier && navigator.canShare({ files: [fichier] })) envoi = { files: [fichier], title: 'Diagproeco' }; } catch (e) { /* rien */ }
    navigator.share(envoi).catch(function (e) { if (!e || e.name !== 'AbortError') copier(); });
  }

  /* ---------- démarrage ---------- */
  var DANS_SITE = (function () { try { return window.self !== window.top; } catch (e) { return true; } })();
  majBandeau();
  if (DANS_SITE) return;   // dans le formulaire du site diagproeco.fr : pas de carte (les coordonnées sont déjà sur le site)

  // Un seul toucher (18/12/2026, appli 1.45) : sur un téléphone, toucher « Nos coordonnées » lance tout de suite la fiche,
  // sans 2e toucher sur le bouton vert ; la carte s'ouvre en même temps, avec le guide. Le téléphone demande toujours de
  // confirmer : ça, une page web ne peut pas l'enlever. Pas de lancement direct :
  // - si la fiche a déjà été prise sur ce téléphone (pas de 2e téléchargement : la carte s'ouvre, le bouton vert reste là) ;
  // - sur les appareils de l'équipe (ils ouvrent la carte pour la montrer, la faire scanner ou l'envoyer) ;
  // - sur un ordinateur, ni dans Facebook, Messenger… (qui ne savent pas enregistrer un contact).
  // Le lancement se fait dans le toucher lui-même : un navigateur peut bloquer un téléchargement lancé sans toucher, ou trop
  // tard après (Samsung Internet). C'est pour ça que le lien direct #carte, ouvert sans toucher, ne lance rien tout seul.
  function directPossible() { return (IOS || ANDROID) && !DANS_UNE_APPLI && !dejaPrise() && !equipe(); }
  $$('#cv-mini, .cv-lien').forEach(function (el) {
    el.addEventListener('click', function (e) {
      e.preventDefault();
      var direct = !ouverte && directPossible();
      ouvrir(false);
      if (direct && cta) cta.click();   // comme un toucher sur « Ajouter à mes contacts » : la fiche part, le guide s'affiche
    });
  });
  window.addEventListener('popstate', function () {
    if (location.hash === '#carte') { if (!ouverte) ouvrir(true); }
    else refermer();
  });
  if (location.hash === '#carte') ouvrir(true);   // lien direct vers la carte

  window.Carte = { ouvrir: function () { ouvrir(false); }, fermer: fermer };
})();
