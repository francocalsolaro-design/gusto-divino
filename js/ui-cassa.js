/* Schermate: Benvenuto, Home, Dashboard, Registro, Scarico. */
(function () {
  'use strict';
  const A = GDApp, f = A.f, d = A.d, esc = A.esc, ui = A.ui, EN = GDEngine, C = GDCharts;

  // ---------- Benvenuto ----------
  A.route(/^#\/benvenuto$/, 'home', () => `
    ${ui.logoBig()}
    <div class="card stack">
      <p class="note" style="font-size:15px;color:var(--ink)">Per iniziare carica il tuo gestionale <b>GustoDivino.ods</b>: l'app importa prodotti, prezzi, carichi, vendite, registro di cassa, costi, fatture e impostazioni.</p>
      <label class="btn" for="odsfile">Importa il file .ods</label>
      <input id="odsfile" type="file" accept=".ods,application/vnd.oasis.opendocument.spreadsheet" hidden data-change="importOdsFirst">
      <label class="btn sec" for="jsonfile">Ripristina un backup dell'app</label>
      <input id="jsonfile" type="file" accept=".json,application/json" hidden data-change="restoreJsonFirst">
      <button class="btn sec" data-action="startEmpty">Inizia senza dati</button>
      <p class="note">I dati restano salvati su questo iPhone. Dalla sezione Gestione › Backup puoi esportarli quando vuoi.</p>
    </div>`);
  A.actions.startEmpty = async () => { A.db = GDStore.emptyDb(); await A.flush(); A.go('#/'); };
  A.actions.importOdsFirst = async (el) => {
    const file = el.files[0]; if (!file) return;
    A.toast('Importazione in corso…', 10000);
    try {
      const sheets = await GDOds.readOdsFile(await file.arrayBuffer());
      const { db, report } = GDOds.importGusto(sheets);
      db.meta = { importatoDa: file.name, importatoIl: new Date().toISOString(), reportImport: report };
      db.settings.soloConsultazione = true;
      A.db = db; A.engine = null; await A.flush();
      A.toast('File importato', 2000); A.go('#/backup?import=1');
    } catch (e) { A.toast('Importazione non riuscita: ' + e.message, 6000); }
  };
  A.actions.restoreJsonFirst = async (el) => {
    const file = el.files[0]; if (!file) return;
    try { const db = JSON.parse(await file.text()); if (!db.settings || !db.products) throw new Error('file non valido'); A.db = db; A.engine = null; await A.flush(); A.toast('Backup ripristinato', 2000); A.go('#/'); }
    catch (e) { A.toast('Backup non valido: ' + e.message, 5000); }
  };

  // ---------- Home ----------
  A.route(/^#\/?$/, 'home', () => {
    const E = A.E(), today = d.today(), TY = Number(today.slice(0, 4));
    const r = E.registroRow(today);
    const registrata = !!A.db.giorni[today] || r.D !== 0;
    // settimana (lunedì → oggi) e stessi giorni della settimana precedente
    const wd = EN.weekday2(today);
    const lun = d.add(today, -(wd - 1));
    const sett = E.rowsBetween(lun, today), settPrev = E.rowsBetween(d.add(lun, -7), d.add(today, -7));
    const sD = sett.reduce((s, x) => s + x.D, 0), sP = settPrev.reduce((s, x) => s + x.D, 0);
    const dash = E.dashboard(TY);
    const ann = dash.anno;
    const last = E.rowsBetween(d.add(today, -13), today);
    const chart = C.bars(last.map((x) => String(Number(x.A.slice(8)))), [{ name: 'Totale incassato', values: last.map((x) => x.D) }], { title: 'Ultimi 14 giorni', height: 130 });
    // avvisi
    const fz = E.fatture(TY).righe;
    const fScad = fz.filter((x) => x.stato === 'SCADUTA').length, fIn = fz.filter((x) => x.stato === 'In scadenza').length;
    const cs = E.costiAnno(TY).rows.flatMap((x) => x.stato);
    const cScad = cs.filter((s) => s === 'scaduto').length, cIn = cs.filter((s) => s === 'inscadenza').length;
    const neg = A.db.products.filter((p) => p.nome && E.productRow(p).G < 0).length;
    const alerts = [];
    if (fScad || fIn) alerts.push(`<a class="alert ${fScad ? 'red' : ''}" href="#/fatture"><span class="dot" style="background:${fScad ? 'var(--red)' : 'var(--orange)'}"></span><span style="flex:1">${fScad ? fScad + ' fatture scadute' : ''}${fScad && fIn ? ' · ' : ''}${fIn ? fIn + ' in scadenza entro 7 giorni' : ''}</span>›</a>`);
    if (cScad || cIn) alerts.push(`<a class="alert ${cScad ? 'red' : ''}" href="#/costi"><span class="dot" style="background:${cScad ? 'var(--red)' : 'var(--orange)'}"></span><span style="flex:1">Costi: ${cScad ? cScad + ' scaduti' : ''}${cScad && cIn ? ' · ' : ''}${cIn ? cIn + ' in scadenza' : ''}</span>›</a>`);
    if (neg) alerts.push(`<a class="alert red" href="#/magazzino"><span class="dot" style="background:var(--red)"></span><span style="flex:1">${neg} prodotti con giacenza negativa: controlla i dati</span>›</a>`);
    const cmpW = (sD && sP) ? { up: sD >= sP, testo: (sD >= sP ? '▲ +' : '▼ -') + Math.abs(Math.round((sD - sP) / Math.abs(sP) * 100)) + '% sulla settimana prima' } : null;
    return `
      <div class="hdr" style="align-items:center">${ui.brand()}${A.ro() ? '' : `<a class="round" href="#/registro/${today}" aria-label="Registra la giornata" style="background:var(--wine);color:#fff;border:0">+</a>`}</div>
      <div class="serif" style="font-size:22px;font-weight:700;margin-top:-4px">${esc(d.long(today).replace(/^\w/, (c) => c.toUpperCase()))}</div>
      ${A.ro() || A.db.meta && A.db.meta.importatoIl ? `<div class="card stack" style="padding:12px 14px"><span class="note" style="margin:0">${A.fileInfo() || 'Dati inseriti nell\'app'}</span>${A.refreshButton()}</div>` : ''}
      <a class="hero" href="#/registro/${today}" style="text-decoration:none">
        <div style="display:flex;justify-content:space-between"><span class="lbl">Totale di oggi</span><span class="lbl">${r.L ? f.int(r.L) + ' scontrini' : (registrata ? '' : 'da registrare')}</span></div>
        <span class="big">${f.eur(r.D)}</span>
        <div class="two"><div><span class="lbl">Chiusura</span><b>${f.eur(r.B)}</b></div><div><span class="lbl">Extra</span><b>${f.eur(r.C)}</b></div></div>
      </a>
      <div class="grid2">
        <a class="kpi" href="#/statistiche/settimane"><span class="l">Settimana</span><span class="v">${f.eur(sD)}</span><span class="d">${ui.cmp(cmpW)}</span></a>
        <a class="kpi" href="#/dashboard"><span class="l">Mese</span><span class="v">${f.eur(dash.mese.C13)}</span><span class="d">${ui.cmp(dash.mese.C14)}</span></a>
        <a class="kpi" href="#/dashboard"><span class="l">Anno ${TY}</span><span class="v">${f.eur(ann.C6)}</span><span class="d muted">guadagno ${f.eur0(ann.E6)}</span></a>
        <a class="kpi" href="#/dashboard"><span class="l">Proiezione fine anno</span><span class="v">${f.eur(ann.M6)}</span><span class="d muted">margine ${f.pct(ann.I6)}</span></a>
      </div>
      ${chart}
      ${alerts.join('')}
      <a class="btn sec" href="#/dashboard">Dashboard completa</a>`;
  });

  // ---------- Dashboard completa ----------
  A.route(/^#\/dashboard$/, 'home', () => {
    const E = A.E(), Y = A.anno(), D = E.dashboard(Y), a = D.anno, m = D.mese;
    const mesiL = EN.MESI.map((x) => x.slice(0, 3));
    const fornNames = D.fatt.fornitori;
    return `
      ${ui.hdr('Dashboard', 'Cassa ' + Y, '', '#/')}
      ${ui.yearChips('#/dashboard', Y)}
      <div class="card"><h2>Anno ${Y} · dal Registro</h2>
        ${ui.row('Totale incassato (chiusura + extra)', f.eur(a.C6))}${ui.row('Guadagno', f.eur(a.E6))}${ui.row('Guadagno netto', f.eur(a.G6))}
        ${ui.row('Margine', f.pct(a.I6))}${ui.row('Scontrino medio', f.eur(a.K6))}${ui.row('Proiezione incassato a fine anno', f.eur(a.M6))}
        ${ui.row('Sconti concessi', f.eur(a.E9), 'sep')}${ui.row('Incidenza sconti', f.pct(a.G9))}${ui.row('Scontrini', f.int(a.I9))}
        ${ui.row('Incassato medio al giorno', f.eur(a.K9))}${ui.row('Proiezione guadagno a fine anno', f.eur(a.M9))}${ui.row('Giorni registrati', f.int(a.C10))}
        <p class="note">Proiezioni: media al giorno dei giorni registrati (fino all'ultimo giorno con dati) × 365. Non tiene conto della stagione.</p></div>
      <div class="card"><h2>Mese in corso · dal 1° a oggi</h2>
        ${ui.row('Incassato del mese', f.eur(m.C13))}<div class="row"><span></span>${ui.cmp(m.C14)}</div>
        ${ui.row('Guadagno del mese', f.eur(m.E13))}<div class="row"><span></span>${ui.cmp(m.E14)}</div>
        ${ui.row('Guadagno netto del mese', f.eur(m.G13))}<div class="row"><span></span>${ui.cmp(m.G14)}</div>
        ${ui.row('Sconti del mese', f.eur(m.I13))}<div class="row"><span></span>${ui.cmp(m.I14, true)}</div>
        ${ui.row('Scontrino medio del mese', f.eur(m.K13))}<div class="row"><span></span>${ui.cmp(m.K14)}</div>
        ${ui.row('Margine netto del mese (guadagno − costi) ÷ incasso', f.pct(m.M13))}<div class="row"><span></span>${ui.cmp(m.M14)}</div>
        <p class="note">Confronto con gli stessi giorni del mese prima. Il confronto del margine, come nel file, usa guadagno ÷ incasso.</p></div>
      ${C.bars(mesiL, [{ name: 'Totale incassato', values: D.mesi.map((x) => x.D) }, { name: 'Guadagno', values: D.mesi.map((x) => x.F) }], { title: 'Incassato e guadagno mese per mese' })}
      ${C.bars(mesiL, [{ name: 'Guadagno netto', values: D.mesi.map((x) => x.G) }], { title: 'Guadagno netto mese per mese' })}
      <h2 class="serif" style="font-size:20px;color:var(--wine)">Report mese per mese</h2>
      ${ui.tbl(['Mese', 'Chiusure cassa', 'Totale incassato', 'Sconti', 'Guadagno', 'Guadagno netto', 'Margine', 'Margine netto', 'Scontrini', 'Scontrino medio', 'Incid. sconti', 'Media/g chiusura', 'Media/g extra', 'Media/g totale', 'Chiusura %', 'Extra %', 'Costo omaggi'],
        D.mesi.map((x) => [x.mese, f.eur(x.C), f.eur(x.D), f.eur(x.E), { v: f.eur(x.F), cls: x.F < 0 ? 'neg' : '' }, { v: f.eur(x.G), cls: x.G < 0 ? 'neg' : '' }, f.pct(x.H), f.pct(x.I), f.int(x.J), f.eur(x.K), f.pct(x.L), f.eur(x.M), f.eur(x.N), f.eur(x.O), f.pct(x.P), f.pct(x.Q), f.eur(x.R)]),
        ['TOTALE ' + Y, f.eur(D.totMesi.C), f.eur(D.totMesi.D), f.eur(D.totMesi.E), f.eur(D.totMesi.F), f.eur(D.totMesi.G), '', '', f.int(D.totMesi.J), f.eur(D.totMesi.K), '', f.eur(D.totMesi.M), f.eur(D.totMesi.N), f.eur(D.totMesi.O), '', f.pct(D.totMesi.Q), f.eur(D.totMesi.R)])}
      <p class="note">Medie al giorno: totale ÷ giorni del mese (mese in corso: giorni trascorsi).</p>
      <h2 class="serif" style="font-size:20px;color:var(--wine)">Per giorno della settimana</h2>
      ${ui.tbl(['Giorno', 'Giorni registrati', 'Incassato medio', 'Scontrino medio', 'Guadagno medio', 'Guadagno netto medio'], D.settimana.map((x) => [x.giorno, f.int(x.C), f.eur(x.D), f.eur(x.E), f.eur(x.F), f.eur(x.G)]))}
      ${C.bars(D.settimana.map((x) => x.giorno.slice(0, 3)), [{ name: 'Incassato medio', values: D.settimana.map((x) => x.D) }], { title: 'Incassato medio per giorno della settimana' })}
      <div class="card"><h2>Costi di gestione</h2>
        ${ui.row('Costi del mese in corso', f.eur(D.costi.C43))}${ui.row('Guadagno del mese in corso', f.eur(D.costi.E43))}${ui.row('Copertura costi del mese', f.pct(D.costi.G43))}
        ${ui.row('Costi previsti ' + Y, f.eur(D.costi.I43))}${ui.row('Incidenza costi sull\'incasso ' + Y, f.pct(D.costi.K43))}</div>
      ${C.hbars(D.costi.categorie.map((x) => ({ label: x.categoria, value: x.B })), { title: 'Costi per categoria (' + Y + ')', fmt: f.eur0 })}
      ${ui.tbl(['Mese', 'Costi', 'Guadagno', 'Copertura costi', 'Incasso', 'Incidenza costi'], D.costi.mesi.map((x) => [x.mese, f.eur(x.C), f.eur(x.D), { v: f.pct(x.E), cls: x.E === null ? '' : (x.E < 1 ? 'neg' : 'pos') }, f.eur(x.F), f.pct(x.G)]),
        ['TOTALE ' + Y, f.eur(D.costi.tot.C), f.eur(D.costi.tot.D), f.pct(D.costi.tot.E), f.eur(D.costi.tot.F), f.pct(D.costi.tot.G)])}
      ${C.bars(mesiL, [{ name: 'Costi', values: D.costi.mesi.map((x) => x.C), color: '#A12A2A' }, { name: 'Guadagno', values: D.costi.mesi.map((x) => x.D), color: '#2F6B3F' }], { title: 'Copertura dei costi mese per mese' })}
      <div class="card"><h2>Fatture e fornitori</h2>
        ${ui.row('Debito verso fornitori', f.eur(D.fatt.C63))}${ui.row('di cui già scaduto', `<span class="${D.fatt.E63 > 0 ? 'down' : ''}">${f.eur(D.fatt.E63)}</span>`)}
        ${ui.row('Acquisti del mese in corso', f.eur(D.fatt.G63))}${ui.row('Incassato del mese in corso', f.eur(D.fatt.I63))}${ui.row('Acquisti ÷ incassato del mese', f.pct(D.fatt.K63))}</div>
      ${ui.tbl(['Mese', 'Acquisti totali'].concat(fornNames, ['Altri fornitori', 'Incassato', 'Acquisti ÷ incassato']), D.fatt.mesi.map((x) => [x.mese, f.eur(x.C)].concat(x.forn.map(f.eur), [f.eur(x.G), f.eur(x.H), { v: f.pct(x.I), cls: x.I > 1 ? 'neg' : '' }])),
        ['TOTALE ' + Y, f.eur(D.fatt.tot.C)].concat(D.fatt.tot.forn.map(f.eur), [f.eur(D.fatt.tot.G), f.eur(D.fatt.tot.H), f.pct(D.fatt.tot.I)]))}
      ${C.bars(mesiL, fornNames.map((n, k) => ({ name: n, values: D.fatt.mesi.map((x) => x.forn[k]) })).concat([{ name: 'Altri fornitori', values: D.fatt.mesi.map((x) => x.G) }]), { title: 'Acquisti mese per mese per fornitore' })}
      ${C.hbars(D.fatt.pesi.map((x) => ({ label: x.fornitore, value: x.peso === null ? null : x.peso * 100 })), { title: 'Peso dei fornitori sugli acquisti ' + Y, fmt: (v) => f.pct100(v) })}`;
  });

  // ---------- Registro ----------
  A.route(/^#\/registro(?:\/(\d{4}-\d{2}-\d{2}))?$/, 'registro', (m) => {
    const date = m[1] || d.today();
    const E = A.E(), r = E.registroRow(date), g = A.db.giorni[date] || {}, ct = E.contatori(date);
    const sc = A.db.scarico[date] || { v: {}, o: {} };
    const nV = Object.values(sc.v || {}).reduce((s, q) => s + (Number(q) || 0), 0), nO = Object.values(sc.o || {}).reduce((s, q) => s + (Number(q) || 0), 0);
    const isToday = date === d.today();
    const stato = A.db.giorni[date] ? 'Registrata' : (isToday ? 'Oggi · non ancora registrata' : 'Non registrata');
    return `
      ${ui.hdr('Registro cassa', 'Giornata')}
      <div class="datebar">
        <a class="round" href="#/registro/${d.add(date, -1)}" aria-label="Giorno precedente">‹</a>
        <div class="c"><b>${esc(d.long(date))}</b><small class="${A.db.giorni[date] ? 'up' : 'muted'}">${stato}</small>
          <input type="date" value="${date}" aria-label="Scegli la data" data-change="regDate"></div>
        <a class="round" href="#/registro/${d.add(date, 1)}" aria-label="Giorno successivo">›</a>
      </div>
      <label class="field main"><span>CHIUSURA</span><input inputmode="decimal" enterkeyhint="next" value="${f.inEur(g.chiusura)}" placeholder="0,00" data-date="${date}" data-k="chiusura" data-change="regField"><small>Totale degli scontrini${A.ro() ? '' : ' · da scrivere'}</small></label>
      <div class="grid2">
        <label class="field"><span>Sconti del giorno €</span><input inputmode="decimal" value="${f.inEur(g.sconti)}" placeholder="0,00" data-date="${date}" data-k="sconti" data-change="regField"></label>
        <label class="field"><span>NR scontrini</span><input inputmode="numeric" value="${g.scontrini ?? ''}" placeholder="0" data-date="${date}" data-k="scontrini" data-change="regField"></label>
      </div>
      ${A.ro() ? '<p class="note">Sola consultazione: la giornata si compila in LibreOffice, poi Home › Aggiorna dal file.</p>' : ''}
      <a class="li card" href="${A.ro() ? '#/statistiche/vendite/' + date : '#/scarico/' + date}" style="padding:12px 14px;border:1.5px solid var(--wine)">
        <span class="main"><span class="t" style="color:var(--wine)">${A.ro() ? 'Bottiglie vendute (dettaglio)' : 'Bottiglie vendute e omaggi'}</span><span class="s">${f.int(nV)} vendute · ${f.int(nO)} omaggi</span></span><span class="chev" style="color:var(--wine)">›</span></a>
      <div class="card calc">
        <div class="row"><span style="font-weight:700;letter-spacing:.06em;font-size:13px">TOTALE · calcolato</span><b class="serif" style="font-size:28px;color:var(--wine)">${f.eur(r.D)}</b></div>
        <div class="row"><span style="font-weight:700;letter-spacing:.06em;font-size:13px">EXTRA · TOTALE − CHIUSURA</span><b style="font-size:21px">${f.eur(r.C)}</b></div>
        ${ui.row('Omaggi (acquisto + IVA)', f.eur(r.E), 'sep')}
        ${ui.row('Guadagno', `<span class="${r.G < 0 ? 'down' : ''}">${f.eur(r.G)}</span>`)}
        ${ui.row('Guadagno netto (− ' + f.eur(A.db.settings.spesaGestione) + ')', `<span class="${r.H < 0 ? 'down' : (r.H > 0 ? 'up' : '')}">${f.eur(r.H)}</span>`)}
        ${ui.row('Margine · Margine netto', f.pct100(r.I) + ' · ' + f.pct100(r.J))}
        ${ui.row('Extra sul totale', f.pct100(r.K))}
        ${ui.row('Scontrino medio', f.eur(r.M))}
        ${ui.row('Incidenza sconti', f.pct100(r.N))}
      </div>
      <details class="card"><summary>Incasso per magazzino (Contatori)</summary>
        ${EN.MAGS.map((mg) => ui.row(mg, f.eur(ct.per[mg].inc) + ' · <span class="muted">guad. ' + f.eur(ct.per[mg].gua) + '</span>')).join('')}
        ${ui.row('Omaggi a prezzo di vendita', f.eur(ct.R), 'sep')}
        <p class="note">Incasso = bottiglie scaricate × prezzo di vendita; guadagno = bottiglie × guadagno a bottiglia (prezzi attuali del Magazzino). Se cambi un prezzo, si ricalcolano anche i giorni passati, come nel file.</p>
      </details>
      <label class="field"><span>Note</span><textarea data-date="${date}" data-k="note" data-change="regField">${esc(g.note || '')}</textarea></label>
      ${A.db.giorni[date] ? `<button class="btn danger small" data-action="regClear" data-date="${date}">Svuota cassa di questa giornata</button>` : ''}`;
  });
  A.actions.regDate = (el) => { if (el.value) A.go('#/registro/' + el.value); };
  A.actions.regField = (el) => {
    const date = el.dataset.date, k = el.dataset.k;
    const g = A.db.giorni[date] || (A.db.giorni[date] = { chiusura: null, sconti: null, scontrini: null, note: '' });
    if (k === 'note') g.note = el.value.trim();
    else {
      const v = A.parseNum(el.value);
      if (el.value.trim() !== '' && v === null) { A.toast('Numero non valido', 2000); return; }
      g[k] = k === 'scontrini' && v !== null ? Math.round(v) : v;
    }
    if (g.chiusura === null && g.sconti === null && g.scontrini === null && !g.note) delete A.db.giorni[date];
    A.commit(); A.render();
  };
  A.actions.regClear = (el) => {
    if (!confirm('Cancellare chiusura, sconti, scontrini e note di questa giornata? Le bottiglie scaricate restano.')) return;
    delete A.db.giorni[el.dataset.date]; A.commit('Giornata svuotata'); A.render();
  };

  // ---------- Scarico ----------
  A.route(/^#\/scarico\/(\d{4}-\d{2}-\d{2})$/, 'registro', (m, q) => {
    const date = m[1], tipo = q.tipo === 'o' ? 'o' : 'v', mag = q.mag || 'PET', cerca = (q.q || '').toLowerCase();
    const E = A.E(), sc = A.db.scarico[date] || { v: {}, o: {} };
    const prods = A.db.products.filter((p) => p.nome && (cerca ? p.nome.toLowerCase().includes(cerca) : p.mag === mag)).sort((a, b) => EN.ALL_MAGS.indexOf(a.mag) - EN.ALL_MAGS.indexOf(b.mag) || a.ordine - b.ordine);
    const base = `#/scarico/${date}?tipo=${tipo}&mag=${encodeURIComponent(mag)}`;
    const totMag = A.db.products.filter((p) => p.mag === mag).reduce((s, p) => s + (Number((sc[tipo] || {})[p.id]) || 0), 0);
    return `
      <a class="back" href="#/registro/${date}">‹ Registro</a>
      ${ui.hdr('Scarico · ' + d.long(date), 'Bottiglie')}
      <div class="seg"><a class="${tipo === 'v' ? 'on' : ''}" href="#/scarico/${date}?tipo=v&mag=${encodeURIComponent(mag)}">Vendute</a><a class="${tipo === 'o' ? 'on' : ''}" href="#/scarico/${date}?tipo=o&mag=${encodeURIComponent(mag)}" style="${tipo === 'o' ? 'color:var(--violet)' : ''}">Omaggi</a></div>
      <div class="chips">${EN.ALL_MAGS.map((mg) => `<a class="chip ${mg === mag && !cerca ? 'on' : ''}" href="#/scarico/${date}?tipo=${tipo}&mag=${encodeURIComponent(mg)}">${esc(mg)}</a>`).join('')}</div>
      <label class="search"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg><input type="search" placeholder="Cerca in tutti i magazzini" value="${esc(q.q || '')}" data-change="scSearch" data-base="#/scarico/${date}?tipo=${tipo}&mag=${encodeURIComponent(mag)}"></label>
      <div class="list">${prods.length ? prods.map((p) => {
        const qv = Number((sc[tipo] || {})[p.id]) || 0, row = E.productRow(p);
        return `<div class="li"><span class="main"><span class="t">${esc(p.nome)}</span><span class="s">${cerca ? esc(p.mag) + ' · ' : ''}giacenza <span class="${row.G < 0 ? 'flag-red' : ''}">${f.int(row.G)}</span> · ${f.eur(row.K)}</span></span>
          <button class="step" aria-label="Togli una bottiglia" data-action="scStep" data-d="-1" data-pid="${p.id}" data-date="${date}" data-tipo="${tipo}">−</button>
          <input class="qty ${qv ? 'has' : ''}" inputmode="numeric" value="${qv || ''}" placeholder="0" aria-label="Pezzi ${esc(p.nome)}" data-change="scSet" data-pid="${p.id}" data-date="${date}" data-tipo="${tipo}">
          <button class="step" aria-label="Aggiungi una bottiglia" data-action="scStep" data-d="1" data-pid="${p.id}" data-date="${date}" data-tipo="${tipo}">+</button></div>`;
      }).join('') : `<div class="empty">Nessun prodotto${cerca ? ' trovato' : ' in questo magazzino. Aggiungili da Gestione › Magazzino'}.</div>`}</div>
      <div class="card calc inline" style="align-items:center"><span class="muted" style="flex:2">${esc(mag)} oggi · <b style="color:var(--ink)">${f.int(totMag)} ${tipo === 'o' ? 'omaggi' : 'pezzi'}</b></span><a class="btn small" href="#/registro/${date}">Fatto</a></div>`;
  });
  function setQty(date, tipo, pid, q) {
    const sc = A.db.scarico[date] || (A.db.scarico[date] = { v: {}, o: {} });
    sc[tipo] = sc[tipo] || {};
    if (q > 0) sc[tipo][pid] = q; else delete sc[tipo][pid];
    if (!Object.keys(sc.v || {}).length && !Object.keys(sc.o || {}).length) delete A.db.scarico[date];
    A.commit(false); A.render();
  }
  A.actions.scStep = (el) => { const sc = A.db.scarico[el.dataset.date] || {}; const cur = Number(((sc[el.dataset.tipo]) || {})[el.dataset.pid]) || 0; setQty(el.dataset.date, el.dataset.tipo, el.dataset.pid, Math.max(0, cur + Number(el.dataset.d))); };
  A.actions.scSet = (el) => { const v = A.parseNum(el.value); setQty(el.dataset.date, el.dataset.tipo, el.dataset.pid, v === null ? 0 : Math.max(0, v)); };
  A.actions.scSearch = (el) => { A.go(el.dataset.base + (el.value ? '&q=' + encodeURIComponent(el.value) : '')); };
})();
