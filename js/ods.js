/* Lettura dei file .ods (LibreOffice Calc) e importazione nel formato dell'app.
   Funziona sia nel browser (DecompressionStream) sia in Node (zlib) per i test. */
(function (root) {
  'use strict';

  // ---------- ZIP ----------
  async function unzipEntry(buf, name, inflateRaw) {
    const u8 = new Uint8Array(buf);
    const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    let eocd = -1;
    for (let i = u8.length - 22; i >= Math.max(0, u8.length - 70000); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) throw new Error('Il file non è un archivio .ods valido');
    const n = dv.getUint16(eocd + 10, true);
    let p = dv.getUint32(eocd + 16, true);
    const dec = new TextDecoder();
    for (let k = 0; k < n; k++) {
      const method = dv.getUint16(p + 10, true);
      const csize = dv.getUint32(p + 20, true);
      const nlen = dv.getUint16(p + 28, true), xlen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true);
      const off = dv.getUint32(p + 42, true);
      const fname = dec.decode(u8.subarray(p + 46, p + 46 + nlen));
      if (fname === name) {
        const lnlen = dv.getUint16(off + 26, true), lxlen = dv.getUint16(off + 28, true);
        const data = u8.subarray(off + 30 + lnlen + lxlen, off + 30 + lnlen + lxlen + csize);
        const out = method === 0 ? data : await inflateRaw(data);
        return dec.decode(out);
      }
      p += 46 + nlen + xlen + clen;
    }
    throw new Error('content.xml non trovato nel file');
  }
  async function browserInflate(data) {
    const ds = new DecompressionStream('deflate-raw');
    const stream = new Blob([data]).stream().pipeThrough(ds);
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }

  // ---------- XML content -> celle ----------
  function decodeEntities(s) {
    return s.replace(/&(lt|gt|amp|quot|apos|#\d+|#x[0-9a-fA-F]+);/g, (m, e) => {
      if (e === 'lt') return '<'; if (e === 'gt') return '>'; if (e === 'amp') return '&'; if (e === 'quot') return '"'; if (e === 'apos') return "'";
      if (e[1] === 'x') return String.fromCodePoint(parseInt(e.slice(2), 16));
      return String.fromCodePoint(parseInt(e.slice(1), 10));
    });
  }
  function attr(tag, name) {
    const m = tag.match(new RegExp('\\s' + name + '="([^"]*)"'));
    return m ? decodeEntities(m[1]) : null;
  }
  // Restituisce { nomeFoglio: Map(riga -> Map(colonna -> {v, f})) }, righe e colonne da 1
  function parseContent(xml) {
    const sheets = {};
    let i = 0, sheet = null, row = 0, col = 0, rowRep = 1, rowCells = null;
    const L = xml.length;
    while (i < L) {
      const lt = xml.indexOf('<', i); if (lt < 0) break;
      const gt = xml.indexOf('>', lt); const tag = xml.slice(lt, gt + 1); i = gt + 1;
      if (tag.startsWith('<table:table ') || tag === '<table:table>') { sheet = new Map(); sheets[attr(tag, 'table:name')] = sheet; row = 0; continue; }
      if (!sheet) continue;
      if (tag.startsWith('<table:table-row')) {
        rowRep = Number(attr(tag, 'table:number-rows-repeated') || 1); col = 0; rowCells = new Map();
        if (tag.endsWith('/>')) { row += rowRep; rowCells = null; }
        continue;
      }
      if (tag === '</table:table-row>') {
        if (rowCells && rowCells.size) { const reps = Math.min(rowRep, 400); for (let k = 0; k < reps; k++) sheet.set(row + 1 + k, rowCells); }
        row += rowRep; rowCells = null; continue;
      }
      if (tag === '</table:table>') { sheet = null; continue; }
      if (tag.startsWith('<table:table-cell') || tag.startsWith('<table:covered-table-cell')) {
        const rep = Number(attr(tag, 'table:number-columns-repeated') || 1);
        const vt = attr(tag, 'office:value-type');
        const f = attr(tag, 'table:formula');
        let v = null, text = '';
        if (!tag.endsWith('/>')) {
          const close = tag.startsWith('<table:table-cell') ? '</table:table-cell>' : '</table:covered-table-cell>';
          const end = xml.indexOf(close, i);
          const inner = xml.slice(i, end); i = end + close.length;
          const ps = inner.match(/<text:p[^>]*>[\s\S]*?<\/text:p>|<text:p[^>]*\/>/g) || [];
          text = ps.map((p) => decodeEntities(p.replace(/<text:s[^>]*\/>/g, ' ').replace(/<[^>]+>/g, ''))).join('\n');
        }
        if (vt === 'float' || vt === 'percentage' || vt === 'currency') v = Number(attr(tag, 'office:value'));
        else if (vt === 'date') v = { date: (attr(tag, 'office:date-value') || '').slice(0, 10) };
        else if (vt === 'boolean') v = attr(tag, 'office:boolean-value') === 'true';
        else if (vt === 'string') v = text;
        if (v !== null || f) { const reps = Math.min(rep, 200); for (let k = 0; k < reps; k++) rowCells.set(col + 1 + k, { v, f }); }
        col += rep;
        continue;
      }
    }
    return sheets;
  }

  // ---------- helper colonne ----------
  function colNum(s) { let n = 0; for (const ch of s) n = n * 26 + (ch.charCodeAt(0) - 64); return n; }
  function colName(n) { let s = ''; while (n > 0) { const r = (n - 1) % 26; s = String.fromCharCode(65 + r) + s; n = Math.floor((n - 1) / 26); } return s; }

  const BLOCCHI = [
    // mag, riga intestazione Magazzino, prima/ultima riga prodotti, prima colonna Scarico
    { mag: 'PET', h: 7, a: 10, b: 59, sc: 'C' },
    { mag: '2Palme', h: 62, a: 65, b: 164, sc: 'BC' },
    { mag: 'Sarmenti', h: 167, a: 170, b: 219, sc: 'FA' },
    { mag: 'Distillati', h: 222, a: 225, b: 324, sc: 'HA' },
    { mag: "'26", h: 327, a: 330, b: 579, sc: 'KY' },
    { mag: "'27", h: 582, a: 585, b: 834, sc: 'UQ' },
    { mag: 'Varie', h: 837, a: 840, b: 989, sc: 'AEI' },
    { mag: 'Promo', h: 992, a: 995, b: 1069, sc: 'AKE' },
  ];

  // Converte i fogli del gestionale nel database dell'app
  function importGusto(sheets) {
    const need = ['Registro', 'Magazzino', 'Scarico', 'Costi', 'Fatture'];
    for (const n of need) if (!sheets[n]) throw new Error('Nel file manca il foglio "' + n + '": non sembra il gestionale Gusto Divino');
    const get = (sh, ref) => {
      const m = ref.match(/^([A-Z]+)(\d+)$/); const r = sheets[sh].get(Number(m[2]));
      const c = r && r.get(colNum(m[1])); return c ? c.v : null;
    };
    const num = (v) => (typeof v === 'number' && isFinite(v) ? v : null);
    const str = (v) => (typeof v === 'string' ? v.trim() : (typeof v === 'number' ? String(v) : ''));
    const dat = (v) => (v && v.date ? v.date : null);
    const report = { prodotti: 0, carichi: 0, giorniVendite: 0, giorniRegistro: 0, costi: 0, fatture: 0, avvisi: [] };

    // Magazzino
    const products = [], magazzini = {}, carichi = [];
    let uid = 0; const newId = (p) => p + (++uid).toString(36) + Date.now().toString(36).slice(-4);
    const rowMap = {}; // mag -> {riga: id}
    for (const B of BLOCCHI) {
      magazzini[B.mag] = { iva: num(get('Magazzino', 'I' + B.h)) ?? 0.22, ricarico: num(get('Magazzino', 'K' + B.h)) ?? 0.4, soglia: num(get('Magazzino', 'M' + B.h)) ?? 0.3 };
      rowMap[B.mag] = {};
      for (let r = B.a; r <= B.b; r++) {
        const nome = str(get('Magazzino', 'A' + r));
        if (!nome) continue;
        const p = { id: newId('p'), mag: B.mag, nome, ordine: r - B.a,
          scorteIniziali: num(get('Magazzino', 'C' + r)), prezzoAcquisto: num(get('Magazzino', 'H' + r)), prezzoVendita: num(get('Magazzino', 'K' + r)),
          litri: num(get('Magazzino', 'R' + r)), tipo: str(get('Magazzino', 'S' + r)) || '' };
        if (B.mag === 'Promo') { p.appartenenza = str(get('Magazzino', 'B' + r)); p.produttore = ''; } else p.produttore = str(get('Magazzino', 'B' + r));
        if (p.litri === null && str(get('Magazzino', 'R' + r))) p.litri = Number(str(get('Magazzino', 'R' + r))) || null;
        products.push(p); rowMap[B.mag][r] = p.id;
      }
      // carichi: colonne AC..CZ, data nella riga h+1
      for (let c = colNum('AC'); c <= colNum('CZ'); c++) {
        const righe = {}; let any = false;
        for (let r = B.a; r <= B.b; r++) {
          const q = num(get('Magazzino', colName(c) + r));
          if (q !== null && q !== 0 && rowMap[B.mag][r]) { righe[rowMap[B.mag][r]] = q; any = true; }
          else if (q !== null && q !== 0) report.avvisi.push('Carico in ' + B.mag + ' riga ' + r + ' senza prodotto: ignorato');
        }
        if (any) carichi.push({ id: newId('c'), mag: B.mag, numero: c - colNum('AC') + 1, data: dat(get('Magazzino', colName(c) + (B.h + 1))), righe });
      }
    }
    report.prodotti = products.length; report.carichi = carichi.length;

    // Scarico
    const scarico = {};
    const sh = sheets.Scarico;
    for (const B of BLOCCHI) {
      const c0 = colNum(B.sc), n = B.b - B.a + 1;
      for (const [base, key] of [[7, 'v'], [403, 'o']]) {
        for (let r = base; r < base + 366; r++) {
          const row = sh.get(r); if (!row) continue;
          const dcell = row.get(1); const d = dcell && dat(dcell.v); if (!d) continue;
          for (let k = 0; k < n; k++) {
            const cell = row.get(c0 + k); const q = cell ? num(cell.v) : null;
            if (q === null || q === 0 || (cell.f)) continue;
            const pid = rowMap[B.mag][B.a + k];
            if (!pid) { report.avvisi.push('Scarico ' + d + ' colonna ' + colName(c0 + k) + ': quantità senza prodotto, ignorata'); continue; }
            scarico[d] = scarico[d] || { v: {}, o: {} };
            scarico[d][key][pid] = (scarico[d][key][pid] || 0) + q;
          }
        }
      }
    }
    report.giorniVendite = Object.keys(scarico).length;

    // Registro
    const giorni = {};
    let anno = null;
    for (let r = 6; r <= 371; r++) {
      const d = dat(get('Registro', 'A' + r)); if (!d) continue;
      if (anno === null) anno = Number(d.slice(0, 4));
      const g = { chiusura: num(get('Registro', 'B' + r)), sconti: num(get('Registro', 'F' + r)), scontrini: num(get('Registro', 'L' + r)), note: str(get('Registro', 'O' + r)) };
      if (g.chiusura !== null || g.sconti !== null || g.scontrini !== null || g.note) { giorni[d] = g; report.giorniRegistro++; }
    }
    anno = anno || new Date().getFullYear();
    const spesa = num(get('Registro', 'R5'));

    // Costi
    const costi = [];
    for (let r = 9; r <= 38; r++) {
      const voce = str(get('Costi', 'A' + r));
      const mesi = []; let any = false;
      for (let i = 0; i < 12; i++) {
        const imp = num(get('Costi', colName(5 + 2 * i) + r));
        const pag = dat(get('Costi', colName(6 + 2 * i) + r)) || (str(get('Costi', colName(6 + 2 * i) + r)) || null);
        mesi.push({ importo: imp, pagatoIl: pag }); if (imp !== null || pag) any = true;
      }
      if (!voce && !any) continue;
      costi.push({ id: newId('k'), voce, categoria: str(get('Costi', 'B' + r)), giorno: num(get('Costi', 'C' + r)), anni: { [anno]: mesi } });
    }
    report.costi = costi.length;

    // Fatture
    const fatture = [];
    for (let r = 9; r <= 608; r++) {
      const f = { data: dat(get('Fatture', 'A' + r)), fornitore: str(get('Fatture', 'B' + r)), tipo: str(get('Fatture', 'C' + r)), importo: num(get('Fatture', 'D' + r)),
        scadenza: dat(get('Fatture', 'E' + r)), pagatoIl: dat(get('Fatture', 'F' + r)) || (str(get('Fatture', 'F' + r)) || null), modalita: str(get('Fatture', 'G' + r)), note: str(get('Fatture', 'I' + r)) };
      if (!f.data && !f.fornitore && f.importo === null && !f.note) continue;
      f.id = newId('f'); f.rigaOriginale = r; fatture.push(f);
    }
    report.fatture = fatture.length;
    const fornitoriSeguiti = ['R8', 'S8', 'T8'].map((c) => str(get('Fatture', c))).filter(Boolean);
    const fornitori = []; for (let r = 9; r <= 58; r++) { const n = str(get('Fatture', 'W' + r)); if (n) fornitori.push(n); }

    // Report: referenze scelte
    const reportBlocchi = [];
    if (sheets.Report) {
      for (const [riga, titoloRef] of [[5, 'B4'], [25, 'B24'], [45, 'B44']]) {
        const refs = [];
        for (let c = colNum('C'); c < colNum('C') + 4 * 20; c += 4) {
          const t = str(get('Report', colName(c) + riga));
          if (!t || t === 'TOTALE') break;
          refs.push(t);
        }
        const tit = str(get('Report', titoloRef)).split('·')[0].trim();
        reportBlocchi.push({ titolo: tit, refs });
      }
    }
    // Calcolatrice
    let calc = null;
    if (sheets.Calcolatrice) {
      const g = (r) => num(get('Calcolatrice', r));
      calc = { prezzoListino: g('C5'), iva: g('F5'), bottPerCartone: g('C6'), importoSenzaIva: g('F6'), cartoniPagati: g('C7'), cartoniOmaggio: g('C8'), importoConIva: g('F8'),
        costoRicarico: g('C16'), ricarico: g('C17'), prezzoMargine: g('F16'), costoMargine: g('F17'), prezzoPieno1: g('C25'), sconto1: g('C26'), prezzoVoluto: g('C28'),
        prezzoPieno2: g('F25'), sconto2: g('F26'), costoSconto: g('F27') };
    }

    const db = {
      version: 1,
      settings: { spesaGestione: spesa ?? 50, magazzini, fornitoriSeguiti, fornitori, reportBlocchi, annoFile: anno },
      products, carichi, scarico, giorni, costi, fatture, calcolatrice: calc,
    };
    return { db, report };
  }

  async function readOdsFile(arrayBuffer, inflateRaw) {
    const xml = await unzipEntry(arrayBuffer, 'content.xml', inflateRaw || browserInflate);
    return parseContent(xml);
  }

  const api = { unzipEntry, parseContent, importGusto, readOdsFile, colNum, colName, BLOCCHI };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.GDOds = api;
})(typeof self !== 'undefined' ? self : this);
