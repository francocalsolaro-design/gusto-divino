/* Gusto Divino – motore di calcolo.
   Riproduce le formule del file GustoDivino.ods (versione 12/12/2026).
   Convenzione: null = cella vuota (""), numeri = valori. */
(function (root) {
  'use strict';

  const MAGS = ['PET', '2Palme', 'Sarmenti', 'Distillati', "'26", "'27", 'Varie'];
  const ALL_MAGS = MAGS.concat(['Promo']);
  const MESI = ['Gennaio', 'Febbraio', 'Marzo', 'Aprile', 'Maggio', 'Giugno', 'Luglio', 'Agosto', 'Settembre', 'Ottobre', 'Novembre', 'Dicembre'];
  const GIORNI = ['Lunedì', 'Martedì', 'Mercoledì', 'Giovedì', 'Venerdì', 'Sabato', 'Domenica'];
  const CATEGORIE = ['Locale', 'Utenze', 'Fiscale e contributi', 'Banca e POS', 'Servizi', 'Marketing', 'Materiali', 'Varie'];

  // ---------- date (UTC, nessun problema di ora legale) ----------
  const DAY = 86400000;
  function iso(d) { return new Date(d).toISOString().slice(0, 10); }
  function parse(s) { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); }
  function mkDate(y, m, d) { return Date.UTC(y, m - 1, d); } // come DATE() di Calc: gestisce lo sforamento
  function ymd(s) { const [y, m, d] = s.split('-').map(Number); return { y, m, d }; }
  function daysInMonth(y, m) { return new Date(Date.UTC(y, m, 0)).getUTCDate(); }
  function weekday2(s) { const w = new Date(parse(s)).getUTCDay(); return w === 0 ? 7 : w; } // WEEKDAY(;2)
  function daysOfYear(y) { const out = []; for (let t = mkDate(y, 1, 1); t < mkDate(y + 1, 1, 1); t += DAY) out.push(iso(t)); return out; }

  const isNum = (v) => typeof v === 'number' && isFinite(v);
  const N = (v) => (isNum(v) ? v : 0);
  const sum = (a) => a.reduce((s, v) => s + N(v), 0);

  function createEngine(db, todayISO) {
    const today = todayISO || iso(Date.now());
    const T = parse(today), TY = ymd(today);
    const settings = db.settings;
    const products = db.products || [];
    const byId = new Map(products.map((p) => [p.id, p]));

    // ---------- Magazzino: prezzi ----------
    function magSettings(mag) { return (settings.magazzini && settings.magazzini[mag]) || { iva: 0.22, ricarico: 0.4, soglia: 0.3 }; }
    const priceCache = new Map();
    function prices(p) {
      if (priceCache.has(p.id)) return priceCache.get(p.id);
      const s = magSettings(p.mag);
      const H = isNum(p.prezzoAcquisto) ? p.prezzoAcquisto : null;
      const K = isNum(p.prezzoVendita) ? p.prezzoVendita : null;
      const I = H === null ? null : H * (1 + s.iva);
      const J = H === null ? null : I * (1 + s.ricarico);
      const L = (K === null || H === null) ? null : K - I;
      const M = (K === null || H === null || H === 0) ? null : (K - I) / I;
      const Nn = (K === null || K === 0 || H === null) ? null : (K - I) / K;
      const r = { H, I, J, K, L, M, N: Nn, K0: N(K), L0: N(L), I0: N(I) };
      priceCache.set(p.id, r);
      return r;
    }
    // magazzino a cui si sommano le vendite (Promo -> magazzino di appartenenza, vuoto -> Varie)
    function contMag(p) {
      if (p.mag !== 'Promo') return p.mag;
      const a = p.appartenenza || '';
      return a === '' ? 'Varie' : a;
    }
    function productsOf(mag) { return products.filter((p) => p.mag === mag && p.nome); }

    // ---------- Scarico ----------
    const scarico = db.scarico || {};
    function venduteGiorno(date) { return (scarico[date] && scarico[date].v) || {}; }
    function omaggiGiorno(date) { return (scarico[date] && scarico[date].o) || {}; }
    // totali per prodotto (tutte le date)
    const totV = new Map(), totO = new Map();
    for (const d of Object.keys(scarico)) {
      for (const [pid, q] of Object.entries(scarico[d].v || {})) totV.set(pid, (totV.get(pid) || 0) + N(q));
      for (const [pid, q] of Object.entries(scarico[d].o || {})) totO.set(pid, (totO.get(pid) || 0) + N(q));
    }
    const totCarichi = new Map();
    for (const c of db.carichi || []) for (const [pid, q] of Object.entries(c.righe || {})) totCarichi.set(pid, (totCarichi.get(pid) || 0) + N(q));

    function productRow(p) {
      const pr = prices(p);
      const C = N(p.scorteIniziali);
      const D = totCarichi.get(p.id) || 0;
      const E = totV.get(p.id) || 0;
      const F = totO.get(p.id) || 0;
      const G = C + D - E - F;
      const O = (C + G) / 2;
      const P = O <= 0 ? null : E / O;
      const Q = pr.H === null ? null : G * pr.I;
      const s = magSettings(p.mag);
      return Object.assign({ id: p.id, nome: p.nome, C, D, E, F, G, O, P, Q,
        rossoGiacenza: G < 0,
        aranciaPrezzo: pr.K !== null && pr.J !== null && pr.K < pr.J,
        rossoGuadagno: isNum(pr.L) && pr.L < 0,
        aranciaMarkup: isNum(pr.M) && pr.M < s.soglia }, pr);
    }
    function magazzino(mag) {
      const rows = productsOf(mag).map(productRow);
      const tot = { C: sum(rows.map((r) => r.C)), D: sum(rows.map((r) => r.D)), E: sum(rows.map((r) => r.E)), F: sum(rows.map((r) => r.F)), G: sum(rows.map((r) => r.G)), Q: sum(rows.map((r) => r.Q)) };
      return { mag, rows, tot, settings: magSettings(mag) };
    }

    // ---------- Contatori ----------
    const contCache = new Map();
    function contatori(date) {
      if (contCache.has(date)) return contCache.get(date);
      const v = venduteGiorno(date), o = omaggiGiorno(date);
      const per = {}; for (const m of MAGS) per[m] = { inc: 0, gua: 0 };
      let R = 0, S = 0;
      for (const [pid, q] of Object.entries(v)) {
        const p = byId.get(pid); if (!p || !p.nome) continue;
        const m = contMag(p); if (!per[m]) continue;
        const pr = prices(p);
        per[m].inc += N(q) * pr.K0; per[m].gua += N(q) * pr.L0;
      }
      for (const [pid, q] of Object.entries(o)) {
        const p = byId.get(pid); if (!p || !p.nome) continue;
        const pr = prices(p);
        R += N(q) * pr.K0; S += N(q) * pr.I0;
      }
      const B = MAGS.reduce((s, m) => s + per[m].inc, 0);
      const C = MAGS.reduce((s, m) => s + per[m].gua, 0);
      const r = { per, B, C, R, S };
      contCache.set(date, r);
      return r;
    }

    // ---------- Registro ----------
    const giorni = db.giorni || {};
    const spesa = () => N(settings.spesaGestione);
    function registroRow(date) {
      const g = giorni[date] || {};
      const ct = contatori(date);
      const B = isNum(g.chiusura) ? g.chiusura : null;
      const F = isNum(g.sconti) ? g.sconti : null;
      const L = isNum(g.scontrini) ? g.scontrini : null;
      const D = ct.B - N(F);
      const C = B === null ? null : D - B;
      const E = ct.S;
      const G = ct.C - E - N(F);
      const H = (D === 0 && G === 0 && B === null) ? null : G - spesa();
      const I = D === 0 ? null : G / D * 100;
      const J = D === 0 ? null : N(H) / D * 100;
      const K = (D === 0 || C === null) ? null : C / D * 100;
      const M = N(L) === 0 ? null : D / L;
      const Nn = (N(F) === 0 || D + F === 0) ? null : F / (D + F) * 100;
      return { A: date, B, C, D, E, F, G, H, I, J, K, L, M, N: Nn, O: g.note || '' };
    }
    const yearCache = new Map();
    function registroAnno(y) {
      if (yearCache.has(y)) return yearCache.get(y);
      const rows = daysOfYear(y).map(registroRow);
      const S = (k) => sum(rows.map((r) => r[k]));
      const t = { B: S('B'), C: S('C'), D: S('D'), E: S('E'), F: S('F'), G: S('G'), H: S('H'), L: S('L') };
      t.I = t.D === 0 ? null : t.G / t.D * 100;
      t.J = t.D === 0 ? null : t.H / t.D * 100;
      t.K = t.D === 0 ? null : t.C / t.D * 100;
      t.M = t.L === 0 ? null : sum(rows.filter((r) => N(r.L) > 0).map((r) => r.D)) / t.L;
      t.N = t.D + t.F === 0 ? null : t.F / (t.D + t.F) * 100;
      const res = { rows, tot: t };
      yearCache.set(y, res);
      return res;
    }
    function rowsBetween(from, to) { // date ISO incluse, su tutti gli anni
      const out = [];
      for (let t = parse(from); t <= parse(to); t += DAY) out.push(registroRow(iso(t)));
      return out;
    }

    // ---------- Costi ----------
    function costiAnno(y) {
      const voci = (db.costi || []).filter((c) => c.voce);
      const rows = voci.map((c) => {
        const mesi = (c.anni && c.anni[y]) || [];
        const cell = (i) => mesi[i] || {};
        const imp = (i) => (isNum(cell(i).importo) ? cell(i).importo : null);
        const AC = sum([...Array(12).keys()].map(imp));
        const AD = [...Array(12).keys()].reduce((s, i) => s + (cell(i).pagatoIl ? N(imp(i)) : 0), 0);
        const stato = [...Array(12).keys()].map((i) => {
          const v = N(imp(i)); if (!(v > 0)) return '';
          if (cell(i).pagatoIl) return 'pagato';
          const due = mkDate(y, i + 1, isNum(c.giorno) ? c.giorno : 28);
          if (due < T) return 'scaduto';
          if (due - T <= 7 * DAY) return 'inscadenza';
          return '';
        });
        return { id: c.id, voce: c.voce, categoria: c.categoria || '', giorno: c.giorno, mesi: [...Array(12).keys()].map((i) => ({ importo: imp(i), pagatoIl: cell(i).pagatoIl || null })), AC, AD, AE: AC - AD, AF: AC / 12, AG: AC / 365, stato };
      });
      const meseTot = [...Array(12).keys()].map((i) => sum(rows.map((r) => r.mesi[i].importo)));
      const mesePag = [...Array(12).keys()].map((i) => rows.reduce((s, r) => s + (r.mesi[i].pagatoIl ? N(r.mesi[i].importo) : 0), 0));
      const A5 = sum(rows.map((r) => r.AC));
      const E5 = sum(rows.map((r) => r.AD));
      let M5 = 0;
      for (const r of rows) for (let i = 0; i < 12; i++) {
        const v = r.mesi[i].importo;
        if (N(v) > 0 && !r.mesi[i].pagatoIl && mkDate(y, i + 1, isNum(r.giorno) ? r.giorno : 28) < T) M5 += v;
      }
      const categorie = CATEGORIE.map((cat) => {
        const B = sum(rows.filter((r) => r.categoria === cat).map((r) => r.AC));
        return { categoria: cat, B, C: A5 === 0 ? null : B / A5, E: B / 12 };
      });
      return { rows, meseTot, mesePag, meseDaPagare: meseTot.map((v, i) => v - mesePag[i]), A5, E5, I5: A5 - E5, M5, Q5: A5 / 365, U5: A5 / 12, categorie };
    }

    // ---------- Fatture ----------
    function statoFattura(f) {
      if (!isNum(f.importo)) return null;
      if (f.pagatoIl) return 'Pagato';
      if (!f.scadenza) return 'Da pagare';
      const s = parse(f.scadenza);
      if (s < T) return 'SCADUTA';
      if (s - T <= 7 * DAY) return 'In scadenza';
      return 'Da pagare';
    }
    function fatture(y) {
      const all = db.fatture || [];
      const fs = settings.fornitoriSeguiti || [];
      const A5 = sum(all.map((f) => f.importo));
      const C5 = sum(all.filter((f) => f.pagatoIl).map((f) => f.importo));
      const G5 = sum(all.filter((f) => f.scadenza && !f.pagatoIl && parse(f.scadenza) < T).map((f) => f.importo));
      const I5 = all.filter((f) => isNum(f.importo)).length;
      const inY = all.filter((f) => f.data && ymd(f.data).y === y);
      const mesi = [...Array(12).keys()].map((i) => {
        const r = inY.filter((f) => ymd(f.data).m === i + 1);
        const O = sum(r.map((f) => f.importo));
        const P = sum(r.filter((f) => f.pagatoIl).map((f) => f.importo));
        const forn = fs.map((n) => sum(r.filter((f) => f.fornitore === n).map((f) => f.importo)));
        return { M: sum(r.filter((f) => f.tipo === 'Fattura').map((f) => f.importo)), N: sum(r.filter((f) => f.tipo === 'Scontrino').map((f) => f.importo)), O, P, Q: O - P, forn, U: O - sum(forn) };
      });
      return { A5, C5, E5: A5 - C5, G5, I5, mesi, fornitoriSeguiti: fs, righe: all.map((f) => Object.assign({}, f, { stato: statoFattura(f) })) };
    }

    // ---------- Dashboard ----------
    function dashboard(y) {
      const { rows, tot } = registroAnno(y);
      const D = tot.D, G = tot.G, Hs = tot.H, F = tot.F, L = tot.L;
      let last = 0;
      for (const r of rows) if (r.D !== 0 || r.G !== 0) last = Math.max(last, parse(r.A));
      const C10 = Math.max(0, last === 0 ? 0 : Math.round((last - mkDate(y, 1, 1)) / DAY) + 1);
      const scontrinoMedio = (rs) => { const l = sum(rs.map((r) => r.L)); return l === 0 ? null : sum(rs.filter((r) => N(r.L) > 0).map((r) => r.D)) / l; };
      const anno = {
        C6: D, E6: G, G6: Hs, I6: D === 0 ? null : G / D, K6: scontrinoMedio(rows),
        M6: C10 <= 0 ? null : D / C10 * 365, C9: D, E9: F, G9: D + F === 0 ? null : F / (D + F), I9: L,
        K9: C10 <= 0 ? null : D / C10, M9: C10 <= 0 ? null : G / C10 * 365, C10,
      };
      // mese in corso (sempre riferito alla data di oggi)
      const first = iso(mkDate(TY.y, TY.m, 1));
      const cur = rowsBetween(first, today);
      const pStart = iso(mkDate(TY.y, TY.m - 1, 1));
      const pEnd = iso(Math.min(mkDate(TY.y, TY.m - 1, TY.d), mkDate(TY.y, TY.m, 0)));
      const prev = rowsBetween(pStart, pEnd);
      const cs = costiAnno(TY.y);
      const costiMeseOggi = cs.meseTot[TY.m - 1];
      const sumK = (rs, k) => sum(rs.map((r) => r[k]));
      const mese = {
        C13: sumK(cur, 'D'), E13: sumK(cur, 'G'), G13: sumK(cur, 'H'), I13: sumK(cur, 'F'),
        K13: scontrinoMedio(cur),
        M13: sumK(cur, 'D') === 0 ? null : (sumK(cur, 'G') - costiMeseOggi) / sumK(cur, 'D'),
      };
      function cmp(pv, cv, kind) {
        if (N(pv) === 0 || N(cv) === 0) return null;
        const up = cv >= pv;
        if (kind === 'punti') { const d = (cv - pv) * 100; return { up, testo: (up ? '▲ ' : '▼ ') + (d >= 0 ? '+' : '-') + Math.abs(d).toFixed(1).replace('.', ',') + ' punti sul mese prima', valore: d }; }
        const pct = (cv - pv) / Math.abs(pv);
        const p = Math.round(pct * 100);
        return { up, testo: (up ? '▲ ' : '▼ ') + (pct >= 0 ? '+' : '-') + Math.abs(p) + '% sul mese prima', valore: pct };
      }
      const ratio = (rs) => (sumK(rs, 'D') === 0 ? 0 : sumK(rs, 'G') / sumK(rs, 'D'));
      mese.C14 = cmp(sumK(prev, 'D'), mese.C13);
      mese.E14 = cmp(sumK(prev, 'G'), mese.E13);
      mese.G14 = cmp(sumK(prev, 'H'), mese.G13);
      mese.I14 = cmp(sumK(prev, 'F'), mese.I13);
      mese.K14 = cmp(N(scontrinoMedio(prev)), N(mese.K13));
      mese.M14 = cmp(ratio(prev), ratio(cur), 'punti');

      const cont = rows.map((r) => contatori(r.A));
      const mesi = [...Array(12).keys()].map((i) => {
        const rs = rows.filter((r) => ymd(r.A).m === i + 1);
        const days = (TY.y === y && TY.m === i + 1) ? TY.d : daysInMonth(y, i + 1);
        const C = sumK(rs, 'B'), Dm = sumK(rs, 'D'), E = sumK(rs, 'F'), Fm = sumK(rs, 'G'), Gm = sumK(rs, 'H'), J = sumK(rs, 'L');
        const extra = sumK(rs, 'C');
        return { mese: MESI[i], C, D: Dm, E, F: Fm, G: Gm, H: Dm === 0 ? null : Fm / Dm, I: Dm === 0 ? null : Gm / Dm, J,
          K: J === 0 ? null : sum(rs.filter((r) => N(r.L) > 0).map((r) => r.D)) / J,
          L: Dm + E === 0 ? null : E / (Dm + E),
          M: C === 0 ? null : C / days, N: extra === 0 ? null : extra / days, O: Dm === 0 ? null : Dm / days,
          P: Dm === 0 ? null : C / Dm, Q: Dm === 0 ? null : extra / Dm,
          R: sum(cont.filter((c, k) => ymd(rows[k].A).m === i + 1).map((c) => c.S)) };
      });
      const daysY = TY.y === y ? Math.round((T - mkDate(y, 1, 1)) / DAY) + 1 : 365;
      const totDiff = sumK(rows, 'C');
      const totMesi = { C: sum(mesi.map((m) => m.C)), D: sum(mesi.map((m) => m.D)), E: sum(mesi.map((m) => m.E)), F: sum(mesi.map((m) => m.F)), G: sum(mesi.map((m) => m.G)), J: sum(mesi.map((m) => m.J)), R: sum(mesi.map((m) => m.R)) };
      totMesi.K = totMesi.J === 0 ? null : sum(rows.filter((r) => N(r.L) > 0).map((r) => r.D)) / totMesi.J;
      totMesi.M = totMesi.C === 0 ? null : totMesi.C / daysY;
      totMesi.N = totDiff === 0 ? null : totDiff / daysY;
      totMesi.O = totMesi.D === 0 ? null : totMesi.D / daysY;
      totMesi.Q = totMesi.D === 0 ? null : totDiff / totMesi.D;

      const settimana = [1, 2, 3, 4, 5, 6, 7].map((wd) => {
        const rs = rows.filter((r) => weekday2(r.A) === wd);
        const att = rs.filter((r) => r.D !== 0);
        const C = att.length;
        const l = sumK(rs, 'L');
        return { giorno: GIORNI[wd - 1], C, D: C === 0 ? null : sumK(att, 'D') / C,
          E: l === 0 ? null : sum(rs.filter((r) => N(r.L) > 0).map((r) => r.D)) / l,
          F: C === 0 ? null : sumK(att, 'G') / C, G: C === 0 ? null : sumK(att, 'H') / C };
      });

      const cy = costiAnno(y);
      const costi = {
        C43: TY.y !== y ? 0 : cy.meseTot[TY.m - 1], E43: mese.E13,
        I43: cy.A5, K43: D === 0 ? null : cy.A5 / D,
        mesi: mesi.map((m, i) => { const C = cy.meseTot[i]; return { mese: m.mese, C, D: m.F, E: C === 0 ? null : m.F / C, F: m.D, G: m.D === 0 ? null : C / m.D }; }),
        categorie: cy.categorie,
      };
      costi.G43 = N(costi.C43) === 0 ? null : costi.E43 / costi.C43;
      costi.tot = { C: sum(costi.mesi.map((m) => m.C)), D: sum(costi.mesi.map((m) => m.D)), F: sum(costi.mesi.map((m) => m.F)) };
      costi.tot.E = costi.tot.C === 0 ? null : costi.tot.D / costi.tot.C;
      costi.tot.G = costi.tot.F === 0 ? null : costi.tot.C / costi.tot.F;

      const fy = fatture(y);
      const fatt = {
        C63: fy.E5, E63: fy.G5, G63: TY.y !== y ? 0 : fy.mesi[TY.m - 1].O, I63: mese.C13,
        mesi: fy.mesi.map((m, i) => ({ mese: MESI[i], C: m.O, forn: m.forn, G: m.U, H: mesi[i].D, I: mesi[i].D === 0 ? null : m.O / mesi[i].D })),
        fornitori: fy.fornitoriSeguiti,
      };
      fatt.K63 = N(fatt.I63) === 0 ? null : fatt.G63 / fatt.I63;
      fatt.tot = { C: sum(fatt.mesi.map((m) => m.C)), forn: fy.fornitoriSeguiti.map((_, k) => sum(fatt.mesi.map((m) => m.forn[k]))), G: sum(fatt.mesi.map((m) => m.G)), H: sum(fatt.mesi.map((m) => m.H)) };
      fatt.tot.I = fatt.tot.H === 0 ? null : fatt.tot.C / fatt.tot.H;
      fatt.pesi = fy.fornitoriSeguiti.map((n, k) => ({ fornitore: n, peso: fatt.tot.C === 0 ? null : fatt.tot.forn[k] / fatt.tot.C }))
        .concat([{ fornitore: 'Altri fornitori', peso: fatt.tot.C === 0 ? null : fatt.tot.G / fatt.tot.C }]);

      return { anno, mese, mesi, totMesi, settimana, costi, fatt };
    }

    // ---------- Controllo ----------
    function controllo(y) {
      const sit = ALL_MAGS.map((m) => {
        const rows = productsOf(m).map(productRow);
        const Ms = rows.map((r) => r.M).filter(isNum);
        const So = sum(rows.map((r) => r.O));
        return { mag: m, C: rows.length, D: sum(rows.map((r) => r.C)), E: sum(rows.map((r) => r.D)), F: sum(rows.map((r) => r.E)), G: sum(rows.map((r) => r.F)), H: sum(rows.map((r) => r.G)), I: sum(rows.map((r) => r.Q)),
          J: Ms.length === 0 ? null : Ms.reduce((a, b) => a + b, 0) / Ms.length, K: So === 0 ? null : sum(rows.map((r) => r.E)) / So,
          L: rows.filter((r) => r.G === 0).length, M: rows.filter((r) => r.K !== null && r.J !== null && r.K < r.J).length };
      });
      const tot = {}; for (const k of ['C', 'D', 'E', 'F', 'G', 'H', 'I', 'L', 'M']) tot[k] = sum(sit.map((s) => s[k]));
      const mesi = [...Array(12).keys()].map((i) => {
        const per = {}; for (const m of MAGS) per[m] = 0; let om = 0;
        for (const d of Object.keys(scarico)) {
          const t = ymd(d); if (t.y !== y || t.m !== i + 1) continue;
          for (const [pid, q] of Object.entries(scarico[d].v || {})) { const p = byId.get(pid); if (p && p.nome && per[contMag(p)] !== undefined) per[contMag(p)] += N(q); }
          for (const [pid, q] of Object.entries(scarico[d].o || {})) { const p = byId.get(pid); if (p && p.nome) om += N(q); }
        }
        return { mese: MESI[i], per, J: MAGS.reduce((s, m) => s + per[m], 0), K: om };
      });
      return { sit, tot, mesi, totJ: sum(mesi.map((m) => m.J)), totK: sum(mesi.map((m) => m.K)) };
    }

    // ---------- Report PET e Box ----------
    function venduteMese(pid, y, mIdx) {
      let s = 0;
      for (const d of Object.keys(scarico)) { const t = ymd(d); if (t.y === y && t.m === mIdx + 1) s += N((scarico[d].v || {})[pid]); }
      return s;
    }
    function report(y, meseClassifica) {
      const pet = productsOf('PET');
      const blocks = (settings.reportBlocchi || []).map((b) => {
        const refs = b.refs.map((name) => {
          const p = pet.find((x) => x.nome === name) || null;
          if (!p) return { nome: name, trovato: false };
          const pr = prices(p); const litri = N(p.litri);
          const mesi = [...Array(12).keys()].map((i) => { const pz = venduteMese(p.id, y, i); return { pz, litri: pz * litri, inc: pz * N(pr.K), gua: pz * N(pr.L) }; });
          const tot = { pz: sum(mesi.map((m) => m.pz)), litri: sum(mesi.map((m) => m.litri)), inc: sum(mesi.map((m) => m.inc)), gua: sum(mesi.map((m) => m.gua)) };
          return { nome: name, trovato: true, mesi, tot, alLitroInc: litri === 0 ? null : N(pr.K) / litri, alLitroGua: litri === 0 ? null : N(pr.L) / litri };
        });
        const found = refs.filter((r) => r.trovato);
        const mesi = [...Array(12).keys()].map((i) => ({ pz: sum(found.map((r) => r.mesi[i].pz)), litri: sum(found.map((r) => r.mesi[i].litri)), inc: sum(found.map((r) => r.mesi[i].inc)), gua: sum(found.map((r) => r.mesi[i].gua)) }));
        const tot = { pz: sum(mesi.map((m) => m.pz)), litri: sum(mesi.map((m) => m.litri)), inc: sum(mesi.map((m) => m.inc)), gua: sum(mesi.map((m) => m.gua)) };
        const quota = (v, t) => (N(t) === 0 ? null : N(v) / t);
        refs.forEach((r) => { if (r.trovato) r.quota = { pz: quota(r.tot.pz, tot.pz), litri: quota(r.tot.litri, tot.litri), inc: quota(r.tot.inc, tot.inc), gua: quota(r.tot.gua, tot.gua) }; });
        return { titolo: b.titolo, refs, mesi, tot, alLitroInc: tot.litri === 0 ? null : tot.inc / tot.litri, alLitroGua: tot.litri === 0 ? null : tot.gua / tot.litri };
      });
      // elenco completo: blocco PET + Promo con magazzino PET
      const list = pet.map((p) => ({ p, nome: p.nome, tipo: (p.tipo || '') + '', litri: N(p.litri) }))
        .concat(productsOf('Promo').filter((p) => p.appartenenza === 'PET').map((p) => ({ p, nome: p.nome, tipo: (p.tipo || '') + '', litri: N(p.litri) })));
      list.forEach((r) => { r.mesi = [...Array(12).keys()].map((i) => venduteMese(r.p.id, y, i)); r.pzAnno = sum(r.mesi); r.litriAnno = r.pzAnno * r.litri; });
      const mc = meseClassifica || (TY.y === y ? TY.m : 1);
      const ord = list.map((r, k) => ({ r, k, v: r.mesi[mc - 1] }));
      const top = ord.slice().sort((a, b) => b.v - a.v || a.k - b.k).slice(0, 3).map((o) => ({ nome: o.r.nome, pz: o.v, litri: o.v * o.r.litri }));
      const bottom = ord.slice().sort((a, b) => a.v - b.v || a.k - b.k).slice(0, 3).map((o) => ({ nome: o.r.nome, pz: o.v, litri: o.v * o.r.litri }));
      const petBox = [...Array(12).keys()].map((i) => ({
        mese: MESI[i], pz: sum(list.map((r) => r.mesi[i])), litri: sum(list.map((r) => r.mesi[i] * r.litri)),
        litriPET: sum(list.filter((r) => r.tipo === 'PET').map((r) => r.mesi[i] * r.litri)),
        litriBox: sum(list.filter((r) => r.tipo === 'Box').map((r) => r.mesi[i] * r.litri)),
        pz3: sum(list.filter((r) => r.litri === 3).map((r) => r.mesi[i])), pz5: sum(list.filter((r) => r.litri === 5).map((r) => r.mesi[i])) }));
      const petBoxTot = {}; for (const k of ['pz', 'litri', 'litriPET', 'litriBox', 'pz3', 'pz5']) petBoxTot[k] = sum(petBox.map((m) => m[k]));
      return { blocks, list, meseClassifica: mc, top, bottom, petBox, petBoxTot };
    }

    // ---------- Vendite del giorno ----------
    function venditeGiorno(date) {
      const v = venduteGiorno(date), o = omaggiGiorno(date), ct = contatori(date);
      const blocchi = ALL_MAGS.map((m) => {
        const rows = productsOf(m).filter((p) => N(v[p.id]) > 0 || N(o[p.id]) > 0).map((p) => {
          const pr = prices(p); const pz = N(v[p.id]); const om = N(o[p.id]);
          return { nome: p.nome, pz, litri: pz * N(p.litri), prezzo: pr.K0, inc: pz * pr.K0, gua: pz * pr.L0, om, costoOm: om * pr.I0 };
        });
        const all = productsOf(m);
        return { mag: m, rows,
          tot: { pz: sum(all.map((p) => v[p.id])), inc: sum(all.map((p) => N(v[p.id]) * prices(p).K0)), gua: sum(all.map((p) => N(v[p.id]) * prices(p).L0)), om: sum(all.map((p) => o[p.id])), costoOm: sum(all.map((p) => N(o[p.id]) * prices(p).I0)), litri: sum(all.map((p) => N(v[p.id]) * N(p.litri))) } };
      });
      const pezzi = sum(blocchi.map((b) => b.tot.pz));
      return { date, incasso: ct.B, guadagno: ct.C, pezzi, costoOmaggi: ct.S, contPET: ct.per.PET, blocchi };
    }

    return { today, MAGS, ALL_MAGS, MESI, GIORNI, CATEGORIE, prices, productRow, magazzino, contatori, registroRow, registroAnno, rowsBetween, costiAnno, fatture, statoFattura, dashboard, controllo, report, venditeGiorno, contMag };
  }

  // ---------- Calcolatrice (non collegata al resto) ----------
  function calcolatrice(c) {
    const iva = N(c.iva);
    const r = {};
    r.C9 = N(c.bottPerCartone) * (N(c.cartoniPagati) + N(c.cartoniOmaggio));
    r.C10 = N(c.prezzoListino) * N(c.bottPerCartone) * N(c.cartoniPagati) * (1 + iva);
    r.C11 = r.C9 === 0 ? null : N(c.prezzoListino) * N(c.bottPerCartone) * N(c.cartoniPagati) / r.C9;
    r.C12 = r.C11 === null ? null : r.C11 * (1 + iva);
    r.C13 = (r.C11 === null || N(c.prezzoListino) === 0) ? null : 1 - r.C11 / c.prezzoListino;
    r.F7 = N(c.importoSenzaIva) * (1 + iva);
    r.F9 = N(c.importoConIva) / (1 + iva);
    r.F10 = N(c.importoConIva) - r.F9;
    r.C18 = N(c.costoRicarico) * (1 + iva);
    r.C19 = r.C18 * (1 + N(c.ricarico));
    r.C20 = Math.ceil(Math.round(r.C19 * 2 * 1e9) / 1e9) / 2;
    r.C21 = r.C20 - r.C18;
    r.F18 = N(c.costoMargine) * (1 + iva);
    r.F19 = N(c.prezzoMargine) - r.F18;
    r.F20 = N(c.prezzoMargine) === 0 ? null : r.F19 / c.prezzoMargine;
    r.F21 = r.F18 === 0 ? null : r.F19 / r.F18;
    r.C27 = N(c.prezzoPieno1) * (1 - N(c.sconto1));
    r.C29 = N(c.prezzoPieno1) === 0 ? null : 1 - N(c.prezzoVoluto) / c.prezzoPieno1;
    r.F28 = N(c.prezzoPieno2) - N(c.costoSconto) * (1 + iva);
    r.F29 = N(c.prezzoPieno2) * (1 - N(c.sconto2)) - N(c.costoSconto) * (1 + iva);
    return r;
  }

  const api = { createEngine, calcolatrice, MAGS, ALL_MAGS, MESI, GIORNI, CATEGORIE, iso, parse, ymd, daysOfYear, daysInMonth, weekday2, isNum };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.GDEngine = api;
})(typeof self !== 'undefined' ? self : this);
