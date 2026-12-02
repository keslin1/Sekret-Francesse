(function () {
  'use strict';
  var $ = function (s) { return document.querySelector(s); };
  var $$ = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };

  /* ---------- Stockage local (localStorage) ---------- */
  var ls = {
    get: function (k, d) { try { var v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { localStorage.setItem(k, JSON.stringify(v)); }
  };
  var DEF = { gal: 500, p25: 2500, p50a: 5000, p50b: 6000, p100: 10000 };
  var prix = Object.assign({}, DEF, ls.get('cg_prix', {}));

  /* ---------- Outils ---------- */
  var n = function (s) { var x = parseFloat(String(s == null ? '' : s).replace(/\s|\u00A0/g, '').replace(',', '.')); return isNaN(x) ? 0 : x; };
  var r2 = function (x) { return Math.round(x * 100) / 100; };
  var grp = function (x) { var p = String(r2(x)).split('.'); return p[0].replace(/\B(?=(\d{3})+(?!\d))/g, '\u00A0') + (p[1] ? ',' + p[1] : ''); };
  var G = function (x) { return grp(x) + ' G'; };
  var pad2 = function (x) { return String(x).padStart(2, '0'); };
  var iso = function (d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); };
  var dmy = function (s) { var p = s.split('-'); return p[2] + '-' + p[1] + '-' + p[0]; };
  var toDate = function (s) { var p = s.split('-').map(Number); return new Date(p[0], p[1] - 1, p[2]); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  var tt;
  function toast(m) { var t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(function () { t.classList.remove('on'); }, 2800); }

  async function sortir(blob, nom) {
    var f = new File([blob], nom, { type: blob.type });
    if (navigator.canShare && navigator.canShare({ files: [f] })) {
      try { await navigator.share({ files: [f], title: nom }); return; } catch (e) { if (e && e.name === 'AbortError') return; }
    }
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = nom;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 8000);
  }

  /* ---------- Navigation ---------- */
  var ENTER = {};
  function go(id) {
    $$('.ecran').forEach(function (e) { e.classList.toggle('actif', e.id === id); });
    window.scrollTo(0, 0);
    if (ENTER[id]) ENTER[id]();
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-go]'); if (b) go(b.dataset.go);
  });

  /* ---------- Code PIN ---------- */
  var pinMode = 'enter', pinFirst = '', pinVal = '';
  var TITRES = { enter: 'Saisissez votre code', create: 'Choisissez un code à 5 chiffres', confirm: 'Confirmez le code' };
  async function sha(s) {
    if (window.crypto && crypto.subtle) {
      var b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('cg:' + s));
      return Array.prototype.map.call(new Uint8Array(b), function (x) { return x.toString(16).padStart(2, '0'); }).join('');
    }
    return 'p:' + s;
  }
  function drawLock() {
    $('#lock-titre').textContent = TITRES[pinMode];
    $('#dots').innerHTML = [0, 1, 2, 3, 4].map(function (i) { return '<i class="' + (i < pinVal.length ? 'on' : '') + '"></i>'; }).join('');
  }
  function lockInit(force) {
    pinMode = (ls.get('cg_pin', null) && !force) ? 'enter' : 'create';
    pinVal = ''; pinFirst = ''; $('#lock-err').textContent = ''; drawLock();
  }
  function fail(m) {
    if (navigator.vibrate) navigator.vibrate(200);
    $('#lock-err').textContent = m; pinVal = ''; drawLock();
  }
  async function pinDone() {
    if (pinMode === 'enter') {
      if ((await sha(pinVal)) === ls.get('cg_pin', '')) { pinVal = ''; drawLock(); go('menu'); }
      else fail('Code incorrect. Réessayez.');
    } else if (pinMode === 'create') {
      pinFirst = pinVal; pinMode = 'confirm'; pinVal = ''; drawLock();
    } else if (pinVal === pinFirst) {
      ls.set('cg_pin', await sha(pinVal)); pinVal = ''; drawLock(); toast('Code enregistré'); go('menu');
    } else { pinMode = 'create'; fail('Les codes ne correspondent pas. Recommencez.'); }
  }
  function press(d) {
    if (pinVal.length >= 5) return;
    pinVal += d; $('#lock-err').textContent = ''; drawLock();
    if (pinVal.length === 5) setTimeout(pinDone, 120);
  }
  (function buildPad() {
    var keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'];
    $('#pad').innerHTML = keys.map(function (k) { return k === '' ? '<button class="vide" tabindex="-1"></button>' : '<button data-k="' + k + '">' + k + '</button>'; }).join('');
    $('#pad').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-k]'); if (!b) return;
      if (b.dataset.k === '⌫') { pinVal = pinVal.slice(0, -1); drawLock(); } else press(b.dataset.k);
    });
  })();
  $('#fermer').onclick = function () { lockInit(false); go('lock'); };

  /* ---------- Rapport journalier ---------- */
  var RID = ['mo', 'mf', 'pg', 'cash', 'oa', 'ob', 'oc', 'va', 'vb', 'vb13', 'vc'];
  function calcR(d) {
    var pr = d.pr || prix, gal = r2(n(d.mf) - n(d.mo)), v50 = n(d.vb) + n(d.vb13);
    return {
      gal: gal, totG: r2(gal * n(d.pg)), v50: v50,
      fa: n(d.oa) - n(d.va), fb: n(d.ob) - v50, fc: n(d.oc) - n(d.vc),
      bon: n(d.va) * pr.p25 + n(d.vb) * pr.p50a + n(d.vb13) * pr.p50b + n(d.vc) * pr.p100
    };
  }
  function errR(d, c) {
    if (!d.date) return 'Choisissez une date.';
    if (c.gal < 0) return 'Le meter de fermeture doit être supérieur au meter d’ouverture.';
    if (c.fa < 0 || c.fb < 0 || c.fc < 0) return 'Stock de bonbonnes insuffisant.';
    return '';
  }
  function readR() {
    var d = { date: $('#r-date').value, pr: Object.assign({}, prix) };
    RID.forEach(function (k) { d[k] = $('#r-' + k).value; });
    return d;
  }
  function showR() {
    var d = readR(), c = calcR(d), er = errR(d, c);
    $('#r-gal').textContent = grp(c.gal); $('#r-gal').classList.toggle('mal', c.gal < 0);
    $('#r-tot').textContent = G(c.totG);
    [['fa', c.fa], ['fb', c.fb], ['fc', c.fc]].forEach(function (p) { $('#r-' + p[0]).textContent = p[1]; $('#r-' + p[0]).classList.toggle('mal', p[1] < 0); });
    $('#r-grand').textContent = G(c.bon);
    $('#r-msg').textContent = er; $('#r-msg').className = 'msg';
    $('#r-save').disabled = !!er;
  }
  function fillR(d) {
    $('#r-date').value = d.date;
    RID.forEach(function (k) { $('#r-' + k).value = d[k] == null ? '' : d[k]; });
    showR();
  }
  function chargerDate(dt) {
    var R = ls.get('cg_rapports', {});
    if (R[dt]) { fillR(R[dt]); $('#r-msg').textContent = 'Ce rapport existe déjà. Vous pouvez le modifier.'; $('#r-msg').className = 'msg ok'; return; }
    var e = ls.get('cg_etat', {});
    fillR({ date: dt, mo: e.meter || '', mf: '', pg: String(prix.gal), cash: '', oa: String(e.o25 == null ? 0 : e.o25), ob: String(e.o50 == null ? 0 : e.o50), oc: String(e.o100 == null ? 0 : e.o100), va: '', vb: '', vb13: '', vc: '' });
  }
  var XL = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  function nomR(date) { var p = date.split('-'); return p[2] + '-' + p[1] + '- ' + p[0] + ' RAPPORT VENTE  CLEAR GAS.xlsx'; }
  function blobR(d) {
    return makeXlsx({
      date: toDate(d.date), mOuv: n(d.mo), mFerm: n(d.mf), prix: n(d.pg), cash: n(d.cash),
      o25: n(d.oa), o50: n(d.ob), o100: n(d.oc), v25: n(d.va), v50a: n(d.vb), v50b: n(d.vb13), v100: n(d.vc), pr: d.pr || prix
    });
  }
  async function exporterR(d) { await sortir(await blobR(d), nomR(d.date)); }
  async function saveR() {
    var d = readR(), c = calcR(d), er = errR(d, c);
    if (er) { toast(er); return; }
    var R = ls.get('cg_rapports', {}); R[d.date] = d; ls.set('cg_rapports', R);
    var e = ls.get('cg_etat', {});
    if (!e.date || d.date >= e.date) ls.set('cg_etat', { date: d.date, meter: d.mf, o25: c.fa, o50: c.fb, o100: c.fc });
    toast('Rapport enregistré');
    try { await exporterR(d); } catch (x) { toast('Erreur Excel : ' + (x.message || x)); }
  }
  $$('.ri').forEach(function (i) { i.addEventListener('input', showR); });
  $('#r-date').addEventListener('change', function () { if ($('#r-date').value) chargerDate($('#r-date').value); });
  $('#r-save').onclick = saveR;
  ENTER.rapo = function () { if (!$('#r-date').value) chargerDate(iso(new Date())); else showR(); };

  /* ---------- Fiches de vente ---------- */
  var PR = { p25: ['Bonbonne 25 lbs', 1], p50a: ['Bonbonne 50 lbs (10 gallons)', 1], p50b: ['Bonbonne 50 lbs (13 gallons)', 1], p100: ['Bonbonne 100 lbs', 1], gal: ['Gallon de propane', 0], lot: ['', 0] };
  var FI = null;
  var pu = function (k) { return k === 'lot' ? '' : String(prix[k]); };
  var newLine = function (k) { return { k: k, lib: '', q: '', pu: pu(k) }; };
  var libL = function (l) { return l.k === 'lot' ? (l.lib || 'Produit') : PR[l.k][0]; };
  function totF(f) { return f.lignes.reduce(function (s, l) { return s + n(l.q) * n(l.pu); }, 0); }
  function pay(f) {
    var s = r2(totF(f)), p = Math.min(n(f.paye), s), c = r2(s - p);
    var st = s <= 0 ? '' : p <= 0 ? 'À crédit' : c <= 0 ? 'Payé en totalité' : 'Partiellement payé';
    return { s: s, p: p, c: c, st: st, cls: p <= 0 ? 'cred' : c <= 0 ? 'ok' : 'part' };
  }
  var prochainNum = function () { return ls.get('cg_fnum', 220); };
  var numAff = function (f) { return f.num || ('CG' + prochainNum() + 'FP'); };
  function newFiche() {
    var d = new Date();
    FI = { id: null, num: null, date: iso(d), type: 'entreprise', entreprise: '', adresse: '', tel: '', periode: 'Mois de ' + MOIS[d.getMonth()] + ' ' + d.getFullYear(), lignes: [newLine('p100')], paye: '', mode: 'Espèces', dpay: iso(d) };
    fillFiche();
  }
  function majType() {
    var p = FI.type === 'personne';
    $('#f-ent-t').textContent = p ? 'Nom de la personne' : 'Nom de l’entreprise';
    $('#f-ent').placeholder = p ? 'Prénom et nom' : 'Exemple : Les Cayes Dropshipping';
  }
  function fillFiche() {
    $('#f-type').value = FI.type || 'entreprise'; majType();
    $('#f-ent').value = FI.entreprise || ''; $('#f-adr').value = FI.adresse || ''; $('#f-tel').value = FI.tel || '';
    $('#f-per').value = FI.periode || ''; $('#f-paye').value = FI.paye || '';
    $('#f-mode').value = FI.mode || 'Espèces'; $('#f-dpay').value = FI.dpay || iso(new Date());
    drawLignes(); drawFiche();
  }
  function drawLignes() {
    $('#f-lignes').innerHTML = FI.lignes.map(function (l, i) {
      var opts = Object.keys(PR).map(function (k) { return '<option value="' + k + '"' + (k === l.k ? ' selected' : '') + '>' + (k === 'lot' ? 'Autre produit' : PR[k][0]) + '</option>'; }).join('');
      return '<div class="fl" data-i="' + i + '"><select class="f-k">' + opts + '</select>' +
        (l.k === 'lot' ? '<input class="f-lib" placeholder="Nom du produit" value="' + esc(l.lib) + '">' : '') +
        '<div class="f2"><input class="f-q" inputmode="decimal" placeholder="Quantité" value="' + esc(l.q) + '"><input class="f-pu" inputmode="decimal" placeholder="Prix unitaire" value="' + esc(l.pu) + '"></div>' +
        '<div class="f-bas2"><b class="f-t">' + G(n(l.q) * n(l.pu)) + '</b><button class="f-x" type="button">Retirer</button></div></div>';
    }).join('');
  }
  function ficheHTML(f) {
    var P = pay(f);
    var L = f.lignes.filter(function (l) { return n(l.q) > 0 || n(l.pu) > 0; });
    var rows = L.map(function (l) { return '<tr><td>' + esc(libL(l)) + '</td><td class="d">' + grp(n(l.q)) + '</td><td class="d">' + G(n(l.pu)) + '</td><td class="d">' + G(n(l.q) * n(l.pu)) + '</td></tr>'; }).join('');
    var tiret = function (s) { return s && s.trim() ? esc(s.trim()) : '—'; };
    var info = '<div><span class="k">Type de client</span><b>' + (f.type === 'personne' ? 'Personne' : 'Entreprise') + '</b></div>' +
      '<div><span class="k">' + (f.type === 'personne' ? 'Nom' : 'Entreprise') + '</span><b>' + tiret(f.entreprise) + '</b></div>' +
      '<div><span class="k">Adresse</span><b>' + tiret(f.adresse) + '</b></div>' +
      '<div><span class="k">Téléphone</span><b>' + tiret(f.tel) + '</b></div>';
    var reglement = P.p > 0
      ? '<p><span class="k">Mode de paiement</span><b>' + esc(f.mode || '') + '</b></p><p><span class="k">Date de paiement</span><b>' + (f.dpay ? dmy(f.dpay) : '—') + '</b></p>'
      : '<p><span class="k">Aucun paiement reçu</span></p>';
    return
      '<div class="f-haut"><div class="f-id"><img src="cleargas.jpg" class="f-logo" alt="">' +
      '<div class="f-adr"><b>CLEAR GAS</b><span>Rue du Vivier Hall #66</span><span>cleargashaiti@gmail.com</span><span>+509 32 32 8311 / +509 47 17 1871</span></div></div>' +
      '<div class="f-ref"><b>N° ' + esc(numAff(f)) + '</b><span>Date : ' + dmy(f.date) + '</span></div></div>' +
      '<div class="f-titre"><h2>FICHE DE VENTE</h2><p>' + esc(f.periode || '') + '</p></div>' +
      '<div class="f-client">' + info + '</div>' +
      '<table class="f-tab"><thead><tr><th>Produit</th><th class="d">Quantité</th><th class="d">Prix unitaire</th><th class="d">Total</th></tr></thead><tbody>' + rows + '</tbody></table>' +
      '<div class="f-bas"><div class="f-pay">' + (P.st ? '<span class="badge b-' + P.cls + '">' + P.st + '</span>' : '') + reglement + '</div>' +
      '<table class="f-tot"><tbody><tr><td>Sous-total</td><td class="d">' + grp(P.s) + ' gourdes</td></tr><tr><td>Payé en cash</td><td class="d">' + grp(P.p) + ' gourdes</td></tr><tr class="cr"><td>Montant à crédit</td><td class="d">' + grp(P.c) + ' gourdes</td></tr></tbody></table></div>' +
      '<div class="f-sig"><div class="trait"></div><b>Francesse Gabriel</b><span>Secrétaire</span></div>';
  }
  function drawFiche() {
    var P = pay(FI);
    $('#f-sous').textContent = G(P.s); $('#f-cred').textContent = G(P.c);
    $('#fiche').innerHTML = ficheHTML(FI);
  }
  function lier(sel, cle) {
    var f = function (e) { FI[cle] = e.target.value; drawFiche(); };
    $(sel).addEventListener('input', f); $(sel).addEventListener('change', f);
  }
  lier('#f-ent', 'entreprise'); lier('#f-adr', 'adresse'); lier('#f-tel', 'tel'); lier('#f-per', 'periode');
  lier('#f-paye', 'paye'); lier('#f-mode', 'mode'); lier('#f-dpay', 'dpay');
  $('#f-type').addEventListener('change', function (e) { FI.type = e.target.value; majType(); drawFiche(); });
  $('#f-add').onclick = function () { FI.lignes.push(newLine('p25')); drawLignes(); drawFiche(); };
  $('#f-new').onclick = function () { if (confirm('Commencer une nouvelle fiche ?')) newFiche(); };
  var fl = $('#f-lignes');
  fl.addEventListener('change', function (e) {
    if (!e.target.classList.contains('f-k')) return;
    var i = +e.target.closest('.fl').dataset.i; FI.lignes[i].k = e.target.value; FI.lignes[i].pu = pu(e.target.value);
    drawLignes(); drawFiche();
  });
  fl.addEventListener('input', function (e) {
    var row = e.target.closest('.fl'); if (!row) return;
    var l = FI.lignes[+row.dataset.i], c = e.target.classList;
    if (c.contains('f-q')) l.q = e.target.value; else if (c.contains('f-pu')) l.pu = e.target.value; else if (c.contains('f-lib')) l.lib = e.target.value; else return;
    row.querySelector('.f-t').textContent = G(n(l.q) * n(l.pu)); drawFiche();
  });
  fl.addEventListener('click', function (e) {
    if (!e.target.classList.contains('f-x')) return;
    FI.lignes.splice(+e.target.closest('.fl').dataset.i, 1);
    if (!FI.lignes.length) FI.lignes.push(newLine('p25'));
    drawLignes(); drawFiche();
  });
  function valider() {
    if (!FI.entreprise.trim()) { toast(FI.type === 'personne' ? 'Saisissez le nom de la personne.' : 'Saisissez le nom de l’entreprise.'); return false; }
    if (!FI.lignes.some(function (l) { return n(l.q) > 0; })) { toast('Ajoutez au moins un produit avec une quantité.'); return false; }
    if (n(FI.paye) > r2(totF(FI)) + 0.001) { toast('Le montant payé dépasse le sous-total.'); return false; }
    return true;
  }
  function sauver() {
    if (!valider()) return false;
    if (!FI.num) { var k = prochainNum(); FI.num = 'CG' + k + 'FP'; ls.set('cg_fnum', k + 1); }
    FI.id = FI.id || Date.now().toString(36);
    var F = ls.get('cg_fiches', {}); F[FI.id] = FI; ls.set('cg_fiches', F);
    drawFiche(); return true;
  }
  $('#f-save').onclick = function () { if (sauver()) toast('Fiche ' + FI.num + ' enregistrée'); };
  ENTER.fich = function () { if (!FI) newFiche(); };

  /* PDF de la fiche (bibliothèque chargée à la demande) */
  var pdfLib = null;
  function chargerPdf() {
    if (window.html2pdf) return Promise.resolve();
    if (!pdfLib) pdfLib = new Promise(function (ok, ko) {
      var s = document.createElement('script');
      s.src = 'https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js';
      s.onload = ok; s.onerror = function () { pdfLib = null; ko(new Error('Bibliothèque PDF indisponible (connexion nécessaire la première fois)')); };
      document.head.appendChild(s);
    });
    return pdfLib;
  }
  var nomF = function (f) { return (f.num || 'FICHE') + ' ' + f.entreprise.trim().replace(/[\\/:*?"<>|]/g, '') + '.pdf'; };
  async function blobF(f) {
    await chargerPdf();
    var z = $('#pdf-zone');
    z.innerHTML = '<div class="pdf-page"><div class="fiche">' + ficheHTML(f) + '</div></div>';
    var wrap = z.firstChild, fiche = wrap.firstChild;
    await Promise.all(Array.prototype.map.call(z.querySelectorAll('img'), function (im) { return im.complete ? 0 : new Promise(function (r) { im.onload = im.onerror = r; }); }));
    // Une seule page A4 : on élargit le cadre si la fiche est haute, pour que tout tienne sur la page
    var W = Math.max(700, Math.ceil((fiche.offsetHeight || 0) / 1.43));
    wrap.style.width = W + 'px'; z.style.width = W + 'px';
    var worker = html2pdf().set({ margin: 10, image: { type: 'jpeg', quality: 0.95 }, html2canvas: { scale: 2, useCORS: true, backgroundColor: '#ffffff', windowWidth: W }, jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' } }).from(wrap).toPdf();
    var pdf = await worker.get('pdf');
    while (pdf.internal.getNumberOfPages() > 1) pdf.deletePage(pdf.internal.getNumberOfPages());
    var blob = new Blob([pdf.output('arraybuffer')], { type: 'application/pdf' });
    z.innerHTML = '';
    return blob;
  }
  $('#f-pdf').onclick = async function () {
    if (!sauver()) return;
    toast('Création du PDF…');
    try {
      var b = await blobF(FI);
      telecharger(new File([b], nomF(FI), { type: 'application/pdf' }));
      toast('PDF téléchargé : ' + nomF(FI));
    } catch (e) { toast('Erreur PDF : ' + (e.message || e)); }
  };

  /* ---------- Historique ---------- */
  var hTab = 'rapo';
  var sel = {};
  function renderH() {
    var m = $('#h-mois').value || iso(new Date()).slice(0, 7), box = $('#h-liste'), res = $('#h-resume');
    $$('#h-tabs button').forEach(function (b) { b.classList.toggle('on', b.dataset.tab === hTab); });
    if (hTab === 'rapo') {
      var L = Object.values(ls.get('cg_rapports', {})).filter(function (d) { return d.date.slice(0, 7) === m; }).sort(function (a, b) { return b.date.localeCompare(a.date); });
      var gal = 0, tg = 0, bon = 0;
      L.forEach(function (d) { var c = calcR(d); gal += c.gal; tg += c.totG; bon += c.bon; });
      res.innerHTML = '<div><b>' + L.length + '</b><span>rapports</span></div><div><b>' + grp(gal) + '</b><span>gallons vendus</span></div><div><b>' + G(tg + bon) + '</b><span>total général</span></div>';
      box.innerHTML = L.length ? L.map(function (d) {
        var c = calcR(d);
        return '<div class="item"><div class="it-t"><b>' + dmy(d.date) + '</b><span>' + G(c.totG + c.bon) + '</span></div>' +
          '<p>' + grp(c.gal) + ' gallons (' + G(c.totG) + '), bonbonnes ' + G(c.bon) + '</p>' +
          '<div class="acts"><button data-act="xl" data-id="' + d.date + '">Excel</button><button data-act="edit" data-id="' + d.date + '">Modifier</button><button data-act="del" data-id="' + d.date + '" class="rouj">Supprimer</button></div></div>';
      }).join('') : '<p class="vid">Aucun rapport pour ce mois.</p>';
    } else {
      var Fs = Object.values(ls.get('cg_fiches', {})).filter(function (f) { return f.date.slice(0, 7) === m; }).sort(function (a, b) { return b.date.localeCompare(a.date); });
      res.innerHTML = '<div><b>' + Fs.length + '</b><span>fiches</span></div><div><b>' + G(Fs.reduce(function (s, f) { return s + totF(f); }, 0)) + '</b><span>total</span></div>';
      box.innerHTML = Fs.length ? Fs.map(function (f) {
        var P = pay(f);
        return '<div class="item"><div class="it-t"><b>' + esc(f.entreprise) + '</b><span>' + G(totF(f)) + '</span></div>' +
          '<p>' + esc(f.num || 'Sans numéro') + ', ' + dmy(f.date) + (P.st ? ', ' + P.st : '') + (P.c > 0 && P.p > 0 ? ' (crédit : ' + G(P.c) + ')' : '') + '</p>' +
          '<div class="acts"><button data-act="open" data-id="' + f.id + '">Ouvrir</button><button data-act="del" data-id="' + f.id + '" class="rouj">Supprimer</button></div></div>';
      }).join('') : '<p class="vid">Aucune fiche pour ce mois.</p>';
    }
  }
  $('#h-mois').addEventListener('change', renderH);
  $('#h-tabs').addEventListener('click', function (e) { var b = e.target.closest('button[data-tab]'); if (b) { hTab = b.dataset.tab; renderH(); } });
  $('#h-liste').addEventListener('click', function (e) {
    var b = e.target.closest('button[data-act]'); if (!b) return;
    var id = b.dataset.id, a = b.dataset.act;
    if (hTab === 'rapo') {
      var R = ls.get('cg_rapports', {});
      if (a === 'xl') exporterR(R[id]).catch(function (x) { toast('Erreur Excel : ' + (x.message || x)); });
      else if (a === 'edit') { go('rapo'); chargerDate(id); }
      else if (a === 'del' && confirm('Supprimer le rapport du ' + dmy(id) + ' ?')) { delete R[id]; delete sel['r:' + id]; ls.set('cg_rapports', R); renderH(); }
    } else {
      var F = ls.get('cg_fiches', {});
      if (a === 'open') { FI = JSON.parse(JSON.stringify(F[id])); go('fich'); fillFiche(); }
      else if (a === 'del' && confirm('Supprimer cette fiche ?')) { delete F[id]; delete sel['f:' + id]; ls.set('cg_fiches', F); renderH(); }
    }
  });
  ENTER.istwo = function () { if (!$('#h-mois').value) $('#h-mois').value = iso(new Date()).slice(0, 7); renderH(); };

  /* ---------- Boîte d’envoi : sélection et envoi par e-mail ---------- */
  var EXPE = 'cleargashaiti@gmail.com', DEST = 'hdmagloire@gmail.com';
  function itemsSel() {
    var R = ls.get('cg_rapports', {}), F = ls.get('cg_fiches', {}), out = [];
    Object.keys(sel).forEach(function (k) {
      var t = k.charAt(0), id = k.slice(2);
      if (t === 'r' && R[id]) out.push({ t: 'r', id: id, date: id, o: R[id] });
      if (t === 'f' && F[id]) out.push({ t: 'f', id: id, date: F[id].date, o: F[id] });
    });
    return out.sort(function (x, y) { return x.date.localeCompare(y.date) || x.t.localeCompare(y.t); });
  }
  function majBarre() {
    var k = itemsSel().length;
    $('#e-barre').classList.toggle('on', k > 0);
    $('#e-nb').textContent = k + (k > 1 ? ' éléments sélectionnés' : ' élément sélectionné');
  }
  function sujetMail(items) {
    var ds = items.map(function (i) { return i.date; }).sort(), a = ds[0], b = ds[ds.length - 1];
    return 'Rapport Clear Gas ' + (a === b ? dmy(a) : 'du ' + dmy(a) + ' au ' + dmy(b));
  }
  function listeDocs(items) {
    return items.map(function (i) { return i.t === 'r' ? '- Rapport journalier du ' + dmy(i.date) : '- Fiche de vente ' + (i.o.num || '') + ' (' + i.o.entreprise + ')'; }).join('\n');
  }
  var signature = '\n\nCordialement,\nFrancesse Gabriel\nClear Gas\n' + EXPE;
  async function fabriquer(items) {
    var files = [];
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      if (it.t === 'r') files.push(new File([await blobR(it.o)], nomR(it.id), { type: XL }));
      else files.push(new File([await blobF(it.o)], nomF(it.o), { type: 'application/pdf' }));
    }
    return files;
  }
  function telecharger(f) {
    var a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 8000);
  }
  function ouvrirGmail(items) {
    var corps = 'Bonjour,\n\nDocuments concernés (à joindre) :\n' + listeDocs(items) + signature;
    location.href = 'mailto:' + DEST + '?subject=' + encodeURIComponent(sujetMail(items)) + '&body=' + encodeURIComponent(corps);
  }
  var prep = { cle: '', files: null };
  async function partager() {
    var items = itemsSel(); if (!items.length) { toast('Sélectionnez au moins un élément.'); return; }
    var cle = JSON.stringify(items.map(function (i) { return i.o; }));
    if (prep.cle !== cle) {
      toast('Préparation des fichiers…');
      try { prep = { cle: cle, files: await fabriquer(items) }; } catch (e) { toast('Erreur de préparation : ' + (e.message || e)); return; }
    }
    var data = { files: prep.files, title: sujetMail(items), text: 'Bonjour,\n\nVeuillez trouver ci-joint :\n' + listeDocs(items) + signature };
    if (navigator.canShare && navigator.canShare({ files: prep.files })) {
      try { await navigator.share(data); return; } catch (e) {
        if (e && e.name === 'AbortError') return;
        if (e && e.name === 'NotAllowedError') { toast('Fichiers prêts. Appuyez encore sur « Partager les fichiers ».'); return; }
      }
    }
    prep.files.forEach(telecharger);
    toast('Fichiers téléchargés. Joignez-les dans le message Gmail.');
    setTimeout(function () { ouvrirGmail(items); }, 900);
  }
  $('#e-liste').addEventListener('change', function (e) {
    var k = e.target.dataset && e.target.dataset.sel; if (!k) return;
    if (e.target.checked) sel[k] = 1; else delete sel[k];
    majBarre();
  });
  $('#e-all').onclick = function () {
    var boxes = $$('#e-liste input[data-sel]'), tout = boxes.length > 0 && boxes.every(function (b) { return b.checked; });
    boxes.forEach(function (b) { if (tout) delete sel[b.dataset.sel]; else sel[b.dataset.sel] = 1; });
    renderE();
  };
  $('#e-clear').onclick = function () { sel = {}; renderE(); };
  $('#e-part').onclick = partager;
  $('#e-mail').onclick = function () { var it = itemsSel(); if (!it.length) { toast('Sélectionnez au moins un élément.'); return; } ouvrirGmail(it); };

  var eTab = 'tout';
  function renderE() {
    $$('#e-tabs button').forEach(function (b) { b.classList.toggle('on', b.dataset.tab === eTab); });
    var R = Object.values(ls.get('cg_rapports', {})).map(function (d) {
      var c = calcR(d);
      return { k: 'r:' + d.date, t: 'r', date: d.date, titre: 'Rapport du ' + dmy(d.date), sous: 'Rapport journalier, Excel', mont: c.totG + c.bon };
    });
    var F = Object.values(ls.get('cg_fiches', {})).map(function (f) {
      return { k: 'f:' + f.id, t: 'f', date: f.date, titre: f.entreprise, sous: (f.num || 'Sans numéro') + ', ' + dmy(f.date) + ', PDF', mont: totF(f) };
    });
    var L = (eTab === 'rapo' ? R : eTab === 'fich' ? F : R.concat(F)).sort(function (x, y) { return y.date.localeCompare(x.date) || x.t.localeCompare(y.t); });
    $('#e-liste').innerHTML = L.length ? L.map(function (it) {
      return '<label class="item sel2"><input type="checkbox" data-sel="' + it.k + '"' + (sel[it.k] ? ' checked' : '') + '><span class="ico">' + (it.t === 'r' ? '📊' : '🧾') + '</span><div class="info"><b>' + esc(it.titre) + '</b><span>' + esc(it.sous) + '</span></div><em>' + G(it.mont) + '</em></label>';
    }).join('') : '<p class="vid">Aucun document enregistré pour le moment.</p>';
    majBarre();
  }
  $('#e-tabs').addEventListener('click', function (e) { var b = e.target.closest('button[data-tab]'); if (b) { eTab = b.dataset.tab; renderE(); } });
  ENTER.envoi = renderE;

  /* ---------- Démarrage ---------- */
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(function () {});
  lockInit(false);
})();
