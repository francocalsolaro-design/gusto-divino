/* Schermate: Gestione (Magazzino, Carichi, Costi, Fatture, Calcolatrice, Impostazioni, Backup). */
(function () {
  'use strict';
  const A = GDApp, f = A.f, d = A.d, esc = A.esc, ui = A.ui, EN = GDEngine;
  const num = (v) => A.parseNum(v);
  const field = (label, html, cls) => `<label class="field ${cls || ''}"><span>${esc(label)}</span>${html}</label>`;
  const inp = (val, attrs, mode) => `<input inputmode="${mode || 'decimal'}" value="${esc(val)}" ${attrs}>`;

  // ---------- menu ----------
  A.route(/^#\/gestione$/, 'gestione', () => {
    const E = A.E(), Y = A.anno();
    const fz = E.fatture(Y);
    const voci = [
      ['magazzino', 'Magazzino', A.db.products.length + ' prodotti · prezzi e giacenze'],
      ['carichi', 'Carichi', A.db.carichi.length + ' carichi registrati'],
      ['costi', 'Costi di gestione', 'Scadenze e pagamenti mese per mese'],
      ['fatture', 'Fatture fornitori', f.eur(fz.E5) + ' da pagare'],
      ['calcolatrice', 'Calcolatrice', 'Costi, ricarichi, margini e sconti'],
      ['impostazioni', 'Impostazioni', 'Spesa di gestione, IVA e ricarichi, fornitori, Report'],
      ['backup', 'Backup e file', 'Salva, ripristina, importa .ods, esporta Excel'],
    ];
    return `${ui.hdr('Negozio', 'Gestione')}<div class="list">${voci.map(([k, t, s]) => `<a class="li" href="#/${k}"><span class="main"><span class="t">${t}</span><span class="s">${esc(s)}</span></span><span class="chev">›</span></a>`).join('')}</div>`;
  });

  // ---------- Magazzino ----------
  A.route(/^#\/magazzino$/, 'gestione', (m, q) => {
    const mag = EN.ALL_MAGS.includes(q.mag) ? q.mag : 'PET', E = A.E(), M = E.magazzino(mag);
    return `<a class="back" href="#/gestione">‹ Gestione</a>${ui.hdr('Gestione', 'Magazzino', `<a class="round edit-only" href="#/prodotto/nuovo?mag=${encodeURIComponent(mag)}" aria-label="Nuovo prodotto" style="background:var(--wine);color:#fff;border:0">+</a>`)}
      <div class="chips">${EN.ALL_MAGS.map((mg) => `<a class="chip ${mg === mag ? 'on' : ''}" href="#/magazzino?mag=${encodeURIComponent(mg)}">${esc(mg)}</a>`).join('')}</div>
      <div class="card">${ui.row('Prodotti', f.int(M.rows.length))}${ui.row('Giacenza totale', f.int(M.tot.G))}${ui.row('Valore giacenza (acquisto + IVA)', f.eur(M.tot.Q))}
        ${ui.row('IVA · Ricarico · Soglia', f.pct(M.settings.iva) + ' · ' + f.pct(M.settings.ricarico) + ' · ' + f.pct(M.settings.soglia))}</div>
      <div class="list">${M.rows.length ? M.rows.map((r) => {
        const flags = [r.rossoGiacenza ? '<span class="flag-red">giacenza negativa</span>' : '', r.aranciaPrezzo ? '<span class="flag-orange">prezzo sotto il consigliato</span>' : '', r.rossoGuadagno ? '<span class="flag-red">vendi in perdita</span>' : '', r.aranciaMarkup ? '<span class="flag-orange">ricarico sotto soglia</span>' : ''].filter(Boolean).join(' · ');
        return `<a class="li" href="#/prodotto/${r.id}"><span class="main"><span class="t">${esc(r.nome)}</span><span class="s">acq. ${f.eur(r.H)} · vend. ${f.eur(r.K)}${flags ? '<br>' + flags : ''}</span></span><span class="r"><b class="${r.G < 0 ? 'flag-red' : ''}">${f.int(r.G)}</b><br><small class="muted">pz</small></span><span class="chev">›</span></a>`;
      }).join('') : '<div class="empty">Nessun prodotto in questo magazzino.</div>'}</div>`;
  });

  A.route(/^#\/prodotto\/([\w-]+)$/, 'gestione', (m, q) => {
    const isNew = m[1] === 'nuovo';
    const p = isNew ? { id: '', mag: EN.ALL_MAGS.includes(q.mag) ? q.mag : 'PET', nome: '', produttore: '', appartenenza: '', scorteIniziali: null, prezzoAcquisto: null, prezzoVendita: null, litri: null, tipo: '' } : A.db.products.find((x) => x.id === m[1]);
    if (!p) return '<div class="empty">Prodotto non trovato.</div><a class="btn sec" href="#/magazzino">Magazzino</a>';
    const r = isNew ? null : A.E().productRow(p);
    const at = (k) => `data-pid="${p.id}" data-k="${k}" data-change="prodField"`;
    return `<a class="back" href="#/magazzino?mag=${encodeURIComponent(p.mag)}">‹ ${esc(p.mag)}</a>
      ${ui.hdr('Prodotto · ' + p.mag, isNew ? 'Nuovo prodotto' : p.nome)}
      ${isNew ? `<form class="stack" data-mag="${esc(p.mag)}" onsubmit="return false">
        ${field('Nome', '<input name="nome" autocomplete="off" required>')}
        ${p.mag === 'Promo' ? field('Magazzino di appartenenza (vuoto = Varie)', `<select name="appartenenza"><option value=""></option>${EN.MAGS.map((x) => `<option>${esc(x)}</option>`).join('')}</select>`) : field('Produttore', '<input name="produttore">')}
        <div class="grid2">${field('Scorte iniziali', '<input name="scorteIniziali" inputmode="numeric">')}${field('Litri (per PET e Box)', '<input name="litri" inputmode="decimal">')}</div>
        <div class="grid2">${field('Prezzo di acquisto (senza IVA)', '<input name="prezzoAcquisto" inputmode="decimal">')}${field('Prezzo di vendita', '<input name="prezzoVendita" inputmode="decimal">')}</div>
        ${field('Tipo (PET o Box)', '<select name="tipo"><option></option><option>PET</option><option>Box</option></select>')}
        <button class="btn" data-action="prodCreate">Aggiungi prodotto</button></form>` : `
      ${field('Nome', `<input value="${esc(p.nome)}" ${at('nome')}>`)}
      ${p.mag === 'Promo' ? field('Magazzino di appartenenza (vuoto = Varie)', `<select ${at('appartenenza')}><option value=""></option>${EN.MAGS.map((x) => `<option ${x === p.appartenenza ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>`) : field('Produttore', `<input value="${esc(p.produttore || '')}" ${at('produttore')}>`)}
      <div class="grid2">${field('Scorte iniziali', inp(f.inNum(p.scorteIniziali), at('scorteIniziali'), 'numeric'))}${field('Litri', inp(f.inNum(p.litri), at('litri')))}</div>
      <div class="grid2">${field('Prezzo di acquisto (senza IVA)', inp(f.inNum(p.prezzoAcquisto), at('prezzoAcquisto')))}${field('Prezzo di vendita', inp(f.inNum(p.prezzoVendita), at('prezzoVendita')))}</div>
      ${field('Tipo (PET o Box)', `<select ${at('tipo')}>${['', 'PET', 'Box'].map((x) => `<option ${x === (p.tipo || '') ? 'selected' : ''}>${x}</option>`).join('')}</select>`)}
      <div class="card calc"><h2>Calcolato</h2>
        ${ui.row('Acquisto + IVA', f.eur(r.I))}${ui.row('Prezzo consigliato (ricarico)', `<span class="${r.aranciaPrezzo ? 'flag-orange' : ''}">${f.eur(r.J)}</span>`)}
        ${ui.row('Guadagno a bottiglia', `<span class="${r.rossoGuadagno ? 'flag-red' : ''}">${f.eur(r.L)}</span>`)}${ui.row('Ricarico', `<span class="${r.aranciaMarkup ? 'flag-orange' : ''}">${f.pct(r.M)}</span>`)}${ui.row('Margine sul prezzo', f.pct(r.N))}
        ${ui.row('Caricate', f.int(r.D), 'sep')}${ui.row('Vendute', f.int(r.E))}${ui.row('Omaggi', f.int(r.F))}
        ${ui.row('Giacenza', `<span class="${r.G < 0 ? 'flag-red' : ''}">${f.int(r.G)}</span>`)}${ui.row('Giacenza media', f.num(r.O))}${ui.row('Rotazione', f.num(r.P))}${ui.row('Valore giacenza', f.eur(r.Q))}</div>
      <button class="btn danger small" data-action="prodDelete" data-pid="${p.id}">Elimina prodotto</button>`}`;
  });
  A.actions.prodCreate = (el) => {
    const fm = el.closest('form'), g = (n) => fm.elements[n] ? fm.elements[n].value.trim() : '';
    if (!g('nome')) { A.toast('Scrivi il nome', 2000); return; }
    const mag = fm.dataset.mag;
    if (A.db.products.some((x) => x.mag === mag && x.nome.toLowerCase() === g('nome').toLowerCase())) { A.toast('Esiste già un prodotto con questo nome in ' + mag, 3000); return; }
    const ord = Math.max(-1, ...A.db.products.filter((x) => x.mag === mag).map((x) => x.ordine)) + 1;
    const p = { id: A.uid('p'), mag, nome: g('nome'), ordine: ord, scorteIniziali: num(g('scorteIniziali')), prezzoAcquisto: num(g('prezzoAcquisto')), prezzoVendita: num(g('prezzoVendita')), litri: num(g('litri')), tipo: g('tipo') };
    if (mag === 'Promo') { p.appartenenza = g('appartenenza'); p.produttore = ''; } else p.produttore = g('produttore');
    A.db.products.push(p); A.commit('Prodotto aggiunto'); A.go('#/prodotto/' + p.id);
  };
  A.actions.prodField = (el) => {
    const p = A.db.products.find((x) => x.id === el.dataset.pid); if (!p) return;
    const k = el.dataset.k;
    if (['nome', 'produttore', 'appartenenza', 'tipo'].includes(k)) {
      const v = el.value.trim();
      if (k === 'nome' && !v) { A.toast('Il nome non può essere vuoto', 2000); A.render(); return; }
      if (k === 'nome' && v !== p.nome) {
        // il Report collega le referenze per nome: aggiorna anche lì
        for (const b of A.db.settings.reportBlocchi || []) b.refs = b.refs.map((n) => (n === p.nome && p.mag === 'PET' ? v : n));
      }
      p[k] = v;
    } else {
      const v = num(el.value);
      if (el.value.trim() !== '' && v === null) { A.toast('Numero non valido', 2000); return; }
      p[k] = v;
    }
    A.commit(); A.render();
  };
  A.actions.prodDelete = (el) => {
    const pid = el.dataset.pid, p = A.db.products.find((x) => x.id === pid);
    const usato = A.db.carichi.some((c) => c.righe[pid]) || Object.values(A.db.scarico).some((s) => (s.v && s.v[pid]) || (s.o && s.o[pid]));
    if (usato) { alert('Questo prodotto ha carichi o vendite registrati: eliminarlo cancellerebbe quei dati e cambierebbe gli incassi calcolati. Per non perdere informazioni, l\'eliminazione è bloccata. Puoi rinominarlo.'); return; }
    if (!confirm('Eliminare "' + p.nome + '"?')) return;
    A.db.products = A.db.products.filter((x) => x.id !== pid); A.commit('Prodotto eliminato'); A.go('#/magazzino?mag=' + encodeURIComponent(p.mag));
  };

  // ---------- Carichi ----------
  A.route(/^#\/carichi$/, 'gestione', (m, q) => {
    const mag = EN.ALL_MAGS.includes(q.mag) ? q.mag : '';
    const list = A.db.carichi.filter((c) => !mag || c.mag === mag).slice().sort((a, b) => (b.data || '').localeCompare(a.data || ''));
    return `<a class="back" href="#/gestione">‹ Gestione</a>${ui.hdr('Gestione', 'Carichi', `<a class="round edit-only" href="#/carico/nuovo?mag=${encodeURIComponent(mag || 'PET')}" aria-label="Nuovo carico" style="background:var(--wine);color:#fff;border:0">+</a>`)}
      <div class="chips"><a class="chip ${!mag ? 'on' : ''}" href="#/carichi">Tutti</a>${EN.ALL_MAGS.map((mg) => `<a class="chip ${mg === mag ? 'on' : ''}" href="#/carichi?mag=${encodeURIComponent(mg)}">${esc(mg)}</a>`).join('')}</div>
      <div class="list">${list.length ? list.map((c) => {
        const pz = Object.values(c.righe).reduce((s, x) => s + (Number(x) || 0), 0);
        return `<a class="li" href="#/carico/${c.id}"><span class="main"><span class="t">${c.data ? esc(d.short(c.data)) : 'senza data'} · ${esc(c.mag)}</span><span class="s">${Object.keys(c.righe).length} prodotti${c.numero ? ' · colonna ' + c.numero + ' del file' : ''}</span></span><span class="r"><b>${f.int(pz)}</b> pz</span><span class="chev">›</span></a>`;
      }).join('') : '<div class="empty">Nessun carico.</div>'}</div>`;
  });
  A.route(/^#\/carico\/([\w-]+)$/, 'gestione', (m, q) => {
    let c = A.db.carichi.find((x) => x.id === m[1]);
    if (m[1] === 'nuovo') {
      const mag = EN.ALL_MAGS.includes(q.mag) ? q.mag : 'PET';
      c = { id: A.uid('c'), mag, numero: null, data: d.today(), righe: {} };
      A.db.carichi.push(c); A.commit(false);
      history.replaceState(null, '', '#/carico/' + c.id);
    }
    if (!c) return '<div class="empty">Carico non trovato.</div>';
    const prods = A.db.products.filter((p) => p.mag === c.mag && p.nome).sort((a, b) => a.ordine - b.ordine);
    const pz = Object.values(c.righe).reduce((s, x) => s + (Number(x) || 0), 0);
    return `<a class="back" href="#/carichi">‹ Carichi</a>${ui.hdr('Carico · ' + c.mag, c.data ? d.long(c.data) : 'Senza data')}
      ${field('Data del carico', `<input type="date" value="${c.data || ''}" data-cid="${c.id}" data-change="carDate">`)}
      <div class="card inline"><span class="muted" style="flex:2">Totale caricato</span><b>${f.int(pz)} pz</b></div>
      <div class="list">${prods.length ? prods.map((p) => {
        const v = Number(c.righe[p.id]) || 0;
        return `<div class="li"><span class="main"><span class="t">${esc(p.nome)}</span><span class="s">giacenza ${f.int(A.E().productRow(p).G)}</span></span>
          <button class="step" aria-label="Togli" data-action="carStep" data-d="-1" data-cid="${c.id}" data-pid="${p.id}">−</button>
          <input class="qty ${v ? 'has' : ''}" inputmode="numeric" value="${v || ''}" placeholder="0" aria-label="Pezzi ${esc(p.nome)}" data-change="carSet" data-cid="${c.id}" data-pid="${p.id}">
          <button class="step" aria-label="Aggiungi" data-action="carStep" data-d="1" data-cid="${c.id}" data-pid="${p.id}">+</button></div>`;
      }).join('') : '<div class="empty">Nessun prodotto in ' + esc(c.mag) + '.</div>'}</div>
      <a class="btn" href="#/carichi" data-action="carDone" data-cid="${c.id}">Fatto</a>
      <button class="btn danger small" data-action="carDelete" data-cid="${c.id}">Elimina carico</button>`;
  });
  const carico = (id) => A.db.carichi.find((x) => x.id === id);
  function carSet(cid, pid, q) { const c = carico(cid); if (!c) return; if (q > 0) c.righe[pid] = q; else delete c.righe[pid]; A.commit(false); A.render(); }
  A.actions.carStep = (el) => { const c = carico(el.dataset.cid); carSet(el.dataset.cid, el.dataset.pid, Math.max(0, (Number(c.righe[el.dataset.pid]) || 0) + Number(el.dataset.d))); };
  A.actions.carSet = (el) => { const v = num(el.value); carSet(el.dataset.cid, el.dataset.pid, v === null ? 0 : Math.max(0, v)); };
  A.actions.carDate = (el) => { carico(el.dataset.cid).data = el.value || null; A.commit(); A.render(); };
  A.actions.carDone = (el) => { const c = carico(el.dataset.cid); if (c && !Object.keys(c.righe).length) { A.db.carichi = A.db.carichi.filter((x) => x !== c); A.commit(false); } A.go('#/carichi'); };
  A.actions.carDelete = (el) => { if (!confirm('Eliminare questo carico? Le giacenze verranno ricalcolate.')) return; A.db.carichi = A.db.carichi.filter((x) => x.id !== el.dataset.cid); A.commit('Carico eliminato'); A.go('#/carichi'); };

  // ---------- Costi ----------
  const ST = { pagato: 'pagato', scaduto: 'scaduto', inscadenza: 'inscadenza' };
  A.route(/^#\/costi$/, 'gestione', () => {
    const Y = A.anno(), K = A.E().costiAnno(Y);
    return `<a class="back" href="#/gestione">‹ Gestione</a>${ui.hdr('Gestione', 'Costi ' + Y, `<a class="round edit-only" href="#/costo/nuovo" aria-label="Nuova voce di costo" style="background:var(--wine);color:#fff;border:0">+</a>`)}
      ${ui.yearChips('#/costi', Y)}
      <div class="grid2"><div class="kpi"><span class="l">Totale anno</span><span class="v">${f.eur(K.A5)}</span><span class="d muted">${f.eur(K.U5)} al mese</span></div>
        <div class="kpi"><span class="l">Da pagare</span><span class="v">${f.eur(K.I5)}</span><span class="d ${K.M5 > 0 ? 'down' : 'muted'}">${f.eur(K.M5)} scaduti</span></div></div>
      <p class="note">Colori: verde pagato, rosso scaduto, arancio in scadenza entro 7 giorni. Scadenza: giorno indicato nella voce (vuoto = 28).</p>
      <div class="list">${K.rows.map((r) => `<a class="li" href="#/costo/${r.id}"><span class="main"><span class="t">${esc(r.voce)}</span><span class="s">${esc(r.categoria || 'senza categoria')}${r.giorno ? ' · giorno ' + r.giorno : ''} · ${f.eur(r.AC)} l'anno</span>
          <span class="months mini" style="margin-top:6px">${r.mesi.map((x, i) => `<span class="mcell ${ST[r.stato[i]] || ''}" title="${EN.MESI[i]}"><b>${EN.MESI[i].slice(0, 1)}</b>${x.importo === null ? '' : f.int(x.importo)}</span>`).join('')}</span></span><span class="chev">›</span></a>`).join('')}</div>`;
  });
  A.route(/^#\/costo\/([\w-]+)$/, 'gestione', (m) => {
    const Y = A.anno();
    if (m[1] === 'nuovo') {
      return `<a class="back" href="#/costi">‹ Costi</a>${ui.hdr('Costi', 'Nuova voce')}
        <form class="stack" onsubmit="return false">${field('Voce', '<input name="voce" required>')}
        ${field('Categoria', `<select name="categoria"><option></option>${EN.CATEGORIE.map((c) => `<option>${esc(c)}</option>`).join('')}</select>`)}
        ${field('Giorno di scadenza (1-31, vuoto = 28)', '<input name="giorno" inputmode="numeric">')}
        ${field('Importo mensile da usare per tutti i mesi del ' + Y + ' (facoltativo)', '<input name="importo" inputmode="decimal">')}
        <button class="btn" data-action="costoCreate">Aggiungi voce</button></form>`;
    }
    const c = A.db.costi.find((x) => x.id === m[1]);
    if (!c) return '<div class="empty">Voce non trovata.</div>';
    const row = A.E().costiAnno(Y).rows.find((x) => x.id === c.id);
    const at = (k) => `data-kid="${c.id}" data-k="${k}" data-change="costoField"`;
    return `<a class="back" href="#/costi">‹ Costi</a>${ui.hdr('Costi · ' + Y, c.voce || 'Voce senza nome')}
      ${ui.yearChips('#/costo/' + c.id, Y)}
      ${field('Voce', `<input value="${esc(c.voce)}" ${at('voce')}>`)}
      <div class="grid2">${field('Categoria', `<select ${at('categoria')}><option></option>${EN.CATEGORIE.map((x) => `<option ${x === c.categoria ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>`)}
        ${field('Giorno scadenza', inp(c.giorno ?? '', at('giorno'), 'numeric'))}</div>
      <div class="card">${row ? ui.row('Totale ' + Y, f.eur(row.AC)) + ui.row('Pagato', f.eur(row.AD)) + ui.row('Da pagare', f.eur(row.AE)) + ui.row('Al mese · al giorno', f.eur(row.AF) + ' · ' + f.eur(row.AG)) : ''}</div>
      <div class="list">${[...Array(12).keys()].map((i) => {
        const x = ((c.anni[Y] || [])[i]) || {};
        const st = row ? row.stato[i] : '';
        return `<div class="li"><span class="main"><span class="t">${EN.MESI[i]}</span><span class="s ${st === 'scaduto' ? 'flag-red' : (st === 'inscadenza' ? 'flag-orange' : (st === 'pagato' ? 'up' : ''))}">${st === 'pagato' ? 'pagato il ' + esc(typeof x.pagatoIl === 'string' && /^\d{4}-/.test(x.pagatoIl) ? d.short(x.pagatoIl) : x.pagatoIl) : (st === 'scaduto' ? 'scaduto' : (st === 'inscadenza' ? 'in scadenza' : ''))}</span></span>
          <input class="qty" style="width:86px" inputmode="decimal" placeholder="importo" aria-label="Importo ${EN.MESI[i]}" value="${f.inNum(x.importo)}" data-kid="${c.id}" data-m="${i}" data-change="costoImp">
          ${x.pagatoIl ? `<button class="step" aria-label="Segna non pagato" title="Togli pagamento" data-action="costoPaga" data-kid="${c.id}" data-m="${i}" data-v="" style="color:var(--green)">✓</button>` : `<button class="step" aria-label="Segna pagato oggi" title="Pagato oggi" data-action="costoPaga" data-kid="${c.id}" data-m="${i}" data-v="1">€</button>`}</div>`;
      }).join('')}</div>
      <button class="btn sec" data-action="costoCopia" data-kid="${c.id}">Copia gli importi dal ${Y - 1}</button>
      <button class="btn danger small" data-action="costoDelete" data-kid="${c.id}">Elimina voce</button>`;
  });
  const costo = (id) => A.db.costi.find((x) => x.id === id);
  const mesiDi = (c, Y) => { c.anni = c.anni || {}; if (!c.anni[Y]) c.anni[Y] = [...Array(12)].map(() => ({ importo: null, pagatoIl: null })); return c.anni[Y]; };
  A.actions.costoCreate = (el) => {
    const fm = el.closest('form'), g = (n) => fm.elements[n].value.trim();
    if (!g('voce')) { A.toast('Scrivi la voce', 2000); return; }
    const Y = A.anno(), imp = num(g('importo'));
    const c = { id: A.uid('k'), voce: g('voce'), categoria: g('categoria'), giorno: num(g('giorno')), anni: {} };
    mesiDi(c, Y).forEach((x) => { x.importo = imp; });
    A.db.costi.push(c); A.commit('Voce aggiunta'); A.go('#/costo/' + c.id);
  };
  A.actions.costoField = (el) => {
    const c = costo(el.dataset.kid), k = el.dataset.k;
    if (k === 'giorno') { const v = num(el.value); if (v !== null && (v < 1 || v > 31)) { A.toast('Giorno tra 1 e 31', 2000); return; } c.giorno = v === null ? null : Math.round(v); }
    else c[k] = el.value.trim();
    A.commit(); A.render();
  };
  A.actions.costoImp = (el) => {
    const v = num(el.value); if (el.value.trim() !== '' && v === null) { A.toast('Numero non valido', 2000); return; }
    mesiDi(costo(el.dataset.kid), A.anno())[el.dataset.m].importo = v; A.commit(); A.render();
  };
  A.actions.costoPaga = (el) => { mesiDi(costo(el.dataset.kid), A.anno())[el.dataset.m].pagatoIl = el.dataset.v ? d.today() : null; A.commit(el.dataset.v ? 'Segnato pagato oggi' : 'Pagamento tolto'); A.render(); };
  A.actions.costoCopia = (el) => {
    const c = costo(el.dataset.kid), Y = A.anno(), prev = (c.anni || {})[Y - 1];
    if (!prev) { A.toast('Nessun importo nel ' + (Y - 1), 2500); return; }
    if (!confirm('Copiare gli importi del ' + (Y - 1) + ' nei mesi del ' + Y + '? I pagamenti non vengono copiati.')) return;
    mesiDi(c, Y).forEach((x, i) => { x.importo = prev[i] ? prev[i].importo : null; }); A.commit('Importi copiati'); A.render();
  };
  A.actions.costoDelete = (el) => {
    const c = costo(el.dataset.kid);
    const dati = Object.values(c.anni || {}).some((ms) => ms.some((x) => x.importo !== null || x.pagatoIl));
    if (!confirm(dati ? 'Questa voce ha importi o pagamenti registrati che verranno cancellati da tutti gli anni. Eliminarla comunque?' : 'Eliminare la voce?')) return;
    A.db.costi = A.db.costi.filter((x) => x !== c); A.commit('Voce eliminata'); A.go('#/costi');
  };

  // ---------- Fatture ----------
  A.route(/^#\/fatture$/, 'gestione', (m, q) => {
    const F = A.E().fatture(A.anno()), filtro = q.f || 'aperte';
    const righe = F.righe.filter((x) => (filtro === 'tutte') || (filtro === 'aperte' ? (x.stato && x.stato !== 'Pagato') : x.stato === 'Pagato'))
      .sort((a, b) => (filtro === 'aperte' ? (a.scadenza || '9999').localeCompare(b.scadenza || '9999') : (b.data || '').localeCompare(a.data || '')));
    const cls = (s) => (s === 'SCADUTA' ? 'flag-red' : (s === 'In scadenza' ? 'flag-orange' : (s === 'Pagato' ? 'up' : 'muted')));
    return `<a class="back" href="#/gestione">‹ Gestione</a>${ui.hdr('Gestione', 'Fatture', `<a class="round edit-only" href="#/fattura/nuova" aria-label="Nuova fattura" style="background:var(--wine);color:#fff;border:0">+</a>`)}
      <div class="grid2"><div class="kpi"><span class="l">Da pagare</span><span class="v">${f.eur(F.E5)}</span><span class="d ${F.G5 > 0 ? 'down' : 'muted'}">${f.eur(F.G5)} scaduti</span></div>
        <div class="kpi"><span class="l">Pagato</span><span class="v">${f.eur(F.C5)}</span><span class="d muted">${f.int(F.I5)} documenti</span></div></div>
      <div class="seg"><a class="${filtro === 'aperte' ? 'on' : ''}" href="#/fatture?f=aperte">Da pagare</a><a class="${filtro === 'pagate' ? 'on' : ''}" href="#/fatture?f=pagate">Pagate</a><a class="${filtro === 'tutte' ? 'on' : ''}" href="#/fatture?f=tutte">Tutte</a></div>
      <div class="list">${righe.length ? righe.map((x) => `<a class="li" href="#/fattura/${x.id}"><span class="main"><span class="t">${esc(x.fornitore || 'Fornitore?')}</span><span class="s">${esc(x.tipo || '')} del ${esc(d.short(x.data))}${x.scadenza ? ' · scade ' + esc(d.short(x.scadenza)) : ''} · <span class="${cls(x.stato)}">${esc(x.stato || 'senza importo')}</span></span></span><span class="r"><b>${f.eur(x.importo)}</b></span><span class="chev">›</span></a>`).join('') : '<div class="empty">Nessun documento.</div>'}</div>`;
  });
  A.route(/^#\/fattura\/([\w-]+)$/, 'gestione', (m) => {
    const isNew = m[1] === 'nuova';
    const x = isNew ? { id: '', data: d.today(), fornitore: '', tipo: 'Fattura', importo: null, scadenza: null, pagatoIl: null, modalita: '', note: '' } : A.db.fatture.find((y) => y.id === m[1]);
    if (!x) return '<div class="empty">Documento non trovato.</div>';
    const forn = A.db.settings.fornitori || [];
    const st = isNew ? null : A.E().statoFattura(x);
    const pagIso = typeof x.pagatoIl === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x.pagatoIl);
    return `<a class="back" href="#/fatture">‹ Fatture</a>${ui.hdr('Fatture', isNew ? 'Nuovo documento' : (x.fornitore || 'Documento'))}
      <form class="stack" data-fid="${x.id}" onsubmit="return false">
        <div class="grid2">${field('Data', `<input type="date" name="data" value="${x.data || ''}">`)}${field('Tipo', `<select name="tipo">${['Fattura', 'Scontrino'].concat(x.tipo && !['Fattura', 'Scontrino'].includes(x.tipo) ? [x.tipo] : []).map((t) => `<option ${t === x.tipo ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>`)}</div>
        ${field('Fornitore', `<input name="fornitore" list="fornlist" value="${esc(x.fornitore)}" autocomplete="off"><datalist id="fornlist">${forn.map((n) => `<option value="${esc(n)}">`).join('')}</datalist>`)}
        ${field('Importo €', `<input name="importo" inputmode="decimal" value="${f.inNum(x.importo)}">`)}
        <div class="grid2">${field('Scadenza', `<input type="date" name="scadenza" value="${x.scadenza || ''}">`)}${pagIso || !x.pagatoIl ? field('Pagato il', `<input type="date" name="pagatoIl" value="${x.pagatoIl || ''}">`) : field('Pagato il', `<input name="pagatoIl" value="${esc(x.pagatoIl)}">`)}</div>
        ${field('Modalità di pagamento', `<input name="modalita" value="${esc(x.modalita)}">`)}
        ${field('Note', `<textarea name="note">${esc(x.note)}</textarea>`)}
        ${st ? `<div class="card">${ui.row('Stato', esc(st))}</div>` : ''}
        <button class="btn" data-action="fattSave">${isNew ? 'Aggiungi' : 'Salva'}</button>
        ${!isNew && !x.pagatoIl ? `<button class="btn sec" data-action="fattPagaOggi" data-fid="${x.id}">Segna pagata oggi</button>` : ''}
        ${!isNew ? `<button class="btn danger small" data-action="fattDelete" data-fid="${x.id}">Elimina documento</button>` : ''}
      </form>`;
  });
  A.actions.fattSave = (el) => {
    const fm = el.closest('form'), g = (n) => fm.elements[n].value.trim();
    const imp = num(g('importo'));
    if (g('importo') && imp === null) { A.toast('Importo non valido', 2000); return; }
    let x = A.db.fatture.find((y) => y.id === fm.dataset.fid);
    if (!x) { x = { id: A.uid('f') }; A.db.fatture.push(x); }
    Object.assign(x, { data: g('data') || null, fornitore: g('fornitore'), tipo: g('tipo'), importo: imp, scadenza: g('scadenza') || null, pagatoIl: g('pagatoIl') || null, modalita: g('modalita'), note: g('note') });
    if (x.fornitore && !(A.db.settings.fornitori || []).includes(x.fornitore)) (A.db.settings.fornitori = A.db.settings.fornitori || []).push(x.fornitore);
    A.commit('Salvato'); A.go('#/fatture');
  };
  A.actions.fattPagaOggi = (el) => { const x = A.db.fatture.find((y) => y.id === el.dataset.fid); x.pagatoIl = d.today(); A.commit('Segnata pagata'); A.render(); };
  A.actions.fattDelete = (el) => { if (!confirm('Eliminare questo documento?')) return; A.db.fatture = A.db.fatture.filter((y) => y.id !== el.dataset.fid); A.commit('Eliminato'); A.go('#/fatture'); };

  // ---------- Calcolatrice ----------
  const CALC = [
    ['Costo per bottiglia con omaggi', [['prezzoListino', 'Prezzo di listino a bottiglia (senza IVA)'], ['bottPerCartone', 'Bottiglie per cartone'], ['cartoniPagati', 'Cartoni pagati'], ['cartoniOmaggio', 'Cartoni in omaggio']],
      [['C9', 'Bottiglie totali', 'int'], ['C10', 'Spesa totale con IVA', 'eur'], ['C11', 'Costo reale a bottiglia (senza IVA)', 'eur'], ['C12', 'Costo reale a bottiglia (con IVA)', 'eur'], ['C13', 'Sconto effettivo sul listino', 'pct']]],
    ['IVA', [['iva', 'Aliquota IVA (es. 22%)', 'pct'], ['importoSenzaIva', 'Importo senza IVA'], ['importoConIva', 'Importo con IVA']],
      [['F7', 'Senza IVA → con IVA', 'eur'], ['F9', 'Con IVA → senza IVA', 'eur'], ['F10', 'di cui IVA', 'eur']]],
    ['Prezzo con ricarico', [['costoRicarico', 'Costo di acquisto (senza IVA)'], ['ricarico', 'Ricarico (es. 40%)', 'pct']],
      [['C18', 'Costo con IVA', 'eur'], ['C19', 'Prezzo esatto', 'eur'], ['C20', 'Prezzo arrotondato ai 50 centesimi', 'eur'], ['C21', 'Guadagno a bottiglia', 'eur']]],
    ['Margine su un prezzo', [['prezzoMargine', 'Prezzo di vendita'], ['costoMargine', 'Costo di acquisto (senza IVA)']],
      [['F18', 'Costo con IVA', 'eur'], ['F19', 'Guadagno', 'eur'], ['F20', 'Margine sul prezzo', 'pct'], ['F21', 'Ricarico sul costo', 'pct']]],
    ['Sconto al cliente', [['prezzoPieno1', 'Prezzo pieno'], ['sconto1', 'Sconto (es. 10%)', 'pct'], ['prezzoVoluto', 'Prezzo che vuoi fare']],
      [['C27', 'Prezzo scontato', 'eur'], ['C29', 'Sconto corrispondente', 'pct']]],
    ['Guadagno con lo sconto', [['prezzoPieno2', 'Prezzo pieno'], ['sconto2', 'Sconto (es. 10%)', 'pct'], ['costoSconto', 'Costo di acquisto (senza IVA)']],
      [['F28', 'Guadagno senza sconto', 'eur'], ['F29', 'Guadagno con sconto', 'eur']]],
  ];
  A.route(/^#\/calcolatrice$/, 'gestione', () => {
    const c = A.db.calcolatrice || (A.db.calcolatrice = {}), r = EN.calcolatrice(c);
    const shown = (k, t) => (t === 'pct' ? (EN.isNum(c[k]) ? String(Math.round(c[k] * 10000) / 100).replace('.', ',') : '') : f.inNum(c[k]));
    return `<a class="back" href="#/gestione">‹ Gestione</a>${ui.hdr('Gestione', 'Calcolatrice')}
      <p class="note">Non è collegata al resto del gestionale, come nel file. Le percentuali si scrivono come numero (22 = 22%).</p>
      ${CALC.map(([tit, ins, outs]) => `<div class="card"><h2>${esc(tit)}</h2>
        ${ins.map(([k, l, t]) => field(l + (t === 'pct' ? ' %' : ''), `<input inputmode="decimal" value="${shown(k, t)}" data-k="${k}" data-t="${t || ''}" data-change="calcField">`)).join('')}
        <div class="calc" style="margin-top:8px">${outs.map(([k, l, t]) => ui.row(l, t === 'pct' ? f.pct(r[k]) : (t === 'int' ? f.num(r[k]) : f.eur(r[k])))).join('')}</div></div>`).join('')}`;
  });
  A.actions.calcField = (el) => {
    let v = num(el.value);
    if (el.value.trim() !== '' && v === null) { A.toast('Numero non valido', 2000); return; }
    if (v !== null && el.dataset.t === 'pct') v = v / 100;
    A.db.calcolatrice[el.dataset.k] = v; A.commit(false); A.render();
  };

  // ---------- Impostazioni ----------
  A.route(/^#\/impostazioni$/, 'gestione', () => {
    const s = A.db.settings, pet = A.db.products.filter((p) => p.mag === 'PET' && p.nome);
    const pc = (v) => (EN.isNum(v) ? String(Math.round(v * 10000) / 100).replace('.', ',') : '');
    return `<a class="back" href="#/gestione">‹ Gestione</a>${ui.hdr('Gestione', 'Impostazioni')}
      <div class="card"><h2>Modo d'uso</h2>
        <label class="row" style="cursor:pointer"><span>Sola consultazione (i dati si scrivono in LibreOffice)</span><input type="checkbox" ${A.ro() ? 'checked' : ''} data-change="toggleRo" style="width:24px;height:24px"></label>
        <p class="note">Con la sola consultazione l'app mostra numeri e grafici e si aggiorna con Home › Aggiorna dal file. Se la disattivi puoi scrivere anche qui, ma il prossimo aggiornamento dal file sostituisce quello che hai scritto nell'app.</p></div>
      <div class="card"><h2>Spesa di gestione</h2>
        ${field('Euro al giorno sottratti al guadagno (Registro R5)', `<input inputmode="decimal" value="${f.inNum(s.spesaGestione)}" data-change="setSpesa">`)}
        <p class="note">Come nel file: cifra fissa, tolta solo nei giorni con dati. I costi della sezione Costi oggi valgono circa ${f.eur(A.E().costiAnno(A.anno()).Q5)} al giorno.</p></div>
      <div class="card"><h2>IVA, ricarico e soglia per magazzino</h2>
        ${ui.tbl(['Magazzino', 'IVA %', 'Ricarico %', 'Soglia %'], EN.ALL_MAGS.map((mg) => {
          const m = s.magazzini[mg] || {};
          return [esc(mg)].concat(['iva', 'ricarico', 'soglia'].map((k) => `<input class="qty" style="width:64px" inputmode="decimal" value="${pc(m[k])}" aria-label="${k} ${esc(mg)}" data-mag="${esc(mg)}" data-k="${k}" data-change="setMag">`));
        }))}
        <p class="note">Cambiare questi valori ricalcola prezzi consigliati e segnalazioni, come nelle celle I, K, M dell'intestazione di ogni magazzino.</p></div>
      <div class="card"><h2>Fornitori</h2>
        ${field('Elenco fornitori (uno per riga)', `<textarea rows="6" data-change="setFornitori">${esc((s.fornitori || []).join('\n'))}</textarea>`)}
        ${[0, 1, 2].map((i) => field('Fornitore seguito in Dashboard ' + (i + 1), `<select data-i="${i}" data-change="setSeguito"><option value=""></option>${(s.fornitori || []).map((n) => `<option ${n === (s.fornitoriSeguiti || [])[i] ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>`)).join('')}</div>
      <div class="card"><h2>Report PET e Box</h2>
        ${(s.reportBlocchi || []).map((b, bi) => `<div class="stack" style="margin-bottom:12px">${field('Titolo blocco ' + (bi + 1), `<input value="${esc(b.titolo)}" data-b="${bi}" data-change="setRepTit">`)}
          ${b.refs.concat(['']).map((n, ri) => `<select data-b="${bi}" data-r="${ri}" data-change="setRepRef" aria-label="Referenza ${ri + 1}"><option value="">${ri < b.refs.length ? '— togli —' : '+ aggiungi referenza'}</option>${pet.map((p) => `<option ${p.nome === n ? 'selected' : ''}>${esc(p.nome)}</option>`).join('')}${n && !pet.some((p) => p.nome === n) ? `<option selected>${esc(n)}</option>` : ''}</select>`).join('')}</div>`).join('')}</div>`;
  });
  A.actions.toggleRo = (el) => { A.db.settings.soloConsultazione = el.checked; A.commit(el.checked ? 'Sola consultazione attiva' : 'Modifica attiva'); A.render(); };
  A.actions.setSpesa = (el) => { const v = num(el.value); if (v === null) { A.toast('Numero non valido', 2000); return; } A.db.settings.spesaGestione = v; A.commit(); A.render(); };
  A.actions.setMag = (el) => { const v = num(el.value); if (v === null) { A.toast('Numero non valido', 2000); return; } A.db.settings.magazzini[el.dataset.mag][el.dataset.k] = v / 100; A.commit(); A.render(); };
  A.actions.setFornitori = (el) => { A.db.settings.fornitori = el.value.split('\n').map((x) => x.trim()).filter(Boolean); A.commit(); A.render(); };
  A.actions.setSeguito = (el) => { const s = A.db.settings; const a = [0, 1, 2].map((i) => (s.fornitoriSeguiti || [])[i] || ''); a[el.dataset.i] = el.value; s.fornitoriSeguiti = a.filter(Boolean); A.commit(); A.render(); };
  A.actions.setRepTit = (el) => { A.db.settings.reportBlocchi[el.dataset.b].titolo = el.value.trim(); A.commit(); };
  A.actions.setRepRef = (el) => {
    const b = A.db.settings.reportBlocchi[el.dataset.b], ri = Number(el.dataset.r);
    if (el.value) { if (ri < b.refs.length) b.refs[ri] = el.value; else b.refs.push(el.value); } else b.refs.splice(ri, 1);
    A.commit(); A.render();
  };

  // ---------- Backup ----------
  A.route(/^#\/backup$/, 'gestione', async (m, q) => {
    const snaps = await GDStore.snapshots();
    let est = '';
    try { if (navigator.storage && navigator.storage.estimate) { const e = await navigator.storage.estimate(); est = f.num((e.usage || 0) / 1048576) + ' MB usati'; } } catch (e) { /* ignorato */ }
    const meta = A.db.meta || {}, rep = meta.reportImport;
    return `<a class="back" href="#/gestione">‹ Gestione</a>${ui.hdr('Gestione', 'Backup e file')}
      ${q.import && rep ? `<div class="card"><h2>File importato</h2>${ui.row('Prodotti', f.int(rep.prodotti))}${ui.row('Carichi', f.int(rep.carichi))}${ui.row('Giorni con vendite', f.int(rep.giorniVendite))}${ui.row('Giornate di cassa', f.int(rep.giorniRegistro))}${ui.row('Voci di costo', f.int(rep.costi))}${ui.row('Fatture', f.int(rep.fatture))}
        ${rep.avvisi.length ? `<p class="note flag-orange">${rep.avvisi.length} avvisi:<br>${rep.avvisi.slice(0, 20).map(esc).join('<br>')}</p>` : '<p class="note">Nessun avviso.</p>'}<a class="btn" href="#/">Vai alla Home</a></div>` : ''}
      <div class="card"><h2>Dati su questo iPhone</h2>${ui.row('Ultimo salvataggio', meta.salvatoIl ? esc(new Date(meta.salvatoIl).toLocaleString('it-IT')) : '–')}${meta.importatoDa ? ui.row('Importato da', esc(meta.importatoDa)) : ''}${est ? ui.row('Spazio', est) : ''}
        <p class="note">Esporta un backup ogni tanto e salvalo in File › iCloud Drive: se cancelli l'app o i dati di Safari, i dati sul telefono si perdono.</p></div>
      <button class="btn" data-action="exportJson">Esporta backup completo (.json)</button>
      <button class="btn sec" data-action="exportXlsx">Esporta in Excel (.xlsx)</button>
      <label class="btn sec" for="rjson">Ripristina da un backup (.json)</label><input id="rjson" type="file" accept=".json,application/json" hidden data-change="restoreJson">
      <label class="btn sec" for="rods">Aggiorna dal file .ods (sostituisce i dati)</label><input id="rods" type="file" accept=".ods" hidden data-change="reimportOds">
      <div class="card"><h2>Copie automatiche</h2><p class="note">Una copia al giorno, ultime 30, salvate sul telefono.</p>
        ${snaps.length ? snaps.map((k) => `<div class="row"><span>${esc(d.short(k))}</span><button class="btn small sec" style="width:auto" data-action="restoreSnap" data-k="${k}">Ripristina</button></div>`).join('') : '<p class="note">Nessuna copia ancora.</p>'}</div>
      <button class="btn danger small" data-action="wipeAll">Cancella tutti i dati dall'app</button>`;
  });
  const stamp = () => d.today() + '_' + new Date().toTimeString().slice(0, 5).replace(':', '');
  A.actions.exportJson = async () => { await A.flush(); A.downloadFile('GustoDivino_backup_' + stamp() + '.json', new Blob([JSON.stringify(A.db)], { type: 'application/json' })); };
  async function replaceDb(db, msg) { A.db = db; A.engine = null; await A.flush(); A.toast(msg, 2500); }
  A.actions.restoreJson = async (el) => {
    const file = el.files[0]; if (!file) return;
    try {
      const db = JSON.parse(await file.text()); if (!db.settings || !db.products) throw new Error('non è un backup di Gusto Divino');
      if (!confirm('Sostituire TUTTI i dati attuali con il backup "' + file.name + '"? Prima viene scaricata una copia dei dati attuali.')) return;
      await A.actions.exportJson(); await replaceDb(db, 'Backup ripristinato'); A.go('#/');
    } catch (e) { A.toast('Backup non valido: ' + e.message, 5000); }
  };
  A.actions.reimportOds = async (el) => {
    const file = el.files[0]; if (!file) return;
    if (!A.ro()) { if (!confirm('Importare "' + file.name + '" sostituendo TUTTI i dati dell\'app? Prima viene scaricata una copia dei dati attuali.')) return; }
    try {
      if (!A.ro()) await A.actions.exportJson();
      const { db, report } = GDOds.importGusto(await GDOds.readOdsFile(await file.arrayBuffer()));
      db.meta = { importatoDa: file.name, importatoIl: new Date().toISOString(), reportImport: report };
      db.settings.soloConsultazione = A.ro();
      await replaceDb(db, 'File importato'); A.go('#/backup?import=1');
    } catch (e) { A.toast('Importazione non riuscita: ' + e.message, 6000); }
  };
  A.actions.restoreSnap = async (el) => {
    if (!confirm('Tornare ai dati della copia del ' + d.short(el.dataset.k) + '? Prima viene scaricata una copia dei dati attuali.')) return;
    await A.actions.exportJson(); await replaceDb(await GDStore.snapshot(el.dataset.k), 'Copia ripristinata'); A.go('#/');
  };
  A.actions.wipeAll = async () => {
    if (!confirm('Cancellare tutti i dati dall\'app? Prima viene scaricata una copia.')) return;
    if (!confirm('Confermi? Questa operazione non si può annullare.')) return;
    await A.actions.exportJson(); await replaceDb(GDStore.emptyDb(), 'Dati cancellati'); A.go('#/benvenuto');
  };

  // Esportazione Excel: un foglio per area, con i valori calcolati dall'app.
  A.actions.exportXlsx = () => {
    const E = A.E(), Y = A.anno(), wb = XLSX.utils.book_new();
    const add = (name, rows) => XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), name);
    const v = (x) => (x === null || x === undefined ? '' : x);
    const reg = E.registroAnno(Y);
    add('Registro', [['Data', 'Chiusura', 'Extra', 'Totale', 'Omaggi', 'Sconti', 'Guadagno', 'Guadagno netto', 'Margine %', 'Margine netto %', 'Extra %', 'NR scontrini', 'Scontrino medio', 'Incidenza sconti %', 'Note']]
      .concat(reg.rows.map((r) => [r.A, v(r.B), v(r.C), r.D, r.E, v(r.F), r.G, v(r.H), v(r.I), v(r.J), v(r.K), v(r.L), v(r.M), v(r.N), r.O])));
    add('Contatori', [['Data', 'Incasso', 'Guadagno'].concat(EN.MAGS.map((m) => 'Incasso ' + m), EN.MAGS.map((m) => 'Guadagno ' + m), ['Omaggi a prezzo vendita', 'Omaggi a costo'])]
      .concat(reg.rows.map((r) => { const c = E.contatori(r.A); return [r.A, c.B, c.C].concat(EN.MAGS.map((m) => c.per[m].inc), EN.MAGS.map((m) => c.per[m].gua), [c.R, c.S]); })));
    add('Magazzino', [['Magazzino', 'Prodotto', 'Produttore / appartenenza', 'Scorte iniziali', 'Caricate', 'Vendute', 'Omaggi', 'Giacenza', 'Acquisto', 'Acquisto + IVA', 'Prezzo consigliato', 'Vendita', 'Guadagno', 'Ricarico', 'Margine', 'Giacenza media', 'Rotazione', 'Valore giacenza', 'Litri', 'Tipo']]
      .concat(EN.ALL_MAGS.flatMap((m) => A.db.products.filter((p) => p.mag === m && p.nome).sort((a, b) => a.ordine - b.ordine).map((p) => { const r = E.productRow(p); return [m, p.nome, p.mag === 'Promo' ? p.appartenenza : p.produttore, r.C, r.D, r.E, r.F, r.G, v(r.H), v(r.I), v(r.J), v(r.K), v(r.L), v(r.M), v(r.N), r.O, v(r.P), v(r.Q), v(p.litri), p.tipo || '']; }))));
    const byId = new Map(A.db.products.map((p) => [p.id, p]));
    add('Scarico', [['Data', 'Tipo', 'Magazzino', 'Prodotto', 'Pezzi']].concat(Object.keys(A.db.scarico).sort().flatMap((dt) => ['v', 'o'].flatMap((t) => Object.entries(A.db.scarico[dt][t] || {}).map(([pid, q]) => { const p = byId.get(pid) || {}; return [dt, t === 'v' ? 'Venduta' : 'Omaggio', p.mag || '', p.nome || pid, q]; })))));
    add('Carichi', [['Data', 'Magazzino', 'Prodotto', 'Pezzi']].concat(A.db.carichi.flatMap((c) => Object.entries(c.righe).map(([pid, q]) => [c.data || '', c.mag, (byId.get(pid) || {}).nome || pid, q]))));
    const K = E.costiAnno(Y);
    add('Costi', [['Voce', 'Categoria', 'Giorno'].concat(EN.MESI.flatMap((m) => [m, 'Pagato il']), ['Totale', 'Pagato', 'Da pagare'])]
      .concat(K.rows.map((r) => [r.voce, r.categoria, v(r.giorno)].concat(r.mesi.flatMap((x) => [v(x.importo), v(x.pagatoIl)]), [r.AC, r.AD, r.AE]))));
    add('Fatture', [['Data', 'Fornitore', 'Tipo', 'Importo', 'Scadenza', 'Pagato il', 'Modalità', 'Stato', 'Note']]
      .concat(E.fatture(Y).righe.map((x) => [v(x.data), x.fornitore, x.tipo, v(x.importo), v(x.scadenza), v(x.pagatoIl), x.modalita, v(x.stato), x.note])));
    const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
    A.downloadFile('GustoDivino_' + Y + '_' + stamp() + '.xlsx', new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  };
})();
