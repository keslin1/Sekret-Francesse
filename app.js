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
  var TITRES = { enter: 'Antre kòd ou a', create: 'Chwazi yon kòd 5 chif', confirm: 'Konfime kòd la' };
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
      else fail('Kòd la pa bon. Eseye ankò.');
    } else if (pinMode === 'create') {
      pinFirst = pinVal; pinMode = 'confirm'; pinVal = ''; drawLock();
    } else if (pinVal === pinFirst) {
      ls.set('cg_pin', await sha(pinVal)); pinVal = ''; drawLock(); toast('Kòd la anrejistre'); go('menu');
    } else { pinMode = 'create'; fail('Kòd yo pa menm. Rekòmanse.'); }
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
    if (!d.date) return 'Chwazi yon dat.';
    if (c.gal < 0) return 'Meter fèmti dwe pi gran pase meter ouvèti.';
    if (c.fa < 0 || c.fb < 0 || c.fc < 0) return 'Pa gen ase bonbòn nan stòk la.';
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
    if (R[dt]) { fillR(R[dt]); $('#r-msg').textContent = 'Rapò sa a egziste deja. Ou ka modifye l.'; $('#r-msg').className = 'msg ok'; return; }
    var e = ls.get('cg_etat', {});
    fillR({ date: dt, mo: e.meter || '', mf: '', pg: String(prix.gal), cash: '', oa: String(e.o25 == null ? 0 : e.o25), ob: String(e.o50 == null ? 0 : e.o50), oc: String(e.o100 == null ? 0 : e.o100), va: '', vb: '', vb13: '', vc: '' });
  }
  async function exporterR(d) {
    var blob = await makeXlsx({
      date: toDate(d.date), mOuv: n(d.mo), mFerm: n(d.mf), prix: n(d.pg), cash: n(d.cash),
      o25: n(d.oa), o50: n(d.ob), o100: n(d.oc), v25: n(d.va), v50a: n(d.vb), v50b: n(d.vb13), v100: n(d.vc), pr: d.pr || prix
    });
    await sortir(blob, 'RAPPORT_VENTE_CLEAR_GAS_LE_' + dmy(d.date) + '.xlsx');
  }
  async function saveR() {
    var d = readR(), c = calcR(d), er = errR(d, c);
    if (er) { toast(er); return; }
    var R = ls.get('cg_rapports', {}); R[d.date] = d; ls.set('cg_rapports', R);
    var e = ls.get('cg_etat', {});
    if (!e.date || d.date >= e.date) ls.set('cg_etat', { date: d.date, meter: d.mf, o25: c.fa, o50: c.fb, o100: c.fc });
    toast('Rapò a anrejistre');
    try { await exporterR(d); } catch (x) { toast('Erè Excel: ' + (x.message || x)); }
  }
  $$('.ri').forEach(function (i) { i.addEventListener('input', showR); });
  $('#r-date').addEventListener('change', function () { if ($('#r-date').value) chargerDate($('#r-date').value); });
  $('#r-save').onclick = saveR;
  ENTER.rapo = function () { if (!$('#r-date').value) chargerDate(iso(new Date())); else showR(); };

  /* ---------- Fiches entreprises ---------- */
  var PR = { p25: ['Bonbonne 25 lbs', 1], p50a: ['Bonbonne 50 lbs (10 gallons)', 1], p50b: ['Bonbonne 50 lbs (13 gallons)', 1], p100: ['Bonbonne 100 lbs', 1], gal: ['Gallon de propane', 0], lot: ['', 0] };
  var FI = null;
  var pu = function (k) { return k === 'lot' ? '' : String(prix[k]); };
  var newLine = function (k) { return { k: k, lib: '', q: '', pu: pu(k) }; };
  var libL = function (l) { return l.k === 'lot' ? (l.lib || 'Produit') : PR[l.k][0]; };
  function totF(f) { return f.lignes.reduce(function (s, l) { return s + n(l.q) * n(l.pu); }, 0); }
  function newFiche() {
    var d = new Date();
    FI = { id: null, date: iso(d), entreprise: '', periode: 'Mois de ' + MOIS[d.getMonth()] + ' ' + d.getFullYear(), lignes: [newLine('p100')] };
    fillFiche();
  }
  function fillFiche() { $('#f-ent').value = FI.entreprise; $('#f-per').value = FI.periode; drawLignes(); drawFiche(); }
  function drawLignes() {
    $('#f-lignes').innerHTML = FI.lignes.map(function (l, i) {
      var opts = Object.keys(PR).map(function (k) { return '<option value="' + k + '"' + (k === l.k ? ' selected' : '') + '>' + (k === 'lot' ? 'Lòt pwodwi' : PR[k][0]) + '</option>'; }).join('');
      return '<div class="fl" data-i="' + i + '"><select class="f-k">' + opts + '</select>' +
        (l.k === 'lot' ? '<input class="f-lib" placeholder="Non pwodwi" value="' + esc(l.lib) + '">' : '') +
        '<div class="f2"><input class="f-q" inputmode="decimal" placeholder="Kantite" value="' + esc(l.q) + '"><input class="f-pu" inputmode="decimal" placeholder="Pri inite" value="' + esc(l.pu) + '"></div>' +
        '<div class="f-bas"><b class="f-t">' + G(n(l.q) * n(l.pu)) + '</b><button class="f-x" type="button">Retire</button></div></div>';
    }).join('');
  }
  function drawFiche() {
    var L = FI.lignes.filter(function (l) { return n(l.q) > 0 || n(l.pu) > 0; });
    var nom = FI.entreprise.trim() || 'Antrepriz';
    var sous = totF(FI), bons = FI.lignes.reduce(function (s, l) { return s + (PR[l.k][1] ? n(l.q) : 0); }, 0);
    var rows = L.map(function (l) { return '<tr><td>' + esc(libL(l)) + '</td><td class="d">' + grp(n(l.q)) + '</td><td class="d">' + G(n(l.pu)) + '</td><td class="d">' + G(n(l.q) * n(l.pu)) + '</td></tr>'; }).join('');
    $('#fiche').innerHTML =
      '<div class="f-tete"><img src="cleargas.jpg" class="f-logo" alt=""><h2>FICHE DE VENTE</h2><p>' + esc(FI.periode) + '</p></div>' +
      '<h3 class="f-ent">Entreprise : ' + esc(nom) + '</h3>' +
      '<table class="f-tab"><thead><tr><th>Produit</th><th class="d">Quantité</th><th class="d">Prix unitaire</th><th class="d">Total</th></tr></thead><tbody>' + rows + '</tbody></table>' +
      '<p class="f-sous">Sous-total ' + esc(nom) + ' : ' + grp(sous) + ' gourdes</p>' +
      '<h3 class="f-rec">RÉCAPITULATIF DU MOIS</h3>' +
      '<table class="f-tab rec"><tbody><tr><td>Total bonbonnes vendues</td><td class="d">' + grp(bons) + '</td></tr><tr class="tg"><td>TOTAL GÉNÉRAL</td><td class="d">' + grp(sous) + ' gourdes</td></tr></tbody></table>' +
      '<div class="f-sig"><div class="trait"></div><b>Francesse Gabriel</b><span>Secrétaire</span></div>';
  }
  $('#f-ent').addEventListener('input', function (e) { FI.entreprise = e.target.value; drawFiche(); });
  $('#f-per').addEventListener('input', function (e) { FI.periode = e.target.value; drawFiche(); });
  $('#f-add').onclick = function () { FI.lignes.push(newLine('p25')); drawLignes(); drawFiche(); };
  $('#f-new').onclick = function () { if (confirm('Kòmanse yon nouvo fich ?')) newFiche(); };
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
  $('#f-save').onclick = function () {
    if (!FI.entreprise.trim()) { toast('Ekri non antrepriz la.'); return; }
    if (!FI.lignes.some(function (l) { return n(l.q) > 0; })) { toast('Ajoute omwen yon pwodwi ak kantite.'); return; }
    FI.id = FI.id || Date.now().toString(36);
    var F = ls.get('cg_fiches', {}); F[FI.id] = FI; ls.set('cg_fiches', F); toast('Fich la anrejistre');
  };
  $('#f-print').onclick = function () {
    if (!FI.entreprise.trim()) { toast('Ekri non antrepriz la.'); return; }
    var t = document.title; document.title = 'FICHE_DE_VENTE_' + FI.entreprise.trim().replace(/\s+/g, '_');
    window.print(); setTimeout(function () { document.title = t; }, 1500);
  };
  ENTER.fich = function () { if (!FI) newFiche(); };

  /* ---------- Historique ---------- */
  var hTab = 'rapo';
  function renderH() {
    var m = $('#h-mois').value || iso(new Date()).slice(0, 7), box = $('#h-liste'), res = $('#h-resume');
    $$('#h-tabs button').forEach(function (b) { b.classList.toggle('on', b.dataset.tab === hTab); });
    if (hTab === 'rapo') {
      var L = Object.values(ls.get('cg_rapports', {})).filter(function (d) { return d.date.slice(0, 7) === m; }).sort(function (a, b) { return b.date.localeCompare(a.date); });
      var gal = 0, tg = 0, bon = 0;
      L.forEach(function (d) { var c = calcR(d); gal += c.gal; tg += c.totG; bon += c.bon; });
      res.innerHTML = '<div><b>' + L.length + '</b><span>rapò</span></div><div><b>' + grp(gal) + '</b><span>galon vann</span></div><div><b>' + G(tg + bon) + '</b><span>total jeneral</span></div>';
      box.innerHTML = L.length ? L.map(function (d) {
        var c = calcR(d);
        return '<div class="item"><div class="it-t"><b>' + dmy(d.date) + '</b><span>' + G(c.totG + c.bon) + '</span></div>' +
          '<p>' + grp(c.gal) + ' galon (' + G(c.totG) + '), bonbòn ' + G(c.bon) + '</p>' +
          '<div class="acts"><button data-act="xl" data-id="' + d.date + '">Excel</button><button data-act="edit" data-id="' + d.date + '">Modifye</button><button data-act="del" data-id="' + d.date + '" class="rouj">Efase</button></div></div>';
      }).join('') : '<p class="vid">Pa gen rapò pou mwa sa a.</p>';
    } else {
      var Fs = Object.values(ls.get('cg_fiches', {})).filter(function (f) { return f.date.slice(0, 7) === m; }).sort(function (a, b) { return b.date.localeCompare(a.date); });
      res.innerHTML = '<div><b>' + Fs.length + '</b><span>fich</span></div><div><b>' + G(Fs.reduce(function (s, f) { return s + totF(f); }, 0)) + '</b><span>total</span></div>';
      box.innerHTML = Fs.length ? Fs.map(function (f) {
        return '<div class="item"><div class="it-t"><b>' + esc(f.entreprise) + '</b><span>' + G(totF(f)) + '</span></div>' +
          '<p>' + esc(f.periode) + ', ' + dmy(f.date) + '</p>' +
          '<div class="acts"><button data-act="open" data-id="' + f.id + '">Louvri</button><button data-act="del" data-id="' + f.id + '" class="rouj">Efase</button></div></div>';
      }).join('') : '<p class="vid">Pa gen fich pou mwa sa a.</p>';
    }
  }
  $('#h-mois').addEventListener('change', renderH);
  $('#h-tabs').addEventListener('click', function (e) { var b = e.target.closest('button[data-tab]'); if (b) { hTab = b.dataset.tab; renderH(); } });
  $('#h-liste').addEventListener('click', function (e) {
    var b = e.target.closest('button[data-act]'); if (!b) return;
    var id = b.dataset.id, a = b.dataset.act;
    if (hTab === 'rapo') {
      var R = ls.get('cg_rapports', {});
      if (a === 'xl') exporterR(R[id]).catch(function (x) { toast('Erè Excel: ' + (x.message || x)); });
      else if (a === 'edit') { go('rapo'); chargerDate(id); }
      else if (a === 'del' && confirm('Efase rapò ' + dmy(id) + ' ?')) { delete R[id]; ls.set('cg_rapports', R); renderH(); }
    } else {
      var F = ls.get('cg_fiches', {});
      if (a === 'open') { FI = JSON.parse(JSON.stringify(F[id])); go('fich'); fillFiche(); }
      else if (a === 'del' && confirm('Efase fich sa a ?')) { delete F[id]; ls.set('cg_fiches', F); renderH(); }
    }
  });
  ENTER.istwo = function () { if (!$('#h-mois').value) $('#h-mois').value = iso(new Date()).slice(0, 7); renderH(); };

  /* ---------- Démarrage ---------- */
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(function () {});
  lockInit(false);
})();
