/* Archivio dati sul telefono (IndexedDB) con copie automatiche di sicurezza. */
(function (root) {
  'use strict';
  const DBNAME = 'gusto-divino', VER = 1;
  let idb = null;

  function open() {
    if (idb) return Promise.resolve(idb);
    return new Promise((res, rej) => {
      const r = indexedDB.open(DBNAME, VER);
      r.onupgradeneeded = () => {
        const d = r.result;
        if (!d.objectStoreNames.contains('kv')) d.createObjectStore('kv');
        if (!d.objectStoreNames.contains('snap')) d.createObjectStore('snap');
      };
      r.onsuccess = () => { idb = r.result; res(idb); };
      r.onerror = () => rej(r.error);
    });
  }
  function tx(store, mode, fn) {
    return open().then((d) => new Promise((res, rej) => {
      const t = d.transaction(store, mode); const s = t.objectStore(store);
      const out = fn(s);
      t.oncomplete = () => res(out instanceof IDBRequest ? out.result : out);
      t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
    }));
  }

  function emptyDb() {
    const mags = {}; for (const m of ['PET', '2Palme', 'Sarmenti', 'Distillati', "'26", "'27", 'Varie', 'Promo']) mags[m] = { iva: 0.22, ricarico: 0.4, soglia: 0.3 };
    return { version: 1, settings: { spesaGestione: 50, magazzini: mags, fornitoriSeguiti: [], fornitori: [], reportBlocchi: [] }, products: [], carichi: [], scarico: {}, giorni: {}, costi: [], fatture: [], calcolatrice: null, meta: {} };
  }

  async function load() {
    const v = await tx('kv', 'readonly', (s) => s.get('db'));
    return v || null;
  }
  let lastSnapDay = null;
  async function save(db) {
    db.meta = db.meta || {};
    db.meta.salvatoIl = new Date().toISOString();
    await tx('kv', 'readwrite', (s) => s.put(db, 'db'));
    // una copia di sicurezza al giorno, ultime 30
    const day = db.meta.salvatoIl.slice(0, 10);
    if (lastSnapDay !== day) {
      lastSnapDay = day;
      await tx('snap', 'readwrite', (s) => s.put(JSON.stringify(db), day));
      const keys = await tx('snap', 'readonly', (s) => s.getAllKeys());
      const old = keys.sort().slice(0, Math.max(0, keys.length - 30));
      if (old.length) await tx('snap', 'readwrite', (s) => old.forEach((k) => s.delete(k)));
    }
  }
  async function snapshots() { return (await tx('snap', 'readonly', (s) => s.getAllKeys())).sort().reverse(); }
  async function snapshot(key) { const v = await tx('snap', 'readonly', (s) => s.get(key)); return v ? JSON.parse(v) : null; }
  async function persist() {
    try { if (navigator.storage && navigator.storage.persist) return await navigator.storage.persist(); } catch (e) { /* ignorato */ }
    return false;
  }

  root.GDStore = { load, save, emptyDb, snapshots, snapshot, persist };
})(self);
