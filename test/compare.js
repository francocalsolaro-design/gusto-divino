// Confronta i risultati del motore con i valori calcolati da LibreOffice sullo stesso file.
const fs = require('fs'), zlib = require('zlib');
const O = require('../js/ods.js'), E = require('../js/engine.js');
const [odsPath, loPath, today] = process.argv.slice(2);
const LO = JSON.parse(fs.readFileSync(loPath, 'utf8'));
let ok = 0, bad = 0, errDiv = 0; const fails = [];
const cn = O.colNum, col = O.colName;
function norm(v) { if (v === null || v === undefined) return ''; if (typeof v === 'object' && v.testo !== undefined) return v.testo; return v; }
function check(sheet, ref, mine) {
  if (!(ref in LO[sheet])) { fails.push(`${sheet}!${ref}: cella non trovata in LO`); bad++; return; }
  let lo = LO[sheet][ref]; let m = norm(mine);
  if (typeof lo === 'string' && typeof m === 'string') {
    const a = lo.replace(/(\d)\.(\d)/g, '$1,$2'), b = m;
    if (a === b) { ok++; return; }
  } else if (typeof lo === 'number' && typeof m === 'number') {
    if (Math.abs(lo - m) <= 1e-6 * Math.max(1, Math.abs(lo))) { ok++; return; }
  } else if (lo === '' && m === '') { ok++; return; }
  else if (lo === null && m === '') { errDiv++; ok++; return; } // nel file: errore #DIV/0!, nell'app cella vuota
  bad++; if (fails.length < 60) fails.push(`${sheet}!${ref}: LO=${JSON.stringify(lo)} app=${JSON.stringify(m)}`);
}
(async () => {
  const sheets = await O.readOdsFile(fs.readFileSync(odsPath), async (d) => zlib.inflateRawSync(Buffer.from(d)));
  const { db, report } = O.importGusto(sheets);
  console.log('Import:', JSON.stringify(report).slice(0, 300));
  const e = E.createEngine(db, today);
  const Y = 2027;
  // Registro
  const reg = e.registroAnno(Y);
  reg.rows.forEach((r, i) => { const R = 6 + i; for (const k of 'CDEGHIJKMN') check('Registro', k + R, r[k]); });
  for (const k of 'BCDEFGHIJKLMN') check('Registro', k + 3, reg.tot[k]);
  // Contatori
  const cmap = { PET: ['D', 'E'], '2Palme': ['F', 'G'], Sarmenti: ['H', 'I'], Distillati: ['J', 'K'], "'26": ['L', 'M'], "'27": ['N', 'O'], Varie: ['P', 'Q'] };
  reg.rows.forEach((r, i) => { const R = 19 + i; const c = e.contatori(r.A); check('Contatori', 'B' + R, c.B); check('Contatori', 'C' + R, c.C); check('Contatori', 'R' + R, c.R); check('Contatori', 'S' + R, c.S);
    for (const m of E.MAGS) { check('Contatori', cmap[m][0] + R, c.per[m].inc); check('Contatori', cmap[m][1] + R, c.per[m].gua); } });
  // Dashboard
  const d = e.dashboard(Y);
  for (const k of ['C6', 'E6', 'G6', 'I6', 'K6', 'M6', 'C9', 'E9', 'G9', 'I9', 'K9', 'M9', 'C10']) check('Dashboard', k, d.anno[k]);
  for (const k of ['C13', 'E13', 'G13', 'I13', 'K13', 'M13', 'C14', 'E14', 'G14', 'I14', 'K14', 'M14']) check('Dashboard', k, d.mese[k]);
  d.mesi.forEach((m, i) => { for (const k of 'CDEFGHIJKLMNOPQR') check('Dashboard', k + (17 + i), m[k]); });
  for (const k of 'CDEFGJKMNOQR') check('Dashboard', k + 29, d.totMesi[k]);
  d.settimana.forEach((s, i) => { for (const k of 'CDEFG') check('Dashboard', k + (33 + i), s[k]); });
  for (const k of ['C43', 'E43', 'G43', 'I43', 'K43']) check('Dashboard', k, d.costi[k]);
  d.costi.mesi.forEach((m, i) => { for (const k of 'CDEFG') check('Dashboard', k + (47 + i), m[k]); });
  d.costi.categorie.forEach((c, i) => { check('Dashboard', 'I' + (47 + i), c.categoria); check('Dashboard', 'J' + (47 + i), c.B); });
  for (const k of ['C59', 'D59', 'E59', 'F59', 'G59']) if (k in LO.Dashboard) check('Dashboard', k, d.costi.tot[k[0]]);
  for (const k of ['C63', 'E63', 'G63', 'I63', 'K63']) check('Dashboard', k, d.fatt[k]);
  d.fatt.mesi.forEach((m, i) => { const R = 67 + i; check('Dashboard', 'C' + R, m.C); m.forn.forEach((v, j) => check('Dashboard', 'DEF'[j] + R, v)); check('Dashboard', 'G' + R, m.G); check('Dashboard', 'H' + R, m.H); check('Dashboard', 'I' + R, m.I); });
  for (const [k, v] of [['C79', d.fatt.tot.C], ['D79', d.fatt.tot.forn[0]], ['E79', d.fatt.tot.forn[1]], ['F79', d.fatt.tot.forn[2]], ['G79', d.fatt.tot.G], ['H79', d.fatt.tot.H], ['I79', d.fatt.tot.I]]) if (k in LO.Dashboard) check('Dashboard', k, v);
  d.fatt.pesi.forEach((p, i) => { check('Dashboard', 'L' + (67 + i), p.peso); });
  // Magazzino
  for (const B of O.BLOCCHI) {
    const mz = e.magazzino(B.mag);
    const rowsByName = new Map(mz.rows.map((r) => [r.nome, r]));
    for (let R = B.a; R <= B.b; R++) {
      const nameCell = sheets.Magazzino.get(R) && sheets.Magazzino.get(R).get(1); if (!nameCell || !nameCell.v) continue;
      const r = rowsByName.get(nameCell.v);
      for (const k of 'DEFGIJLMNOPQ') check('Magazzino', k + R, r[k]);
    }
    for (const k of 'CDEFGQ') check('Magazzino', k + (B.h + 2), mz.tot[k]);
  }
  // Controllo
  const c = e.controllo(Y);
  c.sit.forEach((s, i) => { for (const k of 'CDEFGHIJKLM') check('Controllo', k + (6 + i), s[k]); });
  for (const k of 'CDEFGHILM') check('Controllo', k + 14, c.tot[k]);
  c.mesi.forEach((m, i) => { const R = 18 + i; E.MAGS.forEach((mg, j) => check('Controllo', 'CDEFGHI'[j] + R, m.per[mg])); check('Controllo', 'J' + R, m.J); check('Controllo', 'K' + R, m.K); });
  check('Controllo', 'J30', c.totJ); check('Controllo', 'K30', c.totK);
  // Report
  const rp = e.report(Y, 3);
  const starts = [{ r0: 7, tot: 19 }, { r0: 27, tot: 39 }, { r0: 47, tot: 59 }];
  rp.blocks.forEach((b, bi) => {
    const st = starts[bi];
    b.refs.forEach((ref, j) => { const c0 = cn('C') + 4 * j; if (!ref.trovato) return;
      ref.mesi.forEach((m, i) => { check('Report', col(c0) + (st.r0 + i), m.pz); check('Report', col(c0 + 1) + (st.r0 + i), m.litri); check('Report', col(c0 + 2) + (st.r0 + i), m.inc); check('Report', col(c0 + 3) + (st.r0 + i), m.gua); });
      check('Report', col(c0) + st.tot, ref.tot.pz); check('Report', col(c0 + 1) + st.tot, ref.tot.litri); check('Report', col(c0 + 2) + st.tot, ref.tot.inc); check('Report', col(c0 + 3) + st.tot, ref.tot.gua);
      check('Report', col(c0) + (st.tot + 1), ref.quota.pz); check('Report', col(c0 + 2) + (st.tot + 1), ref.quota.inc);
      check('Report', col(c0 + 2) + (st.tot + 2), ref.alLitroInc); check('Report', col(c0 + 3) + (st.tot + 2), ref.alLitroGua); });
    const t0 = cn('C') + 4 * b.refs.length;
    b.mesi.forEach((m, i) => { check('Report', col(t0) + (st.r0 + i), m.pz); check('Report', col(t0 + 1) + (st.r0 + i), m.litri); check('Report', col(t0 + 2) + (st.r0 + i), m.inc); check('Report', col(t0 + 3) + (st.r0 + i), m.gua); });
    check('Report', col(t0 + 2) + (st.tot + 2), b.alLitroInc); check('Report', col(t0 + 3) + (st.tot + 2), b.alLitroGua);
  });
  rp.top.forEach((t, i) => { check('Report', 'C' + (68 + i), t.nome); check('Report', 'F' + (68 + i), t.pz); check('Report', 'G' + (68 + i), t.litri); });
  rp.bottom.forEach((t, i) => { check('Report', 'I' + (68 + i), t.nome); check('Report', 'L' + (68 + i), t.pz); check('Report', 'M' + (68 + i), t.litri); });
  rp.petBox.forEach((m, i) => { const R = 76 + i; check('Report', 'C' + R, m.pz); check('Report', 'D' + R, m.litri); check('Report', 'E' + R, m.litriPET); check('Report', 'F' + R, m.litriBox); check('Report', 'G' + R, m.pz3); check('Report', 'H' + R, m.pz5); });
  const vg = e.venditeGiorno('2027-03-15');
  const pet = vg.blocchi[0];
  pet.rows.forEach((r, i) => { const R = 94 + i; check('Report', 'B' + R, r.nome); check('Report', 'C' + R, r.pz); check('Report', 'D' + R, r.litri); check('Report', 'E' + R, r.prezzo); check('Report', 'F' + R, r.inc); check('Report', 'G' + R, r.gua); check('Report', 'H' + R, r.om); check('Report', 'I' + R, r.costoOm); });
  check('Report', 'C114', pet.tot.pz); check('Report', 'D114', pet.tot.litri); check('Report', 'F114', vg.contPET.inc); check('Report', 'G114', vg.contPET.gua); check('Report', 'I114', pet.tot.costoOm);
  // Vendite
  check('Vendite', 'C7', vg.incasso); check('Vendite', 'E7', vg.guadagno); check('Vendite', 'G7', vg.pezzi); check('Vendite', 'I7', vg.costoOmaggi);
  const totRows = { '2Palme': 26, Sarmenti: 45, Distillati: 64, "'26": 83, "'27": 102, Varie: 121, Promo: 140 };
  for (const b of vg.blocchi.slice(1)) { const R = totRows[b.mag]; check('Vendite', 'C' + R, b.tot.pz); check('Vendite', 'E' + R, b.tot.inc); check('Vendite', 'F' + R, b.tot.gua); check('Vendite', 'G' + R, b.tot.om); check('Vendite', 'H' + R, b.tot.costoOm);
    b.rows.slice(0, 15).forEach((r, i) => { const RR = R - 15 + i; check('Vendite', 'B' + RR, r.nome); check('Vendite', 'C' + RR, r.pz); check('Vendite', 'D' + RR, r.prezzo); check('Vendite', 'E' + RR, r.inc); check('Vendite', 'F' + RR, r.gua); check('Vendite', 'G' + RR, r.om); check('Vendite', 'H' + RR, r.costoOm); }); }
  // Costi
  const k = e.costiAnno(Y);
  for (const key of ['A5', 'E5', 'I5', 'M5', 'Q5', 'U5']) check('Costi', key, k[key]);
  const byVoce = new Map(k.rows.map((r) => [r.voce, r]));
  for (let R = 9; R <= 38; R++) { const n = sheets.Costi.get(R) && sheets.Costi.get(R).get(1); if (!n || !n.v) continue; const r = byVoce.get(n.v); for (const kk of ['AC', 'AD', 'AE', 'AF', 'AG']) check('Costi', kk + R, r[kk]); }
  for (let i = 0; i < 12; i++) { const c0 = col(5 + 2 * i); check('Costi', c0 + 39, k.meseTot[i]); check('Costi', c0 + 40, k.mesePag[i]); check('Costi', c0 + 41, k.meseDaPagare[i]); }
  k.categorie.forEach((c, i) => { check('Costi', 'B' + (45 + i), c.B); check('Costi', 'C' + (45 + i), c.C); check('Costi', 'E' + (45 + i), c.E); });
  // Fatture
  const f = e.fatture(Y);
  for (const key of ['A5', 'C5', 'E5', 'G5', 'I5']) check('Fatture', key, f[key]);
  f.righe.forEach((r) => check('Fatture', 'H' + r.rigaOriginale, r.stato));
  f.mesi.forEach((m, i) => { const R = 9 + i; for (const kk of 'MNOPQ') check('Fatture', kk + R, m[kk]); m.forn.forEach((v, j) => check('Fatture', 'RST'[j] + R, v)); check('Fatture', 'U' + R, m.U); });
  // Calcolatrice
  const cr = E.calcolatrice(db.calcolatrice);
  for (const key of ['C9', 'C10', 'C11', 'C12', 'C13', 'F7', 'F9', 'F10', 'C18', 'C19', 'C20', 'C21', 'F18', 'F19', 'F20', 'F21', 'C27', 'C29', 'F28', 'F29']) check('Calcolatrice', key, cr[key]);
  console.log(`Celle verificate: ${ok + bad}  coincidenti: ${ok}  diverse: ${bad}  (di cui ${errDiv} errori #DIV/0! del file mostrati vuoti)`);
  fails.forEach((x) => console.log('  ' + x));
  process.exit(bad ? 1 : 0);
})();
