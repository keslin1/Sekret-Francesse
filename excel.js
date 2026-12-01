// Génère le rapport JOUR (Excel) dans le navigateur, avec JSZip.
// d = { date:Date, mOuv, mFerm, prix, cash, o25,o50,o100, v25,v50a,v50b,v100, pr:{p25,p50a,p50b,p100} }
const ORANGE = 'F4B084', GREEN = '92D050', BLUE = '3366FF', GOLD = 'BF9000', PALE = 'E2F0D9';
const HTG = '_([$HTG]\\ * #,##0.00_);_([$HTG]\\ * \\(#,##0.00\\);_([$HTG]\\ * "-"??_);_(@_)';
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const r2 = (x) => Math.round(x * 100) / 100;
const BOX = '<border><left style="thin"><color auto="1"/></left><right style="thin"><color auto="1"/></right><top style="thin"><color auto="1"/></top><bottom style="thin"><color auto="1"/></bottom><diagonal/></border>';

function Styles() {
  const fonts = [], fmts = [], xfs = [];
  const fills = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>'];
  const borders = ['<border><left/><right/><top/><bottom/><diagonal/></border>', BOX];
  const idx = (a, x) => { let i = a.indexOf(x); if (i < 0) { a.push(x); i = a.length - 1; } return i; };
  const get = ({ fill, b, sz = 11, h, box, fmt }) => {
    const f = idx(fonts, `<font>${b ? '<b/>' : ''}<sz val="${sz}"/><color rgb="FF000000"/><name val="Calibri"/></font>`);
    const fl = fill ? idx(fills, `<fill><patternFill patternType="solid"><fgColor rgb="FF${fill}"/><bgColor indexed="64"/></patternFill></fill>`) : 0;
    const nf = typeof fmt === 'number' ? fmt : fmt ? 164 + idx(fmts, fmt) : 0;
    return idx(xfs, `<xf numFmtId="${nf}" fontId="${f}" fillId="${fl}" borderId="${box ? 1 : 0}" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="${h || 'general'}" vertical="center" wrapText="1"/></xf>`);
  };
  const xml = () => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${fmts.length ? `<numFmts count="${fmts.length}">${fmts.map((f, i) => `<numFmt numFmtId="${164 + i}" formatCode="${esc(f)}"/>`).join('')}</numFmts>` : ''}<fonts count="${fonts.length}">${fonts.join('')}</fonts><fills count="${fills.length}">${fills.join('')}</fills><borders count="${borders.length}">${borders.join('')}</borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${xfs.length}">${xfs.join('')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
  return { get, xml };
}

