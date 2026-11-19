// IndexedDB: автосохранение, дескрипторы файлов, список «Недавних». Каждая запись — одна транзакция:
// пока новая не записана целиком, старая на месте (ЛОГИКА §11). Ошибки приходят кодом, а не исключением.

const DB_NAME = 'fotokniga';
const STORES = ['autosave', 'handles', 'recent', 'snapshots', 'secrets', 'photocache', 'outbox'];   // snapshots — с версии 2 (ЛОГИКА §25.1), secrets — с версии 3 (§51.13), photocache — с версии 4 (§51.16.1), outbox — с версии 5 (§51.17.1)
const VERSION = 5;

let opening = null;
function open() {
  opening ??= new Promise((res, rej) => {
    let req;
    try { req = indexedDB.open(DB_NAME, VERSION); } catch (e) { return rej(e); }
    req.onupgradeneeded = () => {
      for (const s of STORES) if (!req.result.objectStoreNames.contains(s)) req.result.createObjectStore(s, { keyPath: 'id' });
      const sn = req.transaction.objectStore('snapshots');
      if (!sn.indexNames.contains('bookId')) sn.createIndex('bookId', 'bookId');
    };
    req.onsuccess = () => res(req.result);
    req.onerror = () => rej(req.error);
    req.onblocked = () => rej(new Error('blocked'));
  });
  opening.catch(() => { opening = null; });
  return opening;
}

const codeOf = (e) => (e?.name === 'QuotaExceededError' ? 'quota' : 'fail');

async function tx(store, mode, run) {
  const db = await open();
  return new Promise((res, rej) => {
    const t = db.transaction(store, mode);
    let out;
    t.oncomplete = () => res(out);
    t.onerror = () => rej(t.error);
    t.onabort = () => rej(t.error ?? new Error('abort'));
    out = run(t.objectStore(store), t);
  });
}

// Читать надо внутри транзакции: результат запроса забираем по onsuccess.
function read(store, run) {
  return open().then((db) => new Promise((res, rej) => {
    const t = db.transaction(store, 'readonly');
    const r = run(t.objectStore(store));
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  }));
}

export function createIdb() {
  const wrap = async (p) => { try { return { ok: true, value: await p }; } catch (e) { return { ok: false, code: codeOf(e), error: e }; } };
  return {
    // Доступна ли база (приватное окно и т. п. — нет).
    available: () => wrap(open()).then((r) => r.ok),
    putAutosave: (rec) => wrap(tx('autosave', 'readwrite', (s) => { s.put(rec); })),
    getAutosave: (id) => wrap(read('autosave', (s) => s.get(id))),
    allAutosaves: () => wrap(read('autosave', (s) => s.getAll())),
    deleteAutosave: (id) => wrap(tx('autosave', 'readwrite', (s) => { s.delete(id); })),
    putHandle: (id, handle) => wrap(tx('handles', 'readwrite', (s) => { s.put({ id, handle }); })),
    getHandle: (id) => wrap(read('handles', (s) => s.get(id))).then((r) => (r.ok ? r.value?.handle ?? null : null)),
    deleteHandle: (id) => wrap(tx('handles', 'readwrite', (s) => { s.delete(id); })),
    // Секреты (токен хранилища, §51.13): одна запись на ключ, наружу только по явному запросу.
    putSecret: (id, value) => wrap(tx('secrets', 'readwrite', (s) => { s.put({ id, value }); })),
    getSecret: (id) => wrap(read('secrets', (s) => s.get(id))).then((r) => (r.ok ? r.value?.value ?? null : null)),
    deleteSecret: (id) => wrap(tx('secrets', 'readwrite', (s) => { s.delete(id); })),
    // Индекс кеша фото (§51.16.1): ключ, размер, время последнего использования. Ошибка чтения — пустой список.
    cacheAll: () => wrap(read('photocache', (s) => s.getAll())).then((r) => (r.ok ? r.value : [])),
    cacheGet: (id) => wrap(read('photocache', (s) => s.get(id))).then((r) => (r.ok ? r.value ?? null : null)),
    cachePut: (rec) => wrap(tx('photocache', 'readwrite', (s) => { s.put(rec); })),
    cacheDel: (id) => wrap(tx('photocache', 'readwrite', (s) => { s.delete(id); })),
    // Очередь отправки (§51.17.1): одна запись на проект.
    outboxAll: () => wrap(read('outbox', (s) => s.getAll())).then((r) => (r.ok ? r.value : [])),
    outboxPut: (rec) => wrap(tx('outbox', 'readwrite', (s) => { s.put(rec); })),
    outboxDel: (id) => wrap(tx('outbox', 'readwrite', (s) => { s.delete(id); })),
    allRecent: () => wrap(read('recent', (s) => s.getAll())),
    putRecent: (rec) => wrap(tx('recent', 'readwrite', (s) => { s.put(rec); })),
    deleteRecent: (id) => wrap(tx('recent', 'readwrite', (s) => { s.delete(id); })),
    // Снимки (ЛОГИКА §25): запись нового и вытеснение лишних авто — одной транзакцией.
    putSnapshot: (rec, dropIds = []) => wrap(tx('snapshots', 'readwrite', (s) => { for (const id of dropIds) s.delete(id); s.put(rec); })),
    snapshotsOf: (bookId) => wrap(read('snapshots', (s) => s.index('bookId').getAll(bookId))),
    renameSnapshot: (id, name) => wrap(tx('snapshots', 'readwrite', (s) => { const r = s.get(id); r.onsuccess = () => { if (r.result) s.put({ ...r.result, name }); }; })),
    deleteSnapshot: (id) => wrap(tx('snapshots', 'readwrite', (s) => { s.delete(id); })),
    deleteSnapshotsOf: (bookId) => wrap(tx('snapshots', 'readwrite', (s) => { const c = s.index('bookId').openKeyCursor(IDBKeyRange.only(bookId)); c.onsuccess = () => { const k = c.result; if (k) { s.delete(k.primaryKey); k.continue(); } }; })),
  };
}
