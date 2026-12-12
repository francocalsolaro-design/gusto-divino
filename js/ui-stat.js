/* Schermate: Statistiche e Archivio. */
(function () {
  'use strict';
  const A = GDApp, f = A.f, d = A.d, esc = A.esc, ui = A.ui, EN = GDEngine, C = GDCharts;
  const ML = EN.MESI.map((x) => x.slice(0, 3));
  const meseCorr = (Y) => (Number(d.today().slice(0, 4)) === Y ? Number(d.today().slice(5, 7)) : 1);
  const meseChips = (base, m) => `<div class="chips">${ML.map((l, i) => `<a class="chip ${i + 1 === m ? 'on' : ''}" href="${base}${base.includes('?') ? '&' : '?'}mese=${i + 1}">${l}</a>`).join('')}</div>`;
  const neg = (v, fmt) => ({ v: (fmt || f.eur)(v), cls: typeof v === 'number' && v < 0 ? 'neg' : '' });

  // ---------- menu ----------
  const VOCI = [
    ['giorni', 'Giorno per giorno', 'Incassi di ogni giorno del mese'],
    ['settimane', 'Settimana per settimana', 'Totali delle settimane dell\'anno'],
    ['mesi', 'Mese per mese', 'Report mensile completo (Dashboard)'],
    ['giornisettimana', 'Giorni della settimana', 'Quale giorno rende di più'],
    ['anni', 'Anno per anno', 'Confronto tra gli anni registrati'],
    ['report', 'PET e Box', 'Referenze, litri, classifica del mese (Report)'],
    ['controllo', 'Magazzini', 'Situazione e bottiglie vendute (Controllo)'],
    ['vendite', 'Vendite di un giorno', 'Cosa è stato venduto (Vendite)'],
    ['costi', 'Costi e acquisti', 'Riepilogo Costi e Fatture'],
  ];
  A.route(/^#\/statistiche$/, 'statistiche', () => `
    ${ui.hdr('Analisi', 'Statistiche')}
    <div class="list">${VOCI.map(([k, t, s]) => `<a class="li" href="#/statistiche/${k}"><span class="main"><span class="t">${t}</span><span class="s">${s}</span></span><span class="chev">›</span></a>`).join('')}</div>`);

  // ---------- giorni ----------
  A.route(/^#\/statistiche\/giorni$/, 'statistiche', (m, q) => {
    const Y = A.anno(), M = Number(q.mese) || meseCorr(Y), E = A.E();
    const rows = E.registroAnno(Y).rows.filter((r) => Number(r.A.slice(5, 7)) === M);
    const tot = (k) => rows.reduce((s, r) => s + (Number(r[k]) || 0), 0);
    return `${ui.hdr('Statistiche', 'Giorno per giorno', '', '#/statistiche')}
      ${ui.yearChips('#/statistiche/giorni?mese=' + M, Y)}${meseChips('#/statistiche/giorni?anno=' + Y, M)}
      ${C.bars(rows.map((r) => String(Number(r.A.slice(8)))), [{ name: 'Chiusura', values: rows.map((r) => r.B) }, { name: 'Extra', values: rows.map((r) => r.C) }], { title: 'Chiusura e extra · ' + EN.MESI[M - 1] + ' ' + Y })}
      ${C.bars(rows.map((r) => String(Number(r.A.slice(8)))), [{ name: 'Guadagno netto', values: rows.map((r) => r.H) }], { title: 'Guadagno netto giorno per giorno' })}
      ${ui.tbl(['Giorno', 'Chiusura', 'Extra', 'Totale', 'Guadagno', 'Guad. netto', 'Scontrini'],
        rows.map((r) => [`<a href="#/registro/${r.A}">${esc(d.dm(r.A))}</a>`, f.eur(r.B), neg(r.C), f.eur(r.D), neg(r.G), neg(r.H), f.int(r.L)]),
        ['Totale', f.eur(tot('B')), f.eur(tot('C')), f.eur(tot('D')), f.eur(tot('G')), f.eur(tot('H')), f.int(tot('L'))])}`;
  });

  // ---------- settimane ----------
  A.route(/^#\/statistiche\/settimane$/, 'statistiche', () => {
    const Y = A.anno(), E = A.E(), rows = E.registroAnno(Y).rows;
    const W = [];
    let cur = null;
    for (const r of rows) {
      if (!cur || EN.weekday2(r.A) === 1) { cur = { da: r.A, a: r.A, D: 0, G: 0, H: 0, L: 0, B: 0, C: 0 }; W.push(cur); }
      cur.a = r.A; for (const k of ['B', 'C', 'D', 'G', 'H', 'L']) cur[k] += Number(r[k]) || 0;
    }
    const used = W.filter((w) => w.D !== 0 || w.G !== 0);
    return `${ui.hdr('Statistiche', 'Settimana per settimana', '', '#/statistiche')}${ui.yearChips('#/statistiche/settimane', Y)}
      ${C.bars(W.map((w, i) => (i % 4 === 0 ? String(i + 1) : '')), [{ name: 'Totale incassato', values: W.map((w) => w.D) }], { title: 'Totale incassato per settimana (' + Y + ')' })}
      ${used.length ? ui.tbl(['Settimana', 'Chiusura', 'Extra', 'Totale', 'Guadagno', 'Guad. netto', 'Scontrini'],
        used.reverse().map((w) => [esc(d.short(w.da).slice(0, 5) + '–' + d.short(w.a).slice(0, 5)), f.eur(w.B), neg(w.C), f.eur(w.D), neg(w.G), neg(w.H), f.int(w.L)])) : '<div class="empty">Nessuna giornata registrata nel ' + Y + '.</div>'}
      <p class="note">Settimane da lunedì a domenica; la prima e l'ultima dell'anno possono essere incomplete.</p>`;
  });

  // ---------- mesi ----------
  A.route(/^#\/statistiche\/mesi$/, 'statistiche', () => {
    const Y = A.anno(), E = A.E(), D = E.dashboard(Y), rr = E.registroAnno(Y).rows;
    const extra = ML.map((_, i) => rr.filter((r) => Number(r.A.slice(5, 7)) === i + 1).reduce((s, r) => s + (Number(r.C) || 0), 0));
    return `${ui.hdr('Statistiche', 'Mese per mese', '', '#/statistiche')}${ui.yearChips('#/statistiche/mesi', Y)}
      ${C.bars(ML, [{ name: 'Chiusura', values: D.mesi.map((x) => x.C) }, { name: 'Totale', values: D.mesi.map((x) => x.D) }], { title: 'Chiusura e totale' })}
      ${C.lines(ML, [{ name: 'Guadagno', values: D.mesi.map((x) => x.F) }, { name: 'Guadagno netto', values: D.mesi.map((x) => x.G) }], { title: 'Guadagno e guadagno netto' })}
      ${ui.tbl(['Mese', 'Chiusura', 'Extra', 'Totale', 'Sconti', 'Guadagno', 'Guad. netto', 'Margine', 'Scontrini', 'Scontr. medio', 'Extra %'],
        D.mesi.map((x, i) => [x.mese, f.eur(x.C), neg(extra[i]), f.eur(x.D), f.eur(x.E), neg(x.F), neg(x.G), f.pct(x.H), f.int(x.J), f.eur(x.K), f.pct(x.Q)]),
        ['TOTALE', f.eur(D.totMesi.C), f.eur(extra.reduce((a, b) => a + b, 0)), f.eur(D.totMesi.D), f.eur(D.totMesi.E), f.eur(D.totMesi.F), f.eur(D.totMesi.G), '', f.int(D.totMesi.J), f.eur(D.totMesi.K), f.pct(D.totMesi.Q)])}
      <a class="btn sec" href="#/dashboard?anno=${Y}">Tutte le colonne nella Dashboard</a>`;
  });

  // ---------- giorni della settimana ----------
  A.route(/^#\/statistiche\/giornisettimana$/, 'statistiche', () => {
    const Y = A.anno(), D = A.E().dashboard(Y);
    return `${ui.hdr('Statistiche', 'Giorni della settimana', '', '#/statistiche')}${ui.yearChips('#/statistiche/giornisettimana', Y)}
      ${C.bars(D.settimana.map((x) => x.giorno.slice(0, 3)), [{ name: 'Incassato medio', values: D.settimana.map((x) => x.D) }, { name: 'Guadagno medio', values: D.settimana.map((x) => x.F) }], { title: 'Media per giorno della settimana (' + Y + ')' })}
      ${ui.tbl(['Giorno', 'Giorni', 'Incassato medio', 'Scontrino medio', 'Guadagno medio', 'Guad. netto medio'], D.settimana.map((x) => [x.giorno, f.int(x.C), f.eur(x.D), f.eur(x.E), f.eur(x.F), neg(x.G)]))}
      <p class="note">Medie sui soli giorni con incasso, come nella Dashboard del file.</p>`;
  });

  // ---------- anni ----------
  A.route(/^#\/statistiche\/anni$/, 'statistiche', () => {
    const E = A.E(), anni = A.anniDisponibili();
    const t = anni.map((y) => ({ y, t: E.registroAnno(y).tot }));
    return `${ui.hdr('Statistiche', 'Anno per anno', '', '#/statistiche')}
      ${C.bars(anni.map(String), [{ name: 'Totale', values: t.map((x) => x.t.D) }, { name: 'Guadagno netto', values: t.map((x) => x.t.H) }], { title: 'Confronto tra gli anni' })}
      ${ui.tbl(['Anno', 'Chiusura', 'Extra', 'Totale', 'Sconti', 'Guadagno', 'Guad. netto', 'Margine', 'Scontrini', 'Scontr. medio'],
        t.map(({ y, t: x }) => [String(y), f.eur(x.B), f.eur(x.C), f.eur(x.D), f.eur(x.F), neg(x.G), neg(x.H), f.pct100(x.I), f.int(x.L), f.eur(x.M)]))}
      <p class="note">Il file originale contiene un solo anno: gli anni precedenti compariranno qui dopo l'importazione degli archivi storici.</p>`;
  });

  // ---------- Report PET e Box ----------
  A.route(/^#\/statistiche\/report$/, 'statistiche', (m, q) => {
    const Y = A.anno(), E = A.E(), R = E.report(Y, Number(q.mese) || undefined), mc = R.meseClassifica;
    const blk = (b) => `<div class="card"><h2>${esc(b.titolo || 'Blocco')}</h2>
        ${ui.row('Pezzi venduti', f.int(b.tot.pz))}${ui.row('Litri', f.num(b.tot.litri))}${ui.row('Incasso', f.eur(b.tot.inc))}${ui.row('Guadagno', f.eur(b.tot.gua))}
        ${ui.row('Incasso al litro', f.eur(b.alLitroInc))}${ui.row('Guadagno al litro', f.eur(b.alLitroGua))}</div>
      ${ui.tbl(['Referenza', 'Pezzi', 'Litri', 'Incasso', 'Guadagno', 'Quota pezzi', 'Quota incasso', '€/litro'],
        b.refs.map((r) => (r.trovato ? [esc(r.nome), f.int(r.tot.pz), f.num(r.tot.litri), f.eur(r.tot.inc), f.eur(r.tot.gua), f.pct(r.quota.pz), f.pct(r.quota.inc), f.eur(r.alLitroInc)] : [esc(r.nome) + ' <span class="flag-orange">non trovato nel PET</span>', '', '', '', '', '', '', ''])),
        ['TOTALE', f.int(b.tot.pz), f.num(b.tot.litri), f.eur(b.tot.inc), f.eur(b.tot.gua), '', '', f.eur(b.alLitroInc)])}
      ${ui.tbl(['Mese', 'Pezzi', 'Litri', 'Incasso', 'Guadagno'], b.mesi.map((x, i) => [EN.MESI[i], f.int(x.pz), f.num(x.litri), f.eur(x.inc), f.eur(x.gua)]))}`;
    return `${ui.hdr('Statistiche', 'PET e Box', '', '#/statistiche')}${ui.yearChips('#/statistiche/report', Y)}
      ${C.bars(ML, [{ name: 'Litri PET', values: R.petBox.map((x) => x.litriPET) }, { name: 'Litri Box', values: R.petBox.map((x) => x.litriBox) }], { title: 'Litri venduti per mese' })}
      ${ui.tbl(['Mese', 'Pezzi', 'Litri', 'Litri PET', 'Litri Box', 'Pz 3 L', 'Pz 5 L'], R.petBox.map((x) => [x.mese, f.int(x.pz), f.num(x.litri), f.num(x.litriPET), f.num(x.litriBox), f.int(x.pz3), f.int(x.pz5)]),
        ['TOTALE', f.int(R.petBoxTot.pz), f.num(R.petBoxTot.litri), f.num(R.petBoxTot.litriPET), f.num(R.petBoxTot.litriBox), f.int(R.petBoxTot.pz3), f.int(R.petBoxTot.pz5)])}
      <h2 class="serif" style="font-size:20px;color:var(--wine)">Classifica del mese</h2>
      ${meseChips('#/statistiche/report?anno=' + Y, mc)}
      <div class="grid2"><div class="card"><h2>Più vendute</h2>${R.top.map((x, i) => ui.row((i + 1) + '. ' + x.nome, f.int(x.pz) + ' pz')).join('')}</div>
        <div class="card"><h2>Meno vendute</h2>${R.bottom.map((x, i) => ui.row((i + 1) + '. ' + x.nome, f.int(x.pz) + ' pz')).join('')}</div></div>
      ${R.blocks.map(blk).join('')}
      ${ui.tbl(['Referenza', 'Tipo', 'Litri'].concat(ML, ['Anno']), R.list.map((r) => [esc(r.nome), esc(r.tipo), f.num(r.litri)].concat(r.mesi.map(f.int), [f.int(r.pzAnno)])))}
      <p class="note">Le referenze dei blocchi si scelgono in Gestione › Impostazioni, come nelle celle di intestazione del foglio Report.</p>`;
  });

  // ---------- Controllo ----------
  A.route(/^#\/statistiche\/controllo$/, 'statistiche', () => {
    const Y = A.anno(), K = A.E().controllo(Y);
    return `${ui.hdr('Statistiche', 'Magazzini', '', '#/statistiche')}${ui.yearChips('#/statistiche/controllo', Y)}
      ${ui.tbl(['Magazzino', 'Prodotti', 'Scorte iniziali', 'Caricate', 'Vendute', 'Omaggi', 'Giacenza', 'Valore giacenza', 'Ricarico medio', 'Rotazione', 'Esauriti', 'Sotto prezzo'],
        K.sit.map((s) => [`<a href="#/magazzino?mag=${encodeURIComponent(s.mag)}">${esc(s.mag)}</a>`, f.int(s.C), f.int(s.D), f.int(s.E), f.int(s.F), f.int(s.G), neg(s.H, f.int), f.eur(s.I), f.pct(s.J), f.num(s.K), f.int(s.L), f.int(s.M)]),
        ['TOTALE', f.int(K.tot.C), f.int(K.tot.D), f.int(K.tot.E), f.int(K.tot.F), f.int(K.tot.G), f.int(K.tot.H), f.eur(K.tot.I), '', '', f.int(K.tot.L), f.int(K.tot.M)])}
      ${C.bars(ML, EN.MAGS.map((mg) => ({ name: mg, values: K.mesi.map((x) => x.per[mg]) })), { title: 'Bottiglie vendute per magazzino (' + Y + ')', height: 190 })}
      ${ui.tbl(['Mese'].concat(EN.MAGS, ['Totale', 'Omaggi']), K.mesi.map((x) => [x.mese].concat(EN.MAGS.map((mg) => f.int(x.per[mg])), [f.int(x.J), f.int(x.K)])),
        ['TOTALE'].concat(EN.MAGS.map((mg) => f.int(K.mesi.reduce((s, x) => s + x.per[mg], 0))), [f.int(K.totJ), f.int(K.totK)]))}
      <p class="note">Le Promo sono contate nel magazzino di appartenenza (vuoto = Varie), come nel file.</p>`;
  });

  // ---------- Vendite di un giorno ----------
  A.route(/^#\/statistiche\/vendite(?:\/(\d{4}-\d{2}-\d{2}))?$/, 'statistiche', (m) => {
    const date = m[1] || d.today(), V = A.E().venditeGiorno(date);
    const blocchi = V.blocchi.filter((b) => b.rows.length);
    return `${ui.hdr('Statistiche', 'Vendite di un giorno', '', '#/statistiche')}
      <div class="datebar"><a class="round" href="#/statistiche/vendite/${d.add(date, -1)}" aria-label="Giorno precedente">‹</a>
        <div class="c"><b>${esc(d.long(date))}</b><input type="date" value="${date}" aria-label="Scegli la data" data-change="vendDate"></div>
        <a class="round" href="#/statistiche/vendite/${d.add(date, 1)}" aria-label="Giorno successivo">›</a></div>
      <div class="card">${ui.row('Incasso dalle bottiglie', f.eur(V.incasso))}${ui.row('Guadagno', f.eur(V.guadagno))}${ui.row('Pezzi venduti', f.int(V.pezzi))}${ui.row('Costo omaggi', f.eur(V.costoOmaggi))}</div>
      ${blocchi.length ? blocchi.map((b) => `<h2 class="serif" style="font-size:18px;color:var(--wine);margin:6px 0 0">${esc(b.mag)}</h2>
        ${ui.tbl(['Prodotto', 'Pezzi', 'Prezzo', 'Incasso', 'Guadagno', 'Omaggi', 'Costo omaggi'], b.rows.map((r) => [esc(r.nome), f.int(r.pz), f.eur(r.prezzo), f.eur(r.inc), neg(r.gua), f.int(r.om), f.eur(r.costoOm)]),
          ['Totale', f.int(b.tot.pz), '', f.eur(b.tot.inc), f.eur(b.tot.gua), f.int(b.tot.om), f.eur(b.tot.costoOm)])}`).join('') : '<div class="empty">Nessuna bottiglia scaricata in questo giorno.</div>'}
      <a class="btn sec" href="#/scarico/${date}">Modifica lo scarico di questo giorno</a>`;
  });
  A.actions.vendDate = (el) => { if (el.value) A.go('#/statistiche/vendite/' + el.value); };

  // ---------- Costi e acquisti ----------
  A.route(/^#\/statistiche\/costi$/, 'statistiche', () => {
    const Y = A.anno(), E = A.E(), K = E.costiAnno(Y), F = E.fatture(Y);
    return `${ui.hdr('Statistiche', 'Costi e acquisti', '', '#/statistiche')}${ui.yearChips('#/statistiche/costi', Y)}
      <div class="card"><h2>Costi ${Y}</h2>${ui.row('Totale previsto', f.eur(K.A5))}${ui.row('Pagato', f.eur(K.E5))}${ui.row('Da pagare', f.eur(K.I5))}
        ${ui.row('Scaduto e non pagato', `<span class="${K.M5 > 0 ? 'down' : ''}">${f.eur(K.M5)}</span>`)}${ui.row('Costo al giorno', f.eur(K.Q5))}${ui.row('Costo al mese', f.eur(K.U5))}</div>
      ${ui.tbl(['Categoria', 'Totale anno', 'Peso', 'Al mese'], K.categorie.map((c) => [esc(c.categoria), f.eur(c.B), f.pct(c.C), f.eur(c.E)]))}
      ${ui.tbl(['Mese', 'Costi', 'Pagati', 'Da pagare'], K.meseTot.map((v, i) => [EN.MESI[i], f.eur(v), f.eur(K.mesePag[i]), f.eur(K.meseDaPagare[i])]))}
      <div class="card"><h2>Fatture e scontrini fornitori</h2>${ui.row('Totale documenti (tutti)', f.eur(F.A5))}${ui.row('Pagato', f.eur(F.C5))}${ui.row('Da pagare', f.eur(F.E5))}
        ${ui.row('Scaduto', `<span class="${F.G5 > 0 ? 'down' : ''}">${f.eur(F.G5)}</span>`)}${ui.row('Numero documenti', f.int(F.I5))}</div>
      ${ui.tbl(['Mese', 'Fatture', 'Scontrini', 'Totale', 'Pagato', 'Da pagare'].concat(F.fornitoriSeguiti, ['Altri']), F.mesi.map((x, i) => [EN.MESI[i], f.eur(x.M), f.eur(x.N), f.eur(x.O), f.eur(x.P), f.eur(x.Q)].concat(x.forn.map(f.eur), [f.eur(x.U)])))}
      <div class="inline"><a class="btn sec" href="#/costi?anno=${Y}">Costi</a><a class="btn sec" href="#/fatture">Fatture</a></div>`;
  });

  // ---------- Archivio ----------
  A.route(/^#\/archivio$/, 'archivio', () => {
    const Y = A.anno(), D = A.E().dashboard(Y);
    const giorni = Object.keys(A.db.giorni).filter((x) => x.startsWith(String(Y))).length;
    return `${ui.hdr('Storico', 'Archivio')}${ui.yearChips('#/archivio', Y)}
      <div class="card">${ui.row('Totale ' + Y, f.eur(D.totMesi.D))}${ui.row('Guadagno netto', f.eur(D.totMesi.G))}${ui.row('Giornate con cassa registrata', f.int(giorni))}</div>
      <div class="list">${D.mesi.map((x, i) => `<a class="li" href="#/archivio/${Y}/${i + 1}"><span class="main"><span class="t">${x.mese} ${Y}</span><span class="s">chiusura ${f.eur(x.C)} · guad. netto <span class="${x.G < 0 ? 'flag-red' : ''}">${f.eur(x.G)}</span></span></span><span class="r"><b>${f.eur(x.D)}</b></span><span class="chev">›</span></a>`).join('')}</div>
      <a class="btn sec" href="#/archivio/contatori/${Y}/${meseCorr(Y)}">Contatori: incasso per magazzino</a>`;
  });
  A.route(/^#\/archivio\/(\d{4})\/(\d{1,2})$/, 'archivio', (m) => {
    const Y = Number(m[1]), M = Number(m[2]), E = A.E();
    const rows = E.registroAnno(Y).rows.filter((r) => Number(r.A.slice(5, 7)) === M);
    const tot = (k) => rows.reduce((s, r) => s + (Number(r[k]) || 0), 0);
    const pm = M === 1 ? [Y - 1, 12] : [Y, M - 1], nm = M === 12 ? [Y + 1, 1] : [Y, M + 1];
    return `<a class="back" href="#/archivio?anno=${Y}">‹ Archivio</a>
      <div class="datebar"><a class="round" href="#/archivio/${pm[0]}/${pm[1]}" aria-label="Mese precedente">‹</a><div class="c"><b>${EN.MESI[M - 1]} ${Y}</b><small class="muted">Registro completo</small></div><a class="round" href="#/archivio/${nm[0]}/${nm[1]}" aria-label="Mese successivo">›</a></div>
      ${ui.tbl(['Data', 'Chiusura', 'Extra', 'Totale', 'Omaggi', 'Sconti', 'Guadagno', 'Guad. netto', 'Margine %', 'Marg. netto %', 'Extra %', 'Scontrini', 'Scontr. medio', 'Incid. sconti %', 'Note'],
        rows.map((r) => [`<a href="#/registro/${r.A}">${esc(d.dm(r.A))}</a>`, f.eur(r.B), neg(r.C), f.eur(r.D), f.eur(r.E), f.eur(r.F), neg(r.G), neg(r.H), f.num(r.I), f.num(r.J), f.num(r.K), f.int(r.L), f.eur(r.M), f.num(r.N), esc(r.O)]),
        ['Totale', f.eur(tot('B')), f.eur(tot('C')), f.eur(tot('D')), f.eur(tot('E')), f.eur(tot('F')), f.eur(tot('G')), f.eur(tot('H')), '', '', '', f.int(tot('L')), '', '', ''])}
      <p class="note">Tocca una data per aprire o correggere la giornata.</p>`;
  });
  A.route(/^#\/archivio\/contatori\/(\d{4})\/(\d{1,2})$/, 'archivio', (m) => {
    const Y = Number(m[1]), M = Number(m[2]), E = A.E();
    const days = EN.daysOfYear(Y).filter((x) => Number(x.slice(5, 7)) === M);
    const cs = days.map((x) => ({ x, c: E.contatori(x) }));
    const pm = M === 1 ? [Y - 1, 12] : [Y, M - 1], nm = M === 12 ? [Y + 1, 1] : [Y, M + 1];
    return `<a class="back" href="#/archivio?anno=${Y}">‹ Archivio</a>
      <div class="datebar"><a class="round" href="#/archivio/contatori/${pm[0]}/${pm[1]}" aria-label="Mese precedente">‹</a><div class="c"><b>${EN.MESI[M - 1]} ${Y}</b><small class="muted">Contatori</small></div><a class="round" href="#/archivio/contatori/${nm[0]}/${nm[1]}" aria-label="Mese successivo">›</a></div>
      ${ui.tbl(['Data', 'Incasso', 'Guadagno'].concat(EN.MAGS.map((mg) => 'Inc. ' + mg), EN.MAGS.map((mg) => 'Guad. ' + mg), ['Omaggi a prezzo vendita', 'Omaggi a costo']),
        cs.map(({ x, c }) => [`<a href="#/statistiche/vendite/${x}">${esc(d.dm(x))}</a>`, f.eur(c.B), neg(c.C)].concat(EN.MAGS.map((mg) => f.eur(c.per[mg].inc)), EN.MAGS.map((mg) => f.eur(c.per[mg].gua)), [f.eur(c.R), f.eur(c.S)])))}`;
  });
})();