async function makeXlsx(d) {
  const PRIX = Object.assign({ p25: 2500, p50a: 5000, p50b: 6000, p100: 10000 }, d.pr || {});
  const S = Styles(); S.get({});
  const st = {
    title: S.get({ fill: BLUE, b: 1, sz: 26, h: 'center', box: 1 }),
    dateL: S.get({ fill: GREEN, b: 1, sz: 14, h: 'center', box: 1 }),
    dateV: S.get({ fill: PALE, b: 1, sz: 16, h: 'center', box: 1 }),
    band: S.get({ fill: GREEN, b: 1, sz: 24, h: 'center', box: 1 }),
    hOr: S.get({ fill: ORANGE, b: 1, h: 'center', box: 1 }),
    hOrBig: S.get({ fill: ORANGE, b: 1, sz: 16, h: 'center', box: 1 }),
    gold: S.get({ fill: GOLD, b: 1, h: 'center', box: 1 }),
    goldN: S.get({ fill: GOLD, h: 'center', box: 1 }),
    goldH: S.get({ fill: GOLD, h: 'center', box: 1, fmt: HTG }),
    lab: S.get({ b: 1, h: 'center', box: 1 }),
    num: S.get({ h: 'center', box: 1 }),
    hWh: S.get({ b: 1, sz: 14, h: 'center', box: 1 }),
    grL: S.get({ fill: GREEN, b: 1, h: 'center', box: 1 }),
    grN: S.get({ fill: GREEN, h: 'center', box: 1 }),
    grM: S.get({ fill: GREEN, h: 'center', box: 1, fmt: HTG }),
    totL: S.get({ b: 1, sz: 14, h: 'right' }),
    totV: S.get({ b: 1, sz: 14, box: 1, fmt: HTG }),
  };

  const rows = {}, heights = {}, merges = [];
  const put = (ref, v, s, f) => { const m = /^([A-Z]+)(\d+)$/.exec(ref); (rows[m[2]] = rows[m[2]] || {})[m[1]] = { v, s, f }; };
  const band = (r, c2, text, s, h) => { 'ABCDEFG'.slice(0, 'ABCDEFG'.indexOf(c2) + 1).split('').forEach((c, i) => put(c + r, i ? '' : text, s)); merges.push(`A${r}:${c2}${r}`); heights[r] = h; };
  const ESPACE = 16;

  const gal = r2(d.mFerm - d.mOuv);
  const v50 = d.v50a + d.v50b;

  // Titre et date (une seule fois, en haut)
  band(1, 'F', 'RAPPORT VENTE CLEAR GAS - JOURNALIER', st.title, 48);
  const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
  const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const jr = JOURS[d.date.getDay()];
  const dateLongue = `${jr[0].toUpperCase()}${jr.slice(1)} ${d.date.getDate()} ${MOIS[d.date.getMonth()]} ${d.date.getFullYear()}`;
  put('A2', 'DATE', st.dateL);
  'BCDEF'.split('').forEach((c, i) => put(c + 2, i ? '' : dateLongue, st.dateV));
  merges.push('B2:F2'); heights[2] = 32; heights[3] = ESPACE;

  // Tableau 1 : Micro centre Bero
  band(4, 'F', 'MICRO CENTRE BERO', st.band, 39);
  ['Compteur', 'Meter d’ouverture', 'Meter de fermeture', 'Gallons vendus', 'Prix du gallon', 'Total'].forEach((t, i) => put('ABCDEF'[i] + 5, t, st.hOr));
  if (d.cash > 0) put('G5', `VENTE CASH = ${String(Math.round(d.cash)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} GDS`, st.hOr);
  heights[5] = 24;
  put('A6', 'Relevé journalier', st.gold);
  put('B6', d.mOuv, st.goldN); put('C6', d.mFerm, st.goldN);
  put('D6', gal, st.goldN, 'C6-B6'); put('E6', d.prix, st.goldN);
  put('F6', r2(gal * d.prix), st.goldH, 'D6*E6'); heights[6] = 24; heights[7] = ESPACE;

  // Tableau 2 : Stock Clear Gas (largeur A:D)
  band(8, 'D', 'STOCK CLEAR GAS', st.band, 39);
  const g50 = d.v50a > 0 && d.v50b > 0 ? '10 et 13 gallons' : d.v50b > 0 ? '13 gallons' : '10 gallons';
  ['Format', '5 gallons', g50, '20 gallons'].forEach((t, i) => put('ABCD'[i] + 9, t, st.hOrBig));
  heights[9] = 39;
  put('A10', 'Bonbonnes disponibles à l’ouverture', st.lab);
  put('A11', 'Bonbonnes vendues', st.lab);
  put('A12', 'Bonbonnes disponibles à la fermeture', st.lab);
  [[d.o25, d.v25], [d.o50, v50], [d.o100, d.v100]].forEach(([o, v], i) => {
    const c = 'BCD'[i];
    put(c + 10, o, st.num); put(c + 11, v, st.num); put(c + 12, o - v, st.num, `${c}10-${c}11`);
  });
  heights[10] = heights[11] = heights[12] = 35.25; heights[13] = ESPACE;

  // Tableau 3 : Vente de bonbonnes (largeur A:D, lignes 50 lbs seulement si remplies)
  band(14, 'D', 'VENTE DE BONBONNES', st.band, 39);
  ['', 'Quantité', 'Prix', 'Sous-total'].forEach((t, i) => put('ABCD'[i] + 15, t, st.hWh));
  heights[15] = 30;
  const L = [
    ['Vente de bonbonnes de 25 lbs (5 gallons)', d.v25, PRIX.p25, 'B11', true],
    ['Vente de bonbonnes de 50 lbs (10 gallons)', d.v50a, PRIX.p50a, null, d.v50a > 0],
    ['Vente de bonbonnes de 50 lbs (13 gallons)', d.v50b, PRIX.p50b, null, d.v50b > 0],
    ['Vente de bonbonnes de 100 lbs (20 gallons)', d.v100, PRIX.p100, 'D11', true],
  ].filter((l) => l[4]);
  let r = 16, tot = 0;
  L.forEach(([lab, q, p, fq]) => {
    tot += q * p;
    put('A' + r, lab, st.grL); put('B' + r, q, st.grN, fq); put('C' + r, p, st.grM);
    put('D' + r, q * p, st.grM, `B${r}*C${r}`); heights[r] = 30; r++;
  });
  put('C' + r, 'Total', st.totL); put('D' + r, tot, st.totV, `SUM(D16:D${r - 1})`); heights[r] = 30;

  // Chaînes partagées (compatibles avec tous les lecteurs)
  const SS = [], ssMap = {};
  const si = (t) => { if (!(t in ssMap)) { ssMap[t] = SS.length; SS.push(t); } return ssMap[t]; };
  const cell = (ref, { v, s, f }) => {
    if (v === '' || v === undefined) return `<c r="${ref}" s="${s}"/>`;
    if (typeof v === 'number') return `<c r="${ref}" s="${s}">${f ? `<f>${f}</f>` : ''}<v>${v}</v></c>`;
    return `<c r="${ref}" s="${s}" t="s"><v>${si(v)}</v></c>`;
  };
  const sheetData = Object.keys(rows).map(Number).sort((a, b) => a - b).map((n) => `<row r="${n}"${heights[n] ? ` ht="${heights[n]}" customHeight="1"` : ''}>${Object.keys(rows[n]).sort().map((c) => cell(c + n, rows[n][c])).join('')}</row>`).join('');
  const W = [44, 18.3, 18.7, 22, 18.4, 22, 30];
  const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const sheet = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="${NS}"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView workbookViewId="0"/></sheetViews><sheetFormatPr defaultRowHeight="15"/><cols>${W.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${sheetData}</sheetData><mergeCells count="${merges.length}">${merges.map((m) => `<mergeCell ref="${m}"/>`).join('')}</mergeCells><pageMargins left="0.5" right="0.5" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup orientation="portrait" fitToWidth="1" fitToHeight="1"/></worksheet>`;

  const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const P = 'http://schemas.openxmlformats.org/package/2006/relationships';
  const O = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
  const zip = new JSZip();
  zip.file('[Content_Types].xml', `${X}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${O}.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${O}.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="${O}.styles+xml"/><Override PartName="/xl/sharedStrings.xml" ContentType="${O}.sharedStrings+xml"/></Types>`);
  zip.file('_rels/.rels', `${X}<Relationships xmlns="${P}"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`);
  zip.file('xl/workbook.xml', `${X}<workbook xmlns="${NS}" xmlns:r="${R}"><sheets><sheet name="JOUR" sheetId="1" r:id="rId1"/></sheets><calcPr fullCalcOnLoad="1"/></workbook>`);
  zip.file('xl/_rels/workbook.xml.rels', `${X}<Relationships xmlns="${P}"><Relationship Id="rId1" Type="${R}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${R}/styles" Target="styles.xml"/><Relationship Id="rId3" Type="${R}/sharedStrings" Target="sharedStrings.xml"/></Relationships>`);
  zip.file('xl/styles.xml', S.xml());
  zip.file('xl/worksheets/sheet1.xml', sheet);
  zip.file('xl/sharedStrings.xml', `${X}<sst xmlns="${NS}" count="${SS.length}" uniqueCount="${SS.length}">${SS.map((t) => `<si><t xml:space="preserve">${esc(t)}</t></si>`).join('')}</sst>`);
  return zip.generateAsync({ type: 'blob', mimeType: `${O}.sheet` });
}
window.makeXlsx = makeXlsx;
