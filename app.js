/* Diag Pro Eco - appli agences : interface */
(function () {
  'use strict';

  var CONFIG = {
    relais: 'https://script.google.com/macros/s/AKfycbzSHjyqH3vo98HWBVMfYyW6OCS05zVsBnXM26UWiuHmBoPC2pwgv_-ueGvBXWH4u96hsQ/exec',            // adresse du relais Google (Apps Script) qui envoie le mail
    cle: 'dpe-agences-2026',
    delaiDevis: 'dans la journée'
  };
  var VERSION = '1.44';
  var R = window.Regles;

  /* ---------- outils ---------- */
  function $(s, el) { return (el || document).querySelector(s); }
  function $$(s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var LS = {
    get: function (k, def) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : def; } catch (e) { return def; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* stockage plein ou bloqué */ } },
    del: function (k) { try { localStorage.removeItem(k); } catch (e) { /* rien */ } }
  };
  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  var form = $('#form');
  function val(name) { var el = form.elements[name]; return el ? String(el.value || '').trim() : ''; }
  function setVal(name, v) {
    var el = form.elements[name];
    if (!el) return;
    if (el.length !== undefined && el[0] && el[0].type === 'radio') {
      Array.prototype.forEach.call(el, function (r) { r.checked = r.value === v; });
    } else { el.value = v == null ? '' : v; }
  }

  var LIB = {
    projet: { vente: 'Vente', location: 'Location', renovation: 'Rénovation', audit: 'Audit énergétique réglementaire', autre: 'Autre' },
    type: { maison: 'Maison', mixte: 'Logement avec commerce', appartement: 'Appartement', immeuble: 'Immeuble collectif', local: 'Local commercial', bureau: 'Bureau', autre: 'Autre type de bien' },
    copro: { oui: 'En copropriété', non: 'Hors copropriété' },
    construction: { nsp: 'Ne sait pas', avant1949: 'Avant 1949', '1949_1997': 'De 1949 au 1er juillet 1997', apres1997: 'Après le 1er juillet 1997' },
    elec: { nsp: 'Ne sait pas', plus15: 'Plus de 15 ans', moins15: 'Moins de 15 ans', aucune: "Pas d'installation" },
    gaz: { nsp: 'Ne sait pas', plus15: 'Plus de 15 ans', moins15: 'Moins de 15 ans', aucun: 'Pas de gaz' },
    oui3: { oui: 'Oui', non: 'Non', nsp: 'Ne sait pas' },
    dispo: { asap: 'Dès que possible', semaine: 'Cette semaine', prochaine: 'La semaine prochaine', convenir: 'À convenir' },
    devis: { agence: 'Le demandeur', proprio: 'Le propriétaire' },
    qui: { entreprise: 'Entreprise', autre: 'Autre (particulier…)' },
    resultat: {
      amiante: { absence: "Pas d'amiante repéré", presence: 'Amiante repéré' },
      plomb: { absence: 'Pas de plomb au-dessus du seuil', presence: 'Plomb au-dessus du seuil' }
    }
  };
  function lib(groupe, v) { return (LIB[groupe] && LIB[groupe][v]) || ''; }

  var S = {
    step: 1,
    adresse: null,      // adresse choisie dans les suggestions
    existants: {},      // diagnostics existants indiqués dans la demande
    ctxEx: null,        // projet pour lequel la liste des existants a été construite
    coches: {},         // choix faits à la main dans la liste des diagnostics
    liste: [], autres: [], infos: [],
    vctx: 'vente', vexistants: { vente: {}, location: {} },
    envoi: false
  };
  var params = new URLSearchParams(location.search);
  var SOURCE = params.get('src') || 'direct';
  var TEST = params.get('test') === '1';

  /* ---------- réponses et conditions ---------- */
  function reponses() {
    return {
      projet: val('projet'), type: val('type'), copro: val('copro'), construction: val('construction'),
      elec: val('elec'), gaz: val('gaz'), dpeClasse: val('dpeClasse'), consuel: val('consuel')
    };
  }
  /* Électricité de moins de 15 ans : une attestation Consuel récente remplace le diagnostic
     (moins de 3 ans pour une vente, art. R134-50 du code de la construction ; moins de 6 ans pour une location, décret n° 2016-1105) */
  function ansConsuel(projet) { return projet === 'location' ? '6' : '3'; }
  function consuelVisible() { var b = $('[data-si=consuel]'); return !!b && !b.hidden; }

  function montrer(sel, oui) { $$(sel).forEach(function (el) { el.hidden = !oui; }); }

  // Audit réglementaire : maison ou logement avec commerce, toujours hors copropriété (un seul propriétaire)
  var TYPES_AUDIT = ['maison', 'mixte'];
  var modeAutre = false;   // le dernier écran est-il en ce moment celui de « Autre demande » (message + e-mail) ?
  function conditions() {
    majQui();
    var audit = val('projet') === 'audit';
    // Un type de bien qui n'existe pas pour ce projet est décoché (ex. « Appartement » choisi pour une vente, puis retour sur l'audit)
    var t = val('type');
    if (t && (audit ? TYPES_AUDIT.indexOf(t) === -1 : t === 'mixte')) setVal('type', '');
    montrer('[data-si=pas-audit]', !audit);
    montrer('[data-si=audit-bien]', audit);
    montrer('[data-si=copro]', false);   // copropriété : plus demandée, le Carrez est proposé dans la liste (01/12/2026)
    setVal('copro', val('type') === 'appartement' ? 'oui' : '');   // appartement : Carrez coché d'office ; autre bien : Carrez proposé selon le cas
    var r = reponses();
    var hab = !r.type || ['maison', 'appartement', 'immeuble', 'autre'].indexOf(r.type) !== -1;
    var autre = r.projet === 'autre';   // « Autre » : la personne écrit sa demande
    var libre = autre || r.projet === 'audit';   // « Autre » et « Audit » : pas de liste ni de questions sur les installations
    montrer('[data-si=autre]', autre);
    montrer('[data-si=liste]', !libre);
    montrer('[data-si=habitation]', hab && !libre);
    montrer('[data-si=pieces]', hab && !autre);
    montrer('[data-si=consuel]', hab && !libre && (r.projet === 'vente' || r.projet === 'location') && r.elec === 'moins15');
    if ($('#consuel-ans')) $('#consuel-ans').textContent = ansConsuel(r.projet);
    // piscine, complément d'adresse, mail du propriétaire, message… retirés le 01/12/2026 (appli allégée au maximum)
    if ($('#lead-recap')) $('#lead-recap').textContent = libre ? 'Vos disponibilités pour la visite.' : 'Vérifiez la liste, puis vos disponibilités.';
    var avecExistants = r.projet === 'vente' || r.projet === 'location';
    montrer('[data-si=recents]', avecExistants);
    montrer('#existants', val('recents') === 'oui' && avecExistants);
    montrer('[data-si=dpe-audit]', r.projet === 'audit');   // audit : juste « Un DPE a-t-il été fait ? », rien d'obligatoire
    // « Autre demande » (17/12/2026) : le dernier écran devient un simple formulaire : le message, l'adresse mail pour répondre,
    // et c'est envoyé. Rien d'autre : ni adresse du bien, ni « Vous êtes », ni nom, ni téléphone, ni « Se souvenir de moi ».
    montrer('[data-si=pas-autre]', !autre);
    if (autre !== modeAutre) {
      modeAutre = autre;
      if (autre) { $('#moi').hidden = true; $('#moi-champs').hidden = false; }   // le champ e-mail toujours à l'écran (déjà rempli si l'appareil est connu)
      else afficherMoi();                                                        // retour à une demande de devis : le bloc « connu » revient
    }
    if ($('#moi-champs')) $('#moi-champs').style.marginTop = autre ? '0' : '12px';
    if ($('#carte-coord')) $('#carte-coord').classList.toggle('seul', autre);
    var dernier = $('.step[data-step="' + DERNIERE + '"]');
    if (dernier) dernier.classList.toggle('libre', autre);   // message et e-mail dans un seul bloc, sans phrase d'introduction (voir le style)
    if ($('#lbl-email')) { $('#lbl-email').textContent = autre ? 'Votre adresse mail' : 'E-mail'; $('#lbl-email').classList.toggle('grand', autre); }
    if ($('#email')) $('#email').placeholder = autre ? 'Pour vous répondre' : '';
    if ($('#t5')) $('#t5').textContent = autre ? 'Votre demande' : 'Adresse et coordonnées';
    if ($('#lead5')) $('#lead5').textContent = autre ? 'Votre message, votre adresse mail, et c\'est envoyé.' : "Dernière étape : l'adresse du bien, puis où vous envoyer le devis.";
    if ($('#legal')) $('#legal').textContent = (autre ? 'Vos informations servent uniquement à répondre à votre demande.' : 'Vos informations servent uniquement à établir le devis et à organiser la visite.') +
      ' Elles sont envoyées à Diagproeco et ne sont ni revendues ni utilisées pour de la publicité.';
    var errMail = $('[data-err=email]');
    if (errMail) errMail.textContent = autre ? 'Indiquez une adresse mail valide : la réponse y sera envoyée.' : 'Indiquez une adresse mail valide : le devis y sera envoyé.';
    majProgression();
    majBons();   // coche verte du mail et du téléphone (aussi après une demande reprise ou un appareil déjà connu)
  }

  /* ---------- secteur ---------- */
  var EXCLUS_INSEE = ['69123', '69266', '69256', '69381', '69382', '69383', '69384', '69385', '69386', '69387', '69388', '69389'];
  var EXCLUS_CP = ['69001', '69002', '69003', '69004', '69005', '69006', '69007', '69008', '69009', '69100', '69120'];
  var DEPTS = ['01', '71', '39', '69'];
  function zone() {
    var cp = val('cp');
    var insee = S.adresse && S.adresse.citycode;
    if (!/^\d{5}$/.test(cp)) return { ok: true };
    if ((insee && EXCLUS_INSEE.indexOf(insee) !== -1) || EXCLUS_CP.indexOf(cp) !== -1) {
      return { ok: false, classe: 'bad', texte: "Nous n'intervenons pas à Lyon, Villeurbanne ni Vaulx-en-Velin. Merci de votre compréhension." };
    }
    if (DEPTS.indexOf(cp.slice(0, 2)) === -1) {
      return { ok: true, classe: 'warn', texte: "Ce bien est hors de notre secteur habituel (Ain, Saône-et-Loire, Jura, Beaujolais). Envoyez quand même la demande : nous vous disons vite si c'est possible." };
    }
    return { ok: true };
  }
  function majZone() {
    var z = zone(), n = $('#zone-note');
    if (z.texte) { n.className = 'note ' + z.classe; n.textContent = z.texte; n.hidden = false; }
    else n.hidden = true;
  }

  /* ---------- adresse qui se complète toute seule (Géoplateforme IGN, gratuite) ---------- */
  function initAdresse() {
    var input = $('#adresse'), liste = $('#ac-liste'), etat = $('#ac-etat');
    var minuteur = null, ctrl = null, items = [], actif = -1;

    input.addEventListener('input', function () {
      S.adresse = null;
      var q = input.value.trim();
      clearTimeout(minuteur);
      if (q.length < 3) { fermer(); return; }
      minuteur = setTimeout(function () { chercher(q); }, 220);
    });
    input.addEventListener('keydown', function (e) {
      if (liste.hidden) return;
      if (e.key === 'ArrowDown') { e.preventDefault(); bouger(1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); bouger(-1); }
      else if (e.key === 'Enter' && actif >= 0) { e.preventDefault(); choisir(items[actif]); }
      else if (e.key === 'Escape') { fermer(); }
    });
    input.addEventListener('blur', function () { setTimeout(fermer, 200); });

    function chercher(q) {
      if (ctrl) ctrl.abort();
      ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      // 20 résultats, puis ceux du secteur (Ain d'abord) remontés en tête
      var url = 'https://data.geopf.fr/geocodage/search?autocomplete=1&limit=20&lat=46.29&lon=5.16&q=' + encodeURIComponent(q);
      var BONUS = { '01': 0.2, '71': 0.1, '39': 0.1, '69': 0.08 };
      fetch(url, ctrl ? { signal: ctrl.signal } : {})
        .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
        .then(function (j) {
          items = (j.features || []).map(function (f, i) {
            var p = f.properties || {}, c = (f.geometry && f.geometry.coordinates) || [];
            var dep = String(p.context || '').split(',')[0].trim();
            return { label: p.label, name: p.name, postcode: p.postcode, city: p.city, citycode: p.citycode, context: p.context, type: p.type, lon: c[0], lat: c[1],
              rang: (typeof p.score === 'number' ? p.score : 1 - i / 40) + (BONUS[dep] || 0) };
          }).sort(function (a, b) { return b.rang - a.rang; }).slice(0, 6);
          afficher();
        })
        .catch(function (err) {
          if (err && err.name === 'AbortError') return;
          items = []; fermer();
          etat.textContent = "Suggestions indisponibles pour le moment : saisissez l'adresse à la main.";
        });
    }
    function afficher() {
      liste.innerHTML = ''; actif = -1;
      if (!items.length) { fermer(); etat.textContent = "Aucune adresse trouvée : vérifiez l'orthographe, ou saisissez-la à la main."; return; }
      items.forEach(function (it, i) {
        var li = document.createElement('li');
        li.id = 'ac-' + i;
        li.setAttribute('role', 'option');
        li.setAttribute('aria-selected', 'false');
        var region = it.context ? it.context.split(',').slice(1, 2).join('').trim() : '';
        li.innerHTML = '<b>' + esc(it.type === 'municipality' ? it.city : (it.name || it.label)) + '</b><span>' +
          esc([it.postcode, it.type === 'municipality' ? '' : it.city].filter(Boolean).join(' ') + (region ? ' · ' + region : '')) + '</span>';
        li.addEventListener('mousedown', function (e) { e.preventDefault(); choisir(it); });
        liste.appendChild(li);
      });
      liste.hidden = false;
      input.setAttribute('aria-expanded', 'true');
      etat.textContent = items.length + (items.length > 1 ? ' adresses proposées.' : ' adresse proposée.');
    }
    function bouger(d) {
      var lis = $$('li', liste);
      if (!lis.length) return;
      actif = (actif + d + lis.length) % lis.length;
      lis.forEach(function (li, i) { li.setAttribute('aria-selected', i === actif ? 'true' : 'false'); });
      input.setAttribute('aria-activedescendant', lis[actif].id);
      lis[actif].scrollIntoView({ block: 'nearest' });
    }
    function choisir(it) {
      S.adresse = it;
      var commune = it.type === 'municipality';
      input.value = commune ? '' : (it.name || it.label || '');
      setVal('cp', it.postcode || '');
      setVal('ville', it.city || '');
      fermer();
      etat.textContent = commune ? 'Commune choisie : ajoutez la rue et le numéro.' : 'Adresse choisie. Code postal et ville remplis.';
      if (commune) input.focus();
      $('[data-err=adresse]').hidden = true;
      majZone(); sauver();
    }
    function fermer() {
      liste.hidden = true;
      input.setAttribute('aria-expanded', 'false');
      input.removeAttribute('aria-activedescendant');
    }
    ['cp', 'ville'].forEach(function (n) {
      form.elements[n].addEventListener('input', function () { if (n === 'cp') S.adresse = S.adresse && S.adresse.postcode === val('cp') ? S.adresse : null; majZone(); });
    });
  }

  /* ---------- diagnostics existants (demande et onglet validité) ---------- */
  function construireExistants(conteneur, ctx, store, refFn, surChange) {
    conteneur.innerHTML = '';
    (R.CODES_VALIDITE[ctx] || []).forEach(function (code) {
      var e = store[code] || (store[code] = { on: false, date: '', resultat: '' });
      var id = conteneur.id + '-' + code;
      var resultat = '';
      if (code === 'amiante' || code === 'plomb') {
        resultat = '<fieldset class="ex-resq"><legend class="sr">Résultat du rapport</legend>' +
          ['absence', 'presence'].map(function (k) {
            return '<label class="pill"><input type="radio" name="' + id + '-res" value="' + k + '"' + (e.resultat === k ? ' checked' : '') + '><span>' + esc(LIB.resultat[code][k]) + '</span></label>';
          }).join('') + '</fieldset>';
      }
      var row = document.createElement('div');
      row.className = 'ex-row';
      row.innerHTML =
        '<label class="ck ex-tog"><input type="checkbox"' + (e.on ? ' checked' : '') + '><span class="box" aria-hidden="true"></span>' +
        '<span class="ex-nom">' + esc(R.nom(code, ctx, '')) + '</span></label>' +
        '<div class="ex-champs"' + (e.on ? '' : ' hidden') + '>' +
        '<label class="lbl" for="' + id + '-date">Date du rapport</label>' +
        '<input type="date" id="' + id + '-date" max="' + R.isoAujourdhui() + '" value="' + esc(e.date) + '">' +
        resultat + '<div class="ex-res" aria-live="polite"></div></div>';
      conteneur.appendChild(row);
      var cb = $('.ex-tog input', row), champs = $('.ex-champs', row), date = $('input[type=date]', row);
      function maj() { majResultat(row, code, ctx, e, refFn()); surChange(); }
      cb.addEventListener('change', function () { e.on = cb.checked; champs.hidden = !cb.checked; maj(); });
      date.addEventListener('change', function () { e.date = date.value; maj(); });
      date.addEventListener('input', function () { e.date = date.value; maj(); });
      $$('input[type=radio]', row).forEach(function (rd) { rd.addEventListener('change', function () { e.resultat = rd.value; maj(); }); });
      majResultat(row, code, ctx, e, refFn());
    });
  }
  function majResultat(row, code, ctx, e, ref) {
    var out = $('.ex-res', row);
    if (!e.on || !e.date) { out.className = 'ex-res'; out.innerHTML = ''; return; }
    var v = R.validite(code, ctx, e, ref);
    out.className = 'ex-res ' + v.etat;
    out.innerHTML = '<p class="ex-txt">' + esc(v.texte) + '</p>' +
      (v.detail ? '<p class="ex-det">' + esc(v.detail) + '</p>' : '') +
      (v.note ? '<p class="ex-note">' + esc(v.note) + '</p>' : '');
  }

  /* ---------- diagnostics déjà faits, écran 3 : de simples cases, sans date ni résultat (01/12/2026) ---------- */
  // DPE fait après le 1er juillet 2021, amiante fait après le 1er avril 2013, plomb sans plomb,
  // électricité et gaz de moins de 3 ans (6 ans pour une location, durée de validité en location).
  var EX_SIMPLES = ['dpe', 'amiante', 'plomb', 'elec', 'gaz'];
  function critereExistant(code, ctx) {
    var ans = ctx === 'location' ? 6 : 3;
    return {
      dpe: 'DPE fait après le 1er juillet 2021',
      amiante: 'Amiante fait après le 1er avril 2013',
      plomb: 'Plomb (CREP) : absence de plomb',
      elec: 'Électricité de moins de ' + ans + ' ans',
      gaz: 'Gaz de moins de ' + ans + ' ans'
    }[code] || '';
  }
  function construireExistantsSimples(conteneur, ctx, store, surChange) {
    conteneur.innerHTML = '';
    EX_SIMPLES.filter(function (code) { return (R.CODES_VALIDITE[ctx] || []).indexOf(code) !== -1; }).forEach(function (code) {
      var e = store[code] || (store[code] = { on: false, date: '', resultat: '' });
      e.simple = true;
      var row = document.createElement('div');
      row.className = 'ex-row';
      row.innerHTML = '<label class="ck ex-tog"><input type="checkbox"' + (e.on ? ' checked' : '') + '><span class="box" aria-hidden="true"></span>' +
        '<span class="ex-nom">' + esc(critereExistant(code, ctx)) + '</span></label>';
      conteneur.appendChild(row);
      var cb = $('input', row);
      cb.addEventListener('change', function () {
        e.on = cb.checked;
        e.date = cb.checked ? R.isoAujourdhui() : '';                      // pour que la liste le compte comme encore valable
        e.resultat = cb.checked && (code === 'amiante' || code === 'plomb') ? 'absence' : '';
        surChange();
      });
    });
  }

  /* ---------- liste des diagnostics à prévoir ---------- */
  var BADGES = { oblig: ['b-oblig', 'Obligatoire'], confirm: ['b-confirm', 'À confirmer'], cond: ['b-cond', 'Selon le cas'], valide: ['b-valide', 'Encore valable'] };
  function estCoche(it) { return Object.prototype.hasOwnProperty.call(S.coches, it.code) ? S.coches[it.code] : (it.statut === 'oblig' || it.statut === 'confirm'); }
  function rendreListe() {
    var r = reponses();
    var res = R.aPrevoir(r);
    if (consuelVisible()) {
      if (r.consuel === 'oui') {
        res.infos.push('Attestation Consuel de moins de ' + ansConsuel(r.projet) + ' ans : elle remplace le diagnostic électricité. Pensez à nous la transmettre.');
      } else {
        res.liste.push({ code: 'elec', nom: R.nom('elec', r.projet, r.copro), statut: 'confirm', raison: 'Installation de moins de 15 ans sans attestation Consuel récente : à vérifier' });
      }
    }
    S.liste = R.fusion(res.liste, S.existants, r.projet, R.aujourdhui());
    S.liste.forEach(function (it) {
      var e = S.existants[it.code];
      if (e && e.simple && e.on && it.statut === 'valide') it.validite = { etat: 'valable', texte: 'Déjà fait : ' + critereExistant(it.code, r.projet) };
    });
    S.infos = res.infos;
    var c = $('#aprevoir');
    c.innerHTML = '';
    S.liste.forEach(function (it) { c.appendChild(ligne(it)); });
    S.autres = (R.CATALOGUE[r.projet] || []).filter(function (code) {
      if ((code === 'audit' || code === 'audit_renov') && r.type !== 'maison') return false;   // audit : maison seulement
      return !S.liste.some(function (i) { return i.code === code; });
    }).map(function (code) { return { code: code, nom: R.nom(code, r.projet, r.copro), statut: 'ajout', raison: 'Ajouté par vous' }; });
    var ca = $('#autres');
    ca.innerHTML = '';
    S.autres.forEach(function (it) { ca.appendChild(ligne(it)); });
    $('#autres-bloc').hidden = !S.autres.length;
    $('#infos').innerHTML = res.infos.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('');
  }
  function ligne(it) {
    var lab = document.createElement('label');
    lab.className = 'ck dg';
    var b = BADGES[it.statut];
    var v = it.validite && it.validite.texte ? '<span class="dg-val ' + it.validite.etat + '">' + esc(it.validite.texte) + '</span>' : '';
    lab.innerHTML = '<input type="checkbox"' + (estCoche(it) ? ' checked' : '') + '><span class="box" aria-hidden="true"></span>' +
      '<span class="dg-tx"><span class="dg-nom">' + esc(it.nom) + (b ? ' <span class="badge ' + b[0] + '">' + b[1] + '</span>' : '') + '</span>' +
      '<span class="dg-raison">' + esc(it.raison) + '</span>' + v + '</span>';
    $('input', lab).addEventListener('change', function (ev) {
      S.coches[it.code] = ev.target.checked;
      if (ev.target.checked) $('[data-err=liste]').hidden = true;
      sauver();
    });
    return lab;
  }
  function diagnosticsCoches() { return S.liste.concat(S.autres).filter(estCoche); }

  /* ---------- étapes ---------- */
  // 5 écrans : l'adresse du bien et les coordonnées sont demandées à la fin, après le récapitulatif (demandé par Geoffrey le 01/12/2026)
  var TITRES = ['', 'Votre besoin', 'Le bien', 'Descriptif', 'Récapitulatif', 'Adresse et coordonnées'];
  var DERNIERE = TITRES.length - 1;
  // « Autre demande » : la personne écrit son message et c'est envoyé, rien d'autre (demandé par Geoffrey le 17/12/2026).
  // Deux écrans seulement : le choix, puis le dernier écran changé en formulaire : le message et l'adresse mail pour répondre.
  // Aucune question sur le bien, pas d'adresse du bien, ni nom ni téléphone.
  function estAutre() { return val('projet') === 'autre'; }
  function etapeApres(n) { return estAutre() ? DERNIERE : n + 1; }
  function etapeAvant(n) { return estAutre() ? 1 : n - 1; }
  function majProgression() {
    var n = S.step, autre = estAutre();
    var total = autre ? 2 : DERNIERE, rang = autre && n > 1 ? 2 : n;
    $('#prog-tit').textContent = autre && n > 1 ? 'Votre demande' : TITRES[n];
    $('#prog-num').textContent = 'Étape ' + rang + ' sur ' + total;
    $('#prog-fill').style.width = Math.round(rang * 100 / total) + '%';
    $('#progress').classList.toggle('sans', autre && n > 1);   // sur le formulaire de « Autre demande », pas de barre d'étapes : il n'y a que lui
  }
  // Le champ du message grandit avec le texte : on relit tout sans faire défiler dans le champ
  function ajusterMessage() {
    var t = $('#autreDemande');
    if (!t || !t.offsetParent) return;   // pas à l'écran
    t.style.height = 'auto';
    t.style.height = Math.min(t.scrollHeight + (t.offsetHeight - t.clientHeight), 560) + 'px';
  }
  function allerA(n, sansDefiler) {
    if (n > 1 && estAutre()) n = DERNIERE;   // « Autre demande » : jamais les écrans du bien, même en reprenant une ancienne demande
    S.step = n;
    $$('.step').forEach(function (s) { s.hidden = +s.getAttribute('data-step') !== n; });
    $('#btn-retour').hidden = n === 1;
    $('#btn-suivant').textContent = n === DERNIERE ? 'Envoyer la demande' : 'Continuer';
    if (n === 3) preparerExistants();
    if (n === 4) rendreListe();
    conditions();
    if (n === DERNIERE) ajusterMessage();
    if (!sansDefiler) {
      window.scrollTo(0, 0);
      var h = $('.step[data-step="' + n + '"] .h1');
      if (h) try { h.focus({ preventScroll: true }); } catch (e) { h.focus(); }
    }
    majCarte();
    sauver();
  }
  // Diagnostics déjà faits : l'audit réglementaire se fait pour une vente, on reprend la liste de la vente
  function ctxExistants(p) { return p === 'audit' ? 'vente' : p; }
  function preparerExistants() {
    var p = ctxExistants(val('projet'));
    if (S.ctxEx === p) return;
    S.ctxEx = p;
    if (p === 'vente' || p === 'location') construireExistantsSimples($('#ex-liste'), p, S.existants, sauver);
    else $('#ex-liste').innerHTML = '';
  }

  function effacerErreurs() { $$('[data-err]').forEach(function (p) { p.hidden = true; }); }
  function valider(n) {
    effacerErreurs();
    var err = [];
    if (n === 1 && !val('projet')) err.push('projet');
    if (n === 2) {
      if (!val('type')) err.push('type');
    }
    if (n === 3) {
      if (!val('construction')) err.push('construction');
      if (!val('surface')) err.push('surface');
      var blocPieces = $('[data-si=pieces]');
      if (blocPieces && !blocPieces.hidden && !val('pieces')) err.push('pieces');
      if (!val('dependances')) err.push('dependances');
      if (consuelVisible() && !val('consuel')) err.push('consuel');
      // installations et diagnostics récents : obligatoires quand la question est à l'écran (demandé le 01/12/2026)
      ['elec', 'gaz', 'recents'].forEach(function (k) {
        var el = form.elements[k], r0 = el && (el[0] || el);
        if (r0 && r0.closest && !r0.closest('[hidden]') && !val(k)) err.push(k);
      });
    }
    if (n === 4) {
      // récapitulatif : la liste, puis la visite
      if (['autre', 'audit'].indexOf(val('projet')) === -1 && !diagnosticsCoches().length) err.push('liste');
      if (val('devis') === 'proprio' && val('emailProprio') && !EMAIL_RE.test(val('emailProprio'))) err.push('emailProprio');
    }
    if (n === 5) {
      // dernier écran : l'adresse du bien, puis les coordonnées, juste avant Envoyer
      if (estAutre()) {
        // « Autre demande » : le message et l'adresse mail, rien d'autre
        if (!val('autreDemande')) err.push('autreDemande');
        if (!EMAIL_RE.test(val('email'))) err.push('email');
      } else {
        if (!val('adresse') || !/^\d{5}$/.test(val('cp')) || !val('ville')) err.push('adresse');
        if (!val('agence')) err.push('agence');
        if (!EMAIL_RE.test(val('email'))) err.push('email');
        if (val('tel').replace(/\D/g, '').length < 10) err.push('tel');
      }
    }
    err.forEach(function (k) { var p = $('[data-err="' + k + '"]'); if (p) p.hidden = false; });
    if (['agence', 'email', 'tel'].some(function (k) { return err.indexOf(k) !== -1; })) ouvrirMoi();
    var bloque = n === 5 && !estAutre() && !zone().ok;   // Lyon, Villeurbanne, Vaulx-en-Velin : pas d'envoi (« Autre demande » : pas d'adresse, donc pas de blocage)
    if (err.length || bloque) {
      var cible = err.length ? $('[data-err="' + err[0] + '"]') : $('#zone-note');
      var bloc = cible && (cible.closest('fieldset') || cible.closest('.field') || cible.closest('.q') || cible.closest('.card') || cible);
      if (bloc && bloc.scrollIntoView) bloc.scrollIntoView({ block: 'center', behavior: 'smooth' });
      return false;
    }
    return true;
  }
  function suivant() {
    if (S.step < DERNIERE) { if (valider(S.step)) allerA(etapeApres(S.step)); }
    else envoyer();
  }

  /* ---------- l'appli continue toute seule (demandé par Geoffrey le 01/12/2026) ---------- */
  // Comme au 1er écran : dès que toutes les questions à cocher de l'écran ont une réponse, on passe au suivant,
  // sans toucher « Continuer ». Pas au dernier écran (on écrit l'adresse et les coordonnées, puis « Envoyer »),
  // ni quand on a répondu « Oui » aux diagnostics récents (on laisse cocher la liste et mettre les dates).
  function questionsVisibles(n) {
    var etape = $('.step[data-step="' + n + '"]'), noms = [];
    if (!etape) return noms;
    $$('input[type=radio]', etape).forEach(function (r) {
      if (!r.name || r.closest('[hidden]') || noms.indexOf(r.name) !== -1) return;   // question masquée : on n'attend pas sa réponse
      noms.push(r.name);
    });
    return noms;
  }
  function etapeRepondue(n) {
    var noms = questionsVisibles(n);
    return noms.length > 0 && noms.every(function (k) { return !!val(k); });
  }
  var tAuto = null;
  function continuerTout(e) {
    if (!e || !e.isTrusted || !e.target || e.target.type !== 'radio') return;   // seulement quand la personne touche une réponse
    var n = S.step;
    if (n < 2 || n >= DERNIERE) return;                 // 1er écran : déjà géré plus haut ; dernier écran : « Envoyer »
    if (n === 3 && val('recents') === 'oui') return;
    if (!etapeRepondue(n)) return;
    clearTimeout(tAuto);
    tAuto = setTimeout(function () {                    // le temps de voir sa réponse cochée
      if (S.step !== n || !etapeRepondue(n) || (n === 3 && val('recents') === 'oui')) return;
      suivant();
    }, 350);
  }

  /* ---------- envoi ---------- */
  // Un texte libre ramené à une ligne de « max » caractères au plus, coupée entre deux mots
  function resumer(s, max) {
    s = String(s || '').replace(/\s+/g, ' ').trim();
    if (s.length <= max) return s;
    var c = s.slice(0, max - 1), i = c.lastIndexOf(' ');
    if (i > max * 0.6) c = c.slice(0, i);
    return c.replace(/[\s,;:.!?–-]+$/, '') + '…';
  }
  function construire() {
    var r = reponses();
    var a = S.adresse || {};
    var coches = diagnosticsCoches();
    var nonRetenus = S.liste.filter(function (it) { return !estCoche(it); });
    var existants = [];
    if (val('recents') === 'oui' && (r.projet === 'vente' || r.projet === 'location')) {
      var cx = ctxExistants(r.projet);
      (R.CODES_VALIDITE[cx] || []).forEach(function (code) {
        var e = S.existants[code];
        if (!e || !e.on || !e.date) return;
        if (e.simple) { existants.push({ nom: critereExistant(code, cx), date: '', resultat: '', validite: 'Déjà fait, encore valable' }); return; }
        var v = R.validite(code, cx, e, R.aujourdhui());
        existants.push({
          nom: R.nom(code, cx, r.copro), date: R.fmtIso(e.date),
          resultat: (LIB.resultat[code] && LIB.resultat[code][e.resultat]) || '', validite: v.texte || ''
        });
      });
    }
    var p = {
      v: 1, k: CONFIG.cle, hp: $('#site').value, test: TEST, src: SOURCE, appli: VERSION,
      envoyeLe: new Date().toISOString(),
      projet: lib('projet', r.projet), type: lib('type', r.type), copro: lib('copro', r.projet === 'audit' ? 'non' : r.copro),
      adresse: {
        ligne: val('adresse'), complement: val('complement'), cp: val('cp'), ville: val('ville'),
        insee: a.citycode || '', lat: a.lat || '', lon: a.lon || '', verifiee: !!S.adresse
      },
      construction: lib('construction', r.construction), pieces: val('pieces'), surface: val('surface'), dependances: val('dependances'),
      elec: lib('elec', r.elec) + (consuelVisible() && r.consuel ? ' – attestation Consuel de moins de ' + ansConsuel(r.projet) + ' ans : ' + lib('oui3', r.consuel) : ''),
      gaz: lib('gaz', r.gaz), piscine: lib('oui3', val('piscine')),
      dpeClasse: r.dpeClasse === 'nsp' ? 'Ne sait pas' : r.dpeClasse,
      diagnostics: r.projet === 'autre' ? [{ nom: val('autreDemande'), raison: '', statut: 'oblig' }]
        : r.projet === 'audit' ? [{ nom: 'Audit énergétique réglementaire', raison: 'DPE fait depuis le 1er juillet 2021 : ' + (lib('oui3', val('dpeFait')) || 'non indiqué'), statut: 'oblig' }]
        : coches.map(function (it) { return { nom: it.nom, raison: it.raison, statut: it.statut }; }),
      nonRetenus: (r.projet === 'autre' || r.projet === 'audit') ? [] : nonRetenus.map(function (it) { return { nom: it.nom, raison: it.raison, statut: it.statut }; }),
      existants: existants, infos: S.infos,
      agence: { nom: val('agence') + (val('qui') === 'autre' ? ' (particulier / autre)' : ''), qui: lib('qui', val('qui')), contact: val('contact'), email: val('email'), tel: val('tel') },
      visite: { proprietaire: val('proprio'), telProprietaire: val('telProprio'), cles: lib('oui3', val('cles')), dispo: lib('dispo', val('dispo')) },
      devisAuNom: lib('devis', val('devis')), emailProprietaire: val('devis') === 'proprio' ? val('emailProprio') : '',
      message: val('message')
    };
    if (r.projet === 'autre') {
      // « Autre demande » (17/12/2026) : seulement le texte libre et les coordonnées. Rien sur le bien : ni adresse, ni réponses
      // restées d'une demande de devis commencée puis abandonnée.
      // Le relais ne garde que 80 caractères par ligne de sa liste : le début du texte y va (comme avant), et si le texte est
      // plus long ou sur plusieurs lignes, il part en entier dans « message » (rubrique « Message » du mail reçu).
      var demande = val('autreDemande'), court = resumer(demande, 80);
      p.type = ''; p.copro = '';
      p.adresse = { ligne: '', complement: '', cp: '', ville: '', insee: '', lat: '', lon: '', verifiee: true };   // pas d'adresse : rien à signaler « saisi à la main »
      p.construction = ''; p.pieces = ''; p.surface = ''; p.dependances = ''; p.elec = ''; p.gaz = ''; p.piscine = ''; p.dpeClasse = '';
      p.diagnostics = [{ nom: court, raison: '', statut: 'oblig' }];
      p.nonRetenus = []; p.existants = []; p.infos = [];
      p.visite.dispo = '';
      p.message = court === demande ? '' : demande;
      // Coordonnées : seulement l'adresse mail écrite à l'écran. Le nom et le téléphone gardés sur l'appareil (« Se souvenir de moi »)
      // ne sont joints que si c'est bien la même adresse mail : sinon c'est peut-être quelqu'un d'autre sur le même appareil.
      var memo = LS.get('dpe_agence', null);
      var connu = !!(memo && memo.email && String(memo.email).trim().toLowerCase() === val('email').toLowerCase());
      p.agence = { nom: connu ? String(memo.agence || '').trim() + (memo.qui === 'autre' ? ' (particulier / autre)' : '') : '', qui: connu ? lib('qui', memo.qui) : '',
        contact: connu ? String(memo.contact || '').trim() : '', email: val('email'), tel: connu ? String(memo.tel || '').trim() : '' };
    }
    return p;
  }

  function poster(p) {
    if (!/^https:\/\//.test(CONFIG.relais)) return Promise.reject(new Error('relais'));
    var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var t = setTimeout(function () { if (ctrl) ctrl.abort(); }, 30000);
    return fetch(CONFIG.relais, { method: 'POST', body: JSON.stringify(p), redirect: 'follow', signal: ctrl ? ctrl.signal : undefined })
      .then(function (r) { clearTimeout(t); return r.json(); }, function (e) { clearTimeout(t); e.reseau = true; throw e; });
  }

  function envoyer() {
    if (S.envoi) return;
    if (!valider(4)) { allerA(4); valider(4); return; }   // la liste ou la visite ne va pas : retour au récapitulatif
    if (!valider(5)) return;
    // Adresse mail qui ressemble à une faute de frappe (18/12/2026) : on la montre une fois avant d'envoyer.
    // Si la personne retouche « Envoyer la demande » sans corriger, la demande part comme elle l'a écrite.
    var mailEcrit = val('email').toLowerCase(), mailPropose = propositionMail(val('email'));
    if (mailPropose && mailVu !== mailEcrit) {
      mailVu = mailEcrit;
      ouvrirMoi();                              // appareil déjà connu : les champs reviennent à l'écran
      montrerOups(mailPropose, true);
      var oups = $('#mail-oups');
      if (oups && oups.scrollIntoView) oups.scrollIntoView({ block: 'center', behavior: 'smooth' });
      return;
    }
    var p = construire();
    p.id = 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    if (!estAutre()) memoriserAgence();   // « Autre demande » : pas de case « Se souvenir de moi », donc rien n'est gardé ni effacé sur l'appareil
    S.envoi = true;
    var btn = $('#btn-suivant');
    btn.disabled = true; btn.textContent = 'Envoi en cours…';
    $('#envoi-erreur').hidden = true;
    poster(p).then(function (rep) {
      if (rep && rep.ok) { ajouterHistorique(p, rep.ref, 'Envoyée'); effacerBrouillon(); succes(p, false, rep.accuse === true); }
      else erreurEnvoi(rep && rep.erreur);
    }).catch(function (e) {
      if (e && (e.reseau || e.name === 'AbortError')) {
        mettreEnAttente(p); ajouterHistorique(p, '', 'En attente'); effacerBrouillon(); succes(p, true);
      } else erreurEnvoi('serveur');
    }).then(function () {
      S.envoi = false; btn.disabled = false; btn.textContent = 'Envoyer la demande';
    });
  }
  function erreurEnvoi(code) {
    var msg = {
      email: "L'adresse mail a été refusée : vérifiez-la.",
      limite: "Beaucoup de demandes sont parties de cette adresse en une heure. Appelez-nous au 06 51 13 87 82, on s'en occupe."
    }[code] || "La demande n'a pas pu partir. Réessayez dans un instant, ou appelez-nous au 06 51 13 87 82.";
    var n = $('#envoi-erreur');
    n.textContent = msg; n.hidden = false;
    n.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }

  function mettreEnAttente(p) { var q = LS.get('dpe_attente', []); q.push(p); LS.set('dpe_attente', q); majBandeauAttente(); }
  function viderAttente() {
    var q = LS.get('dpe_attente', []);
    if (!q.length || (navigator.onLine === false)) { majBandeauAttente(); return; }
    var p = q[0];
    poster(p).then(function (rep) {
      if (rep && (rep.ok || rep.erreur === 'email' || rep.erreur === 'cle')) {
        q = LS.get('dpe_attente', []).filter(function (x) { return x.id !== p.id; });
        LS.set('dpe_attente', q);
        if (rep.ok) majHistorique(p.id, rep.ref, 'Envoyée');
        majBandeauAttente();
        if (q.length) setTimeout(viderAttente, 1500);
      }
    }).catch(function () { majBandeauAttente(); });
  }
  function majBandeauAttente() {
    var n = LS.get('dpe_attente', []).length, b = $('#bandeau-attente');
    b.hidden = !n;
    b.textContent = n ? (n > 1 ? n + ' demandes attendent' : '1 demande attend') + " le réseau : elle partira toute seule dès qu'il revient." : '';
  }

  /* ---------- historique (sur cet appareil) ---------- */
  function ajouterHistorique(p, ref, statut) {
    var h = LS.get('dpe_historique', []);
    var quoi = [p.adresse.ligne, p.adresse.ville].filter(Boolean).join(', ');
    if (!quoi && p.projet === LIB.projet.autre && p.diagnostics[0]) quoi = p.diagnostics[0].nom;   // « Autre demande » : pas d'adresse, le début du message
    h.unshift({ id: p.id, ref: ref || '', date: new Date().toISOString(), adresse: quoi, projet: p.projet, statut: statut });
    LS.set('dpe_historique', h.slice(0, 15));
    rendreHistorique();
  }
  function majHistorique(id, ref, statut) {
    var h = LS.get('dpe_historique', []);
    h.forEach(function (x) { if (x.id === id) { x.ref = ref || x.ref; x.statut = statut; } });
    LS.set('dpe_historique', h);
    rendreHistorique();
  }
  function rendreHistorique() {
    var h = LS.get('dpe_historique', []);
    $('#historique').hidden = !h.length;
    $('#hist-liste').innerHTML = h.map(function (x) {
      var d = new Date(x.date);
      return '<li><span>' + esc([x.projet, x.adresse].filter(Boolean).join(' · ')) + '</span><span>' + esc(d.toLocaleDateString('fr-FR') + ' · ' + x.statut) + '</span></li>';
    }).join('');
  }

  /* ---------- écran de fin ---------- */
  function succes(p, attente, accuse) {
    form.hidden = true; $('#progress').hidden = true; $('#bar').hidden = true;
    $('#succes').hidden = false;
    $('#succes-titre').textContent = attente ? 'Demande enregistrée' : 'Demande envoyée';
    var mail = p.agence && p.agence.email ? '<b>' + esc(p.agence.email) + '</b>' : 'votre adresse';
    var libre = p.projet === LIB.projet.autre && !p.type;   // « Autre demande » : un message libre, pas un devis (17/12/2026)
    $('#succes-texte').innerHTML = attente
      ? "Pas de réseau pour le moment : la demande partira toute seule dès qu'il revient, à la prochaine ouverture de l'appli. " +
        'Vous recevrez alors un mail de confirmation à ' + mail + '.'
      : (libre ? 'Diagproeco vous répond <b>' : 'Diagproeco vous envoie le devis <b>') + esc(CONFIG.delaiDevis) + '</b>.' +
        (accuse ? '<br>Un mail de confirmation vient de partir à ' + mail + '.' : '');
    $('#recap').innerHTML = libre
      ? '<p><b>Votre demande</b></p><p style="margin:0;white-space:pre-wrap;overflow-wrap:anywhere">' +
        esc(p.message || (p.diagnostics[0] && p.diagnostics[0].nom) || '') + '</p>'
      : '<p><b>' + esc(p.projet + ' · ' + p.type) + '</b></p>' +
        '<p>' + esc([p.adresse.ligne, p.adresse.complement, p.adresse.cp + ' ' + p.adresse.ville].filter(Boolean).join(', ')) + '</p>' +
        '<ul>' + p.diagnostics.map(function (d) { return '<li>' + esc(d.nom) + '</li>'; }).join('') + '</ul>';
    majCarte();
    window.scrollTo(0, 0);
    try { $('#succes-titre').focus({ preventScroll: true }); } catch (e) { /* rien */ }
  }
  function nouvelle() {
    var garder = {};
    ['qui', 'agence', 'contact', 'email', 'tel'].forEach(function (k) { garder[k] = val(k); });
    form.reset();
    Object.keys(garder).forEach(function (k) { setVal(k, garder[k]); });
    $('#memo').checked = true;
    S.adresse = null; S.existants = {}; S.ctxEx = null; S.coches = {};
    $('#zone-note').hidden = true;
    $('#ac-etat').textContent = "Commencez à taper : les adresses s'affichent.";
    $('#succes').hidden = true; form.hidden = false; $('#progress').hidden = false; $('#bar').hidden = false;
    majQui(); afficherMoi();
    allerA(1);
  }

  /* ---------- agence mémorisée ---------- */
  function memoriserAgence() {
    if ($('#memo').checked) LS.set('dpe_agence', { qui: val('qui'), agence: val('agence'), contact: val('contact'), email: val('email'), tel: val('tel') });
    else LS.del('dpe_agence');
  }
  function chargerAgence() {
    var a = LS.get('dpe_agence', null);
    if (a) ['qui', 'agence', 'contact', 'email', 'tel'].forEach(function (k) { setVal(k, a[k] || ''); });
    majQui();
    afficherMoi();
  }
  function afficherMoi() {
    var a = LS.get('dpe_agence', null);
    if (a && a.email && a.agence) {
      $('#moi-texte').innerHTML = '<b>' + esc(a.agence) + '</b><br>' + esc([a.contact, a.email, a.tel].filter(Boolean).join(' · '));
      $('#moi').hidden = false; $('#moi-champs').hidden = true;
    } else { $('#moi').hidden = true; $('#moi-champs').hidden = false; }
  }
  function majQui() {
    var autre = val('qui') === 'autre';
    $('#lbl-nom').textContent = val('qui') === 'entreprise' ? "Nom de l'entreprise" : (autre ? 'Votre nom' : 'Nom');
    if ($('#bloc-contact')) $('#bloc-contact').hidden = autre;   // « Votre nom (facultatif) » retiré le 01/12/2026
    // Le téléphone propose le nom qu'il connaît : celui de la personne par défaut, celui de la société si « Une entreprise » est choisi (18/12/2026)
    $('#agence').setAttribute('autocomplete', val('qui') === 'entreprise' ? 'organization' : 'name');
  }
  function ouvrirMoi() { $('#moi').hidden = true; $('#moi-champs').hidden = false; }

  /* ---------- coordonnées : le moins possible à taper (18/12/2026) ---------- */
  // Une page web n'a pas le droit de lire le nom, le mail ni le numéro du téléphone : c'est le téléphone qui les propose
  // au-dessus du clavier s'il les connaît (champs nommés « name », « email », « tel » dans index.html). Ici, l'aide pour le reste :
  // - les fins d'adresse mail les plus courantes, à toucher (@gmail.com, @orange.fr…) ;
  // - « Vouliez-vous dire… ? » quand la fin de l'adresse ressemble à une faute de frappe : un devis envoyé à une mauvaise adresse est perdu ;
  // - le téléphone mis en forme quand on quitte le champ (06 12 34 56 78), jamais pendant la frappe ;
  // - une coche verte quand le mail et le téléphone sont bons ;
  // - la touche Entrée du clavier passe au champ vide suivant, au lieu d'envoyer une demande à moitié remplie.
  var FINS_MAIL = ['gmail.com', 'orange.fr', 'hotmail.fr', 'yahoo.fr', 'outlook.fr', 'free.fr', 'wanadoo.fr', 'hotmail.com', 'icloud.com', 'laposte.net', 'sfr.fr', 'live.fr', 'outlook.com', 'yahoo.com', 'bbox.fr', 'neuf.fr'];
  var FINS_CONNUES = FINS_MAIL.concat(['msn.com', 'me.com', 'mac.com', 'aol.com', 'aol.fr', 'ymail.com', 'mail.com', 'email.com', 'gmx.fr', 'gmx.com',
    'proton.me', 'pm.me', 'protonmail.com', 'live.com', 'googlemail.com', 'numericable.fr', 'club-internet.fr', 'aliceadsl.fr', 'cegetel.net', 'nordnet.fr',
    'yahoo.co.uk', 'hotmail.co.uk', 'hotmail.be', 'hotmail.it', 'hotmail.es', 'hotmail.de', 'live.be', 'skynet.be', 'bluewin.ch', 'yahoo.es', 'yahoo.it', 'yahoo.de']);
  var FAUTES_MAIL = { 'gmail.fr': 'gmail.com', 'gmail.co': 'gmail.com', 'gmail.cm': 'gmail.com', 'gmail.om': 'gmail.com', 'laposte.fr': 'laposte.net', 'laposte.com': 'laposte.net',
    'wanadoo.com': 'wanadoo.fr', 'icloud.fr': 'icloud.com', 'hotmail.co': 'hotmail.com', 'outlook.co': 'outlook.com', 'yahoo.co': 'yahoo.com' };
  var FINS_RATEES = { con: 'com', cm: 'com', om: 'com', cim: 'com', vom: 'com', xom: 'com', comm: 'com', coml: 'com', fe: 'fr', ft: 'fr', rf: 'fr', frr: 'fr', ff: 'fr', dr: 'fr' };
  // Nombre de fautes de frappe entre deux mots (lettre en trop, en moins, changée, ou deux lettres inversées)
  function ecart(a, b) {
    var i, j, d = [];
    for (i = 0; i <= a.length; i++) { d[i] = [i]; }
    for (j = 1; j <= b.length; j++) { d[0][j] = j; }
    for (i = 1; i <= a.length; i++) {
      for (j = 1; j <= b.length; j++) {
        var c = a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1;
        d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
        if (i > 1 && j > 1 && a.charAt(i - 1) === b.charAt(j - 2) && a.charAt(i - 2) === b.charAt(j - 1)) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      }
    }
    return d[a.length][b.length];
  }
  // L'adresse corrigée à proposer, ou '' si l'adresse a l'air bonne (ou si elle n'est pas finie)
  function propositionMail(v) {
    v = String(v || '').trim();
    if (!EMAIL_RE.test(v)) return '';
    var at = v.lastIndexOf('@'), avant = v.slice(0, at), fin = v.slice(at + 1).toLowerCase();
    if (FINS_CONNUES.indexOf(fin) !== -1) return '';
    if (FAUTES_MAIL[fin]) return avant + '@' + FAUTES_MAIL[fin];
    var pt = fin.lastIndexOf('.'), nom = fin.slice(0, pt), ext = fin.slice(pt + 1), trouve = '';
    if (FINS_RATEES[ext] && FINS_CONNUES.indexOf(nom + '.' + FINS_RATEES[ext]) !== -1) return avant + '@' + nom + '.' + FINS_RATEES[ext];   // orange.fe, gmail.con
    if (nom.length < 3) return '';
    FINS_MAIL.some(function (f) {                                                // gmial.com, hotmal.fr, outlok.fr, yaho.fr…
      var p = f.lastIndexOf('.'), n = f.slice(0, p);
      if (f.slice(p + 1) !== ext || n.charAt(0) !== nom.charAt(0) || n.length <= 3) return false;
      if (ecart(nom, n) > (n.length <= 4 ? 1 : 2)) return false;
      // nom court (free, live…) : seulement une lettre en trop, en moins, ou deux lettres inversées ; une lettre changée,
      // c'est souvent un vrai nom de site (fred.fr, line.fr) : on ne propose rien
      if (n.length <= 4 && nom.length === n.length && nom.split('').sort().join('') !== n.split('').sort().join('')) return false;
      trouve = f; return true;
    });
    return trouve ? avant + '@' + trouve : '';
  }
  var mailVu = '';   // adresse pour laquelle « Vouliez-vous dire… ? » a déjà arrêté l'envoi une fois : la 2e fois, elle part telle quelle
  function montrerOups(prop, avantEnvoi) {
    var n = $('#mail-oups'); if (!n) return;
    if (!prop) { n.hidden = true; n.innerHTML = ''; return; }
    n.innerHTML = 'Vouliez-vous dire <b>' + esc(prop) + '</b> ? <button type="button" data-mail="' + esc(prop) + '">Corriger</button>' +
      (avantEnvoi ? '<small>Sinon, touchez de nouveau « Envoyer la demande ».</small>' : '');
    n.hidden = false;
  }
  function finsProposees(v) {
    v = String(v || '').trim();
    var at = v.indexOf('@');
    if (at === -1) return v.length >= 2 && !/\s/.test(v) ? FINS_MAIL.slice(0, 10) : [];
    if (at === 0 || v.indexOf('@', at + 1) !== -1) return [];
    var debut = v.slice(at + 1).toLowerCase();
    if (FINS_CONNUES.indexOf(debut) !== -1) return [];
    return FINS_MAIL.filter(function (f) { return f.indexOf(debut) === 0; }).slice(0, 10);
  }
  function majFinsMail() {
    var c = $('#mail-aide'), champ = $('#email'); if (!c || !champ) return;
    var fins = document.activeElement === champ ? finsProposees(champ.value) : [];
    c.hidden = !fins.length;
    c.innerHTML = fins.map(function (f) { return '<button type="button" tabindex="-1" data-fin="' + esc(f) + '">@' + esc(f) + '</button>'; }).join('');
  }
  function formaterTel(v) {
    var brut = String(v || '').trim(), s = brut.replace(/[^\d+]/g, '');
    if (/^(\+33|0033)/.test(s)) s = '0' + s.replace(/^(\+33|0033)0?/, '');   // +33 6 12… donné par le téléphone : écrit 06 12…
    else if (s.charAt(0) === '+') return brut;                               // numéro d'un autre pays : laissé comme il est
    s = s.replace(/\+/g, '');
    return s.replace(/(\d{2})(?=\d)/g, '$1 ');
  }
  function telBon(v) { return String(v || '').replace(/\D/g, '').length >= 10; }
  function majBons() {
    var m = $('#email'), t = $('#tel');
    if (m) m.classList.toggle('bon', EMAIL_RE.test(m.value.trim()) && !propositionMail(m.value));
    if (t) t.classList.toggle('bon', telBon(t.value));
  }
  function initCoordonnees() {
    var mail = $('#email'), tel = $('#tel'), aide = $('#mail-aide'), oups = $('#mail-oups');
    if (!mail || !tel) return;
    mail.addEventListener('focus', majFinsMail);
    mail.addEventListener('input', function () { montrerOups(''); majFinsMail(); majBons(); });
    mail.addEventListener('blur', function () {
      setTimeout(majFinsMail, 150);                       // le temps qu'un toucher sur une fin de mail soit pris
      mail.value = mail.value.trim();
      montrerOups(propositionMail(mail.value), false);
      majBons();
    });
    if (aide) {
      aide.addEventListener('mousedown', function (e) { e.preventDefault(); });   // le clavier reste ouvert quand on touche une fin de mail
      aide.addEventListener('click', function (e) {
        var b = e.target && e.target.closest ? e.target.closest('button[data-fin]') : null;
        if (!b) return;
        var v = mail.value.trim(), at = v.indexOf('@');
        mail.value = (at === -1 ? v : v.slice(0, at)) + '@' + b.getAttribute('data-fin');
        $('[data-err=email]').hidden = true;
        montrerOups(''); majBons(); sauver();
        aide.hidden = true; aide.innerHTML = '';
        if (tel.offsetParent !== null && !tel.value.trim()) tel.focus(); else mail.blur();   // la suite : le téléphone, s'il reste à remplir
      });
    }
    if (oups) oups.addEventListener('click', function (e) {
      var b = e.target && e.target.closest ? e.target.closest('button[data-mail]') : null;
      if (!b) return;
      mail.value = b.getAttribute('data-mail');
      $('[data-err=email]').hidden = true;
      montrerOups(''); majBons(); sauver();
    });
    tel.addEventListener('input', majBons);
    tel.addEventListener('blur', function () { var f = formaterTel(tel.value); if (f !== tel.value) { tel.value = f; sauver(); } majBons(); });
    tel.addEventListener('change', function () { var f = formaterTel(tel.value); if (f !== tel.value && document.activeElement !== tel) tel.value = f; majBons(); });
    // Entrée : au champ vide suivant du dernier écran ; plus rien à remplir : le clavier se ferme, « Envoyer la demande » est sous le pouce
    form.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' || e.defaultPrevented || e.isComposing) return;
      var c = e.target;
      if (!c || c.tagName !== 'INPUT' || ['text', 'email', 'tel'].indexOf(c.type) === -1) return;   // pas le message libre : Entrée y va à la ligne
      e.preventDefault();
      var champs = ['adresse', 'cp', 'ville', 'agence', 'email', 'tel'].map(function (n) { return form.elements[n]; })
        .filter(function (el) { return el && el.offsetParent !== null; });
      var vide = null;
      for (var i = champs.indexOf(c) + 1; i < champs.length; i++) { if (!champs[i].value.trim()) { vide = champs[i]; break; } }
      if (vide) vide.focus(); else c.blur();
    });
    majBons();
  }

  /* ---------- brouillon ---------- */
  var tSauve = null;
  function champsBrouillon() {
    var o = {};
    $$('input, textarea', form).forEach(function (el) {
      if (!el.name || el.name === 'site') return;   // tout est gardé (coordonnées de l'agence comprises), sauf le piège à robots
      if (el.type === 'radio') { if (el.checked) o[el.name] = el.value; }
      else if (el.type !== 'checkbox') o[el.name] = el.value;
    });
    return o;
  }
  function sauverMaintenant() {
    clearTimeout(tSauve);
    var c = champsBrouillon();
    if (!c.projet && !c.adresse) return;
    LS.set('dpe_brouillon', { t: Date.now(), champs: c, existants: S.existants, coches: S.coches, adresse: S.adresse, step: S.step });
  }
  function sauver() {
    clearTimeout(tSauve);
    tSauve = setTimeout(sauverMaintenant, 300);
  }
  function effacerBrouillon() { clearTimeout(tSauve); LS.del('dpe_brouillon'); }
  function proposerBrouillon() {
    var b = LS.get('dpe_brouillon', null);
    if (!b || !b.champs || Date.now() - b.t > 7 * 86400000) { effacerBrouillon(); return; }
    var quoi = [lib('projet', b.champs.projet), [b.champs.adresse, b.champs.ville].filter(Boolean).join(', ')].filter(Boolean).join(' · ');
    $('#brouillon-texte').textContent = 'Une demande était en cours' + (quoi ? ' : ' + quoi : '') + '.';
    $('#bandeau-brouillon').hidden = false;
    $('#brouillon-oui').onclick = function () {
      Object.keys(b.champs).forEach(function (k) { setVal(k, b.champs[k]); });
      S.existants = b.existants || {}; S.coches = b.coches || {}; S.adresse = b.adresse || null; S.ctxEx = null;
      $('#bandeau-brouillon').hidden = true;
      majZone();
      allerA(Math.min(Math.max(+b.step || 1, 1), DERNIERE));
    };
    $('#brouillon-non').onclick = function () { effacerBrouillon(); $('#bandeau-brouillon').hidden = true; };
  }

  /* ---------- onglets ---------- */
  function onglet(nom) {
    var devis = nom !== 'validite';
    $('#tab-devis').setAttribute('aria-selected', devis ? 'true' : 'false');
    $('#tab-validite').setAttribute('aria-selected', devis ? 'false' : 'true');
    $('#vue-devis').hidden = !devis;
    $('#vue-validite').hidden = devis;
    $('#bar').hidden = !devis || !$('#succes').hidden;
    try { history.replaceState(null, '', location.pathname + location.search + (devis ? '' : '#validite')); } catch (e) { /* rien */ }
    majCarte();
    window.scrollTo(0, 0);
  }

  /* ---------- onglet validité ---------- */
  function refValidite() { return R.parseDate($('#v-signature').value) || R.aujourdhui(); }
  function construireValidite() {
    construireExistants($('#v-liste'), S.vctx, S.vexistants[S.vctx], refValidite, majBoutonValidite);
    majBoutonValidite();
  }
  function aRefaire() {
    var store = S.vexistants[S.vctx], ref = refValidite();
    return Object.keys(store).filter(function (code) {
      var e = store[code];
      return e.on && e.date && R.validite(code, S.vctx, e, ref).etat === 'perime';
    });
  }
  function majBoutonValidite() {
    var n = aRefaire().length, b = $('#v-devis');
    b.hidden = !n;
    b.textContent = n > 1 ? 'Demander un devis pour les ' + n + ' diagnostics à refaire' : 'Demander un devis pour le diagnostic à refaire';
  }
  function initValidite() {
    $$('input[name=vctx]').forEach(function (rd) {
      rd.addEventListener('change', function () { S.vctx = rd.value; construireValidite(); });
    });
    $('#v-signature').addEventListener('change', construireValidite);
    $('#v-devis').addEventListener('click', function () {
      var copie = JSON.parse(JSON.stringify(S.vexistants[S.vctx]));
      setVal('projet', S.vctx);
      setVal('recents', 'oui');
      S.existants = copie; S.ctxEx = null; S.coches = {};
      onglet('devis');
      if (!$('#succes').hidden) { $('#succes').hidden = true; form.hidden = false; $('#progress').hidden = false; $('#bar').hidden = false; }
      allerA(2);
    });
    $('#sources-date').textContent = 'Règles vérifiées le ' + R.VERIFIE_LE + ' sur les sites officiels. Le diagnostiqueur confirme toujours la liste dans le devis.';
    $('#sources').innerHTML = R.SOURCES.map(function (s) {
      return '<li><a href="' + esc(s.url) + '" target="_blank" rel="noopener">' + esc(s.titre) + '</a></li>';
    }).join('');
    construireValidite();
  }

  /* ---------- rien à installer : l'appli s'utilise en ligne (demandé le 12/12/2026) ---------- */
  // Plus de bandeau ni de bouton « Installer » : on ouvre le lien et on fait sa demande.
  // La proposition d'installation que Chrome affiche tout seul sur Android est bloquée aussi.
  // Ceux qui avaient déjà installé l'appli gardent leur icône : elle marche toujours.
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); });
  var IOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var ANDROID = /android/i.test(navigator.userAgent);

  /* ---------- partager l'appli avec un collègue ---------- */
  var LIEN_APPLI = 'https://diagproeco.github.io/agences/';   // le lien partagé ouvre directement l'appli en ligne
  var TEXTE_PARTAGE = "Pour un devis de diagnostics dans la journée, demande en ligne en 1 minute :";   // 14/12/2026 : les mêmes mots que le SMS d'appel manqué
  var tToast = null;
  function toast(msg) {
    var t = $('#toast'); if (!t) return;
    t.textContent = msg; t.hidden = false;
    clearTimeout(tToast); tToast = setTimeout(function () { t.hidden = true; }, 3500);
  }
  function montrerLien() {
    var i = $('#partage-lien'); if (!i) return;
    i.hidden = false; i.focus(); i.select();
    toast('Copiez le lien affiché sous le bouton.');
  }
  function copierLien() {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(TEXTE_PARTAGE + ' ' + LIEN_APPLI)
        .then(function () { toast('Copié : collez-le dans un mail ou un message.'); }, montrerLien);
    } else montrerLien();
  }
  function partager() {
    // Téléphone : la fenêtre de partage (SMS, WhatsApp, mail…) ; ordinateur : le lien est copié
    if (navigator.share && (IOS || ANDROID)) {
      navigator.share({ title: 'Diagproeco – Demande de devis', text: TEXTE_PARTAGE, url: LIEN_APPLI })
        .catch(function (e) { if (!e || e.name !== 'AbortError') copierLien(); });
    } else copierLien();
  }

  /* ---------- envoyer des rapports récents : mail tout prêt, la personne joint ses fichiers ---------- */
  var MAIL_RAPPORTS = 'diagproeco@gmail.com';

  /* ---------- carte de visite : nos coordonnées à enregistrer dans le téléphone (17/12/2026) ---------- */
  // Les coordonnées affichées sur la carte (carte.js) : une seule liste, ici.
  // La fiche que le téléphone enregistre est le fichier diagproeco.vcf : si un numéro ou une adresse change, le changer aussi dedans.
  window.DiagContact = {
    tel: '+33651138782', telLisible: '06 51 13 87 82', mail: MAIL_RAPPORTS,
    site: 'https://diagproeco.fr', adresse: '423 Grande Rue, 01340 Attignat',
    ecrire: function () { location.href = 'mailto:' + MAIL_RAPPORTS; }
  };
  // Le bandeau « Nos coordonnées » se voit tout de suite : au 1er écran, dans « Diagnostics valables ? » et après l'envoi.
  // Il s'efface pendant les questions (écrans 2 à 5), pour ne pas alourdir.
  function majCarte() {
    var b = $('#cv-mini'); if (!b) return;
    var devis = !$('#vue-devis').hidden, apres = !$('#succes').hidden;
    b.hidden = devis && !apres && S.step > 1;
    var sous = $('#cv-mini-sous');
    // après l'envoi d'une demande : enregistrer le numéro sert à savoir que c'est Diagproeco qui rappelle
    if (sous) sous.textContent = devis && apres ? 'Pour reconnaître notre appel' : 'À enregistrer en un geste';
  }
  function mailRapports(source) {
    var ctx = source === 'validite' ? S.vctx : ctxExistants(val('projet'));
    var store = (source === 'validite' ? S.vexistants[S.vctx] : S.existants) || {};
    var adresse = source === 'validite' ? '' : [val('adresse'), (val('cp') + ' ' + val('ville')).trim()].filter(Boolean).join(', ');
    var lignes = (R.CODES_VALIDITE[ctx] || []).filter(function (code) { return store[code] && store[code].on; }).map(function (code) {
      return '- ' + R.nom(code, ctx, '') + (store[code].date ? ' du ' + R.fmtIso(store[code].date) : '');
    });
    var sujet = 'Rapports récents' + (adresse ? ' – ' + adresse : '');
    var corps = 'Bonjour,\n\nVoici mes rapports récents' + (adresse ? ' pour le bien : ' + adresse : '') + '.\n' +
      (lignes.length ? '\n' + lignes.join('\n') + '\n' : '') + '\n(Pensez à joindre vos rapports, PDF ou photos.)\n';
    return 'mailto:' + MAIL_RAPPORTS + '?subject=' + encodeURIComponent(sujet) + '&body=' + encodeURIComponent(corps);
  }

  /* ---------- bouton Partager : seulement sur les appareils activés ---------- */
  // Le bouton « Partager » n'apparaît que sur les appareils activés : 5 touches rapides sur le logo en haut à gauche,
  // sans code depuis le 17/12/2026 (version 1.40), ou lien perso ?equipe=CODE ouvert une fois.
  // Utile sur iPhone, où l'appli installée a sa propre mémoire. ?equipe=non retire le bouton de l'appareil.
  // (Le 17/12/2026, la version 1.39 l'affichait pour tout le monde : Geoffrey est revenu aux 5 touches.)
  var CODE_EQUIPE = '1437';
  function estEquipe() { return LS.get('dpe_equipe', false) === true; }
  function majEquipe() { var on = estEquipe(); $$('.js-equipe').forEach(function (el) { el.hidden = !on; }); }
  function activerAppareil() {
    LS.set('dpe_equipe', true); majEquipe(); toast('Bouton Partager activé sur cet appareil.');
  }
  function activerEquipe(code) {
    if (String(code == null ? '' : code).trim() !== CODE_EQUIPE) return false;
    activerAppareil();
    return true;
  }
  function lienEquipe() {
    var c = params.get('equipe');
    if (c === null) return;
    if (c === 'non') { LS.del('dpe_equipe'); majEquipe(); toast('Bouton Partager retiré de cet appareil.'); }
    else activerEquipe(c);
    params.delete('equipe');   // le code ne reste pas dans la barre d'adresse
    var q = params.toString();
    try { history.replaceState(null, '', location.pathname + (q ? '?' + q : '') + location.hash); } catch (e) { /* rien */ }
  }
  function toucherLogo() {
    var logo = $('.top img'); if (!logo) return;
    var n = 0, t = null;
    logo.addEventListener('click', function () {
      n++; clearTimeout(t); t = setTimeout(function () { n = 0; }, 1500);
      if (n < 5) return;
      n = 0;
      if (estEquipe()) { toast('Le bouton Partager est déjà activé sur cet appareil.'); return; }
      activerAppareil();   // 17/12/2026 : plus de code à taper
    });
  }

  /* ---------- nouvelle version de l'appli : prise dès l'ouverture ---------- */
  // À chaque ouverture, et chaque fois que l'appli revient à l'écran, le téléphone regarde s'il y a une nouvelle version.
  // S'il y en a une : rechargement tout seul quand rien n'est commencé ; sinon bandeau « Mettre à jour »
  // (la demande en cours est gardée et se reprend juste après, avec « Reprendre »).
  function rienCommence() {
    if (!$('#succes').hidden) return true;                    // demande déjà envoyée : rien à perdre
    if (S.step > 1 || val('projet') || val('autreDemande')) return false;
    var ex = S.vexistants || {};
    return !['vente', 'location'].some(function (c) {        // onglet « Diagnostics valables ? » en cours de remplissage
      var store = ex[c] || {};
      return Object.keys(store).some(function (k) { return store[k] && store[k].on; });
    });
  }
  var majFaite = false;
  function recharger() {
    if (majFaite) return;
    majFaite = true;
    if ($('#succes').hidden) sauverMaintenant();               // pas après un envoi : la demande partie ne doit pas revenir en brouillon
    location.reload();
  }
  function proposerMaj() {
    if (rienCommence()) { recharger(); return; }
    var b = $('#bandeau-maj');
    if (b) b.hidden = false;                                   // ancienne page encore en cache : la nouvelle version viendra à la prochaine ouverture
  }
  function surveillerMaj() {
    if (!('serviceWorker' in navigator)) return;
    var dejaUneVersion = !!navigator.serviceWorker.controller; // une version de l'appli était déjà sur l'appareil
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (!dejaUneVersion) { dejaUneVersion = true; return; }  // toute première installation : rien à recharger
      proposerMaj();
    });
    if ($('#maj-oui')) $('#maj-oui').addEventListener('click', recharger);
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(function (reg) {
        document.addEventListener('visibilitychange', function () {
          if (document.visibilityState === 'visible') reg.update().catch(function () { /* pas de réseau : on regardera la prochaine fois */ });
        });
      }).catch(function () { /* rien */ });
    });
  }

  /* ---------- démarrage ---------- */
  function init() {
    initAdresse();
    initValidite();
    initCoordonnees();
    chargerAgence();
    rendreHistorique();
    majBandeauAttente();

    form.addEventListener('submit', function (e) { e.preventDefault(); suivant(); });
    form.addEventListener('change', function (e) {
      var n = e.target.name;
      if (n === 'type' && e.target.value === 'appartement' && !val('copro')) setVal('copro', 'oui');
      if (n === 'projet') { S.coches = {}; $('[data-err=projet]').hidden = true; }
      if (e.target.type === 'radio' && n) { var p = $('[data-err="' + n + '"]'); if (p) p.hidden = true; }
      conditions(); sauver();
      // 1er écran : un choix fait passer tout seul à la suite ; « Autre demande » va droit à son formulaire libre (17/12/2026)
      if (n === 'projet' && S.step === 1 && e.isTrusted) setTimeout(function () { if (S.step === 1 && val('projet')) allerA(etapeApres(1)); }, 260);
      continuerTout(e);
    });
    form.addEventListener('input', function (e) {
      var c = e.target || {};
      if (c.id === 'autreDemande') ajusterMessage();
      // dès qu'on écrit dans un champ signalé en rouge, son message d'erreur s'efface (il revient à l'envoi si ça ne va toujours pas)
      if (c.name && c.type !== 'radio' && c.type !== 'checkbox') { var p = $('[data-err="' + c.name + '"]'); if (p) p.hidden = true; }
      sauver();
    });
    $('#btn-suivant').addEventListener('click', suivant);
    $('#btn-retour').addEventListener('click', function () { if (S.step > 1) allerA(etapeAvant(S.step)); });
    $('#nouvelle').addEventListener('click', nouvelle);
    $('#moi-modifier').addEventListener('click', ouvrirMoi);
    $('#tab-devis').addEventListener('click', function () { onglet('devis'); });
    $('#tab-validite').addEventListener('click', function () { onglet('validite'); });
    $$('.js-partager').forEach(function (b) { b.addEventListener('click', partager); });
    $$('.js-rapports').forEach(function (a) { a.addEventListener('click', function () { a.href = mailRapports(a.getAttribute('data-src')); }); });
    lienEquipe(); majEquipe(); toucherLogo();
    window.addEventListener('online', viderAttente);

    conditions();
    allerA(1, true);
    proposerBrouillon();
    if (location.hash === '#validite') onglet('validite');
    viderAttente();

    if ($('#version')) $('#version').textContent = 'Version ' + VERSION;
    surveillerMaj();
  }
  /* ---------- dans le site diagproeco.fr : le formulaire de devis du site est cette appli (01/12/2026) ---------- */
  // Ouverte dans une page du site, l'appli n'a pas de bouton Partager, et prévient le site quand la demande
  // est partie : le site la compte alors dans Google Ads, comme l'ancien formulaire (avec l'accord cookies du visiteur).
  var DANS_SITE = (function () { try { return window.self !== window.top; } catch (e) { return true; } })();
  if (DANS_SITE) {
    var styleSite = document.createElement('style');
    styleSite.textContent = '.js-partager,.partage,.cv-mini,.cv-lien,.cv-lien+br{display:none!important}';   // .partage : pas de bloc vide en bas du formulaire du site ; pas de carte de visite non plus
    document.head.appendChild(styleSite);
    var succesAppli = succes;
    succes = function (p, attente, accuse) {
      succesAppli(p, attente, accuse);
      try { window.parent.postMessage({ diagproeco: 'devis-envoye', projet: p.projet, attente: !!attente }, '*'); } catch (e) { /* rien */ }
    };
  }

  init();
})();
