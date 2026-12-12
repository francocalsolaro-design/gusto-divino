/* Nucleo dell'interfaccia: stato, formattazione, router, salvataggio. */
(function (root) {
  'use strict';
  const EN = root.GDEngine;
  const App = root.GDApp = { db: null, engine: null, screens: {}, ui: {} };

  // ---------- formattazione ----------
  const nf2 = new Intl.NumberFormat('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const nf1 = new Intl.NumberFormat('it-IT', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const nf0 = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 0 });
  const nfq = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 2 });
  const ok = (v) => typeof v === 'number' && isFinite(v);
  App.f = {
    eur: (v) => (ok(v) ? nf2.format(v) + ' €' : '–'),
    eur0: (v) => (ok(v) ? nf0.format(v) + ' €' : '–'),
    num: (v) => (ok(v) ? nfq.format(v) : '–'),
    int: (v) => (ok(v) ? nf0.format(v) : '–'),
    pct: (v) => (ok(v) ? nf1.format(v * 100) + '%' : '–'),      // frazione -> %
    pct100: (v) => (ok(v) ? nf1.format(v) + '%' : '–'),         // già ×100
    inEur: (v) => (ok(v) ? nf2.format(v) : ''),                  // per i campi di input
    inNum: (v) => (ok(v) ? String(v).replace('.', ',') : ''),
  };
  App.parseNum = function (s) {
    if (s === null || s === undefined) return null;
    s = String(s).replace(/[€\s]/g, '').replace(/%$/, '');
    if (s === '') return null;
    if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
    const n = Number(s);
    return isFinite(n) ? n : null;
  };
  const GG = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'];
  const MM = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
  App.d = {
    today: () => { const n = new Date(); return new Date(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate())).toISOString().slice(0, 10); },
    add: (iso, n) => EN.iso(EN.parse(iso) + n * 86400000),
    long: (iso) => { const t = new Date(EN.parse(iso)); return GG[t.getUTCDay()] + ' ' + t.getUTCDate() + ' ' + MM[t.getUTCMonth()] + ' ' + t.getUTCFullYear(); },
    short: (iso) => { if (!iso) return ''; const t = new Date(EN.parse(iso)); return String(t.getUTCDate()).padStart(2, '0') + '/' + String(t.getUTCMonth() + 1).padStart(2, '0') + '/' + t.getUTCFullYear(); },
    dm: (iso) => { const t = new Date(EN.parse(iso)); return GG[t.getUTCDay()].slice(0, 3) + ' ' + t.getUTCDate(); },
    mese: (m) => MM[m - 1],
    Mese: (m) => EN.MESI[m - 1],
  };
  App.esc = (s) => String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  App.uid = (p) => (p || 'x') + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  // ---------- motore (ricreato dopo ogni modifica) ----------
  App.E = function () { if (!App.engine) App.engine = EN.createEngine(App.db, App.d.today()); return App.engine; };
  App.anno = function () { return Number(sessionStorage.getItem('anno')) || Number(App.d.today().slice(0, 4)); };
  App.setAnno = function (y) { sessionStorage.setItem('anno', String(y)); };
  App.anniDisponibili = function () {
    const s = new Set([Number(App.d.today().slice(0, 4))]);
    for (const d of Object.keys(App.db.giorni)) s.add(Number(d.slice(0, 4)));
    for (const d of Object.keys(App.db.scarico)) s.add(Number(d.slice(0, 4)));
    if (App.db.settings.annoFile) s.add(App.db.settings.annoFile);
    return [...s].sort();
  };

  // ---------- salvataggio ----------
  let saveTimer = null;
  App.commit = function (msg) {
    App.engine = null;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(async () => {
      try { await GDStore.save(App.db); if (msg !== false) App.toast(msg || 'Salvato'); }
      catch (e) { App.toast('Errore di salvataggio: ' + e.message, 5000); }
    }, 250);
  };
  App.flush = async function () { clearTimeout(saveTimer); await GDStore.save(App.db); };
  window.addEventListener('pagehide', () => { if (saveTimer) { clearTimeout(saveTimer); GDStore.save(App.db); } });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && saveTimer) { clearTimeout(saveTimer); GDStore.save(App.db); } });

  let toastT = null;
  App.toast = function (text, ms) {
    let el = document.querySelector('.toast');
    if (!el) { el = document.createElement('div'); el.className = 'toast'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
    el.textContent = text; el.classList.add('show');
    clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('show'), ms || 1400);
  };

  // ---------- componenti ----------
  App.ui.hdr = (kicker, title, right, back) => `${back ? `<a class="back" href="${back}">‹ Indietro</a>` : ''}<header class="hdr"><div><div class="k">${App.esc(kicker)}</div><h1>${App.esc(title)}</h1></div>${right || ''}</header>`;
  App.ui.brand = () => `<div class="brand"><img src="icons/logo-mark.png" alt=""><div class="wm"><span class="gd">Gusto <span>Divino</span></span><span class="sub">Il tuo sommelier di fiducia</span></div></div>`;
  App.ui.logoBig = () => `<div class="logo-big"><img src="icons/logo-mark.png" alt=""><div class="wm"><span class="gd">Gusto <span>Divino</span></span><span class="sub">Il tuo sommelier di fiducia</span></div></div>`;
  App.ui.row = (l, v, cls) => `<div class="row ${cls || ''}"><span>${App.esc(l)}</span><b>${v}</b></div>`;
  App.ui.yearChips = (base, y) => `<div class="chips">${App.anniDisponibili().map((a) => `<a class="chip ${a === y ? 'on' : ''}" href="${base}${base.includes('?') ? '&' : '?'}anno=${a}" data-anno="${a}">${a}</a>`).join('')}</div>`;
  App.ui.tbl = (head, rows, foot) => `<div class="tbl"><table><thead><tr>${head.map((h) => `<th>${App.esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => (typeof c === 'object' && c !== null ? `<td class="${c.cls || ''}">${c.v}</td>` : `<td>${c}</td>`)).join('')}</tr>`).join('')}${foot ? `<tr class="tot">${foot.map((c) => `<td>${c}</td>`).join('')}</tr>` : ''}</tbody></table></div>`;
  App.ui.cmp = (c, inverted) => (c ? `<span class="${(c.up !== !!inverted) ? 'up' : 'down'}">${App.esc(c.testo)}</span>` : '<span class="muted">nessun confronto</span>');

  const ICONS = {
    home: '<path d="M3 11l9-7 9 7"/><path d="M5 10v10h5v-6h4v6h5V10"/>',
    registro: '<rect x="4" y="4" width="16" height="17" rx="2"/><path d="M8 2v4M16 2v4M4 10h16M9 15h6"/>',
    statistiche: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    archivio: '<rect x="3" y="4" width="18" height="5" rx="1"/><path d="M5 9v11h14V9M10 13h4"/>',
    gestione: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/>',
  };
  const TABS = [['home', 'Home', '#/'], ['registro', 'Registro', '#/registro'], ['statistiche', 'Statistiche', '#/statistiche'], ['archivio', 'Archivio', '#/archivio'], ['gestione', 'Gestione', '#/gestione']];
  function tabbar(active) {
    return '<nav class="tabs" aria-label="Sezioni">' + TABS.map(([k, l, h]) => `<a href="${h}" class="${k === active ? 'on' : ''}"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICONS[k]}</svg>${l}</a>`).join('') + '</nav>';
  }

  // ---------- router ----------
  const routes = [];
  App.route = (re, tab, fn) => routes.push({ re, tab, fn });
  App.go = (h) => { if (location.hash === h) render(); else location.hash = h; };
  App.query = () => { const q = location.hash.split('?')[1] || ''; return Object.fromEntries(new URLSearchParams(q)); };
  async function render() {
    const h = (location.hash || '#/').split('?')[0];
    const main = document.getElementById('app');
    if (!App.db && h !== '#/benvenuto') { location.hash = '#/benvenuto'; return; }
    for (const r of routes) {
      const m = h.match(r.re);
      if (m) {
        try {
          const q = App.query();
          if (q.anno) App.setAnno(Number(q.anno));
          const html = await r.fn(m, q);
          main.innerHTML = html;
          if (App.ro()) App.applyRo(main);
          document.getElementById('tabs').innerHTML = tabbar(r.tab);
          if (App.after) { const a = App.after; App.after = null; a(main); }
        } catch (e) {
          console.error(e);
          main.innerHTML = `<div class="card"><h2>Si è verificato un errore</h2><p class="note">${App.esc(e.message)}</p><a class="btn sec" href="#/">Torna alla Home</a></div>`;
        }
        if (!App.keepScroll) window.scrollTo(0, 0);
        App.keepScroll = false;
        return;
      }
    }
    location.hash = '#/';
  }
  App.render = () => { App.keepScroll = true; render(); };
  window.addEventListener('hashchange', render);

  // azioni via data-action
  App.actions = {};
  document.addEventListener('click', (ev) => {
    const el = ev.target.closest('[data-action]'); if (!el) return;
    const fn = App.actions[el.dataset.action]; if (!fn) return;
    ev.preventDefault(); fn(el, ev);
  });
  document.addEventListener('change', (ev) => {
    const el = ev.target.closest('[data-change]'); if (!el) return;
    const fn = App.actions[el.dataset.change]; if (fn) fn(el, ev);
  });
  document.addEventListener('input', (ev) => {
    const el = ev.target.closest('[data-input]'); if (!el) return;
    const fn = App.actions[el.dataset.input]; if (fn) fn(el, ev);
  });

  // ---------- sola consultazione: i dati si aggiornano dal file LibreOffice ----------
  App.ro = () => !!(App.db && App.db.settings && App.db.settings.soloConsultazione);
  const RO_OK = ['regDate', 'vendDate', 'scSearch', 'refreshOds', 'importOdsFirst', 'restoreJsonFirst', 'startEmpty', 'exportJson', 'exportXlsx', 'restoreJson', 'reimportOds', 'restoreSnap', 'calcField', 'toggleRo'];
  App.applyRo = function (main) {
    main.querySelectorAll('.edit-only').forEach((el) => el.remove());
    main.querySelectorAll('[data-change],[data-action]').forEach((el) => {
      const a = el.dataset.change || el.dataset.action;
      if (RO_OK.includes(a)) return;
      if (el.matches('input,select,textarea')) { el.disabled = true; if (!el.value) el.placeholder = ''; }
      else el.remove();
    });
  };
  App.fileInfo = function () {
    const m = App.db.meta || {};
    if (!m.importatoIl) return '';
    const t = new Date(m.importatoIl);
    return `Dati da ${App.esc(m.importatoDa || 'file .ods')} · aggiornati il ${t.toLocaleDateString('it-IT')} alle ${t.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}`;
  };
  App.refreshButton = (label) => `<label class="btn" for="refreshods">${App.esc(label || 'Aggiorna dal file')}</label><input id="refreshods" type="file" accept=".ods,application/vnd.oasis.opendocument.spreadsheet" hidden data-change="refreshOds">`;
  App.actions.refreshOds = async function (el) {
    const file = el.files[0]; if (!file) return;
    if (!App.ro() && !confirm('Aggiornare dal file "' + file.name + '"? Quello che hai scritto nell\'app e non è nel file verrà sostituito.')) { el.value = ''; return; }
    App.toast('Aggiornamento in corso…', 10000);
    try {
      const { db, report } = GDOds.importGusto(await GDOds.readOdsFile(await file.arrayBuffer()));
      db.settings.soloConsultazione = App.db && App.db.settings ? App.db.settings.soloConsultazione !== false : true;
      db.meta = { importatoDa: file.name, importatoIl: new Date().toISOString(), reportImport: report };
      App.db = db; App.engine = null; await App.flush();
      App.toast(report.avvisi.length ? 'Aggiornato, con ' + report.avvisi.length + ' avvisi (vedi Backup e file)' : 'Dati aggiornati dal file', 3000);
      App.render();
    } catch (e) { App.toast('Aggiornamento non riuscito: ' + e.message, 6000); }
    el.value = '';
  };

  App.start = async function () {
    let db = null;
    try { db = await GDStore.load(); } catch (e) { console.error(e); }
    App.db = db || null;
    if (App.db && App.db.settings && App.db.settings.soloConsultazione === undefined) { App.db.settings.soloConsultazione = true; GDStore.save(App.db); }
    if (!App.db) { location.hash = '#/benvenuto'; }
    else if ((location.hash || '#/') === '#/benvenuto') location.hash = '#/';
    GDStore.persist();
    render();
  };
  App.downloadFile = async function (name, blob) {
    const file = new File([blob], name, { type: blob.type });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: name }); return true; } catch (e) { if (e.name === 'AbortError') return false; }
    }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
    return true;
  };
})(self);
