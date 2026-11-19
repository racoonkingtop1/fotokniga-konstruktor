// Хранилище кеша фото в браузере (ЛОГИКА §51.16.1): файлы — в OPFS, индекс — в IndexedDB (хранилище photocache).
// Решения (вытеснение, защита открытой книги) — core/photocache.js; здесь только вызовы браузера.

import { createPhotoCache } from '../core/photocache.js';

const DIR = 'photocache';

export const canCache = () => typeof navigator !== 'undefined' && !!navigator.storage?.getDirectory;

async function hashHex(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// Файлы кеша в OPFS. Запись атомарна: createWritable пишет во временный файл и подменяет настоящий при close,
// поэтому недокачанный файл не остаётся (ЛОГИКА §51.16.2, п. 5).
export function opfsFiles() {
  let dir = null;
  const root = async () => (dir ??= await (await navigator.storage.getDirectory()).getDirectoryHandle(DIR, { create: true }));
  return {
    async write(name, blob) {
      const fh = await (await root()).getFileHandle(name, { create: true });
      const w = await fh.createWritable();
      try { await w.write(blob); await w.close(); } catch (e) { try { await w.abort(); } catch { /* уже закрыт */ } throw e; }
    },
    async read(name) {
      try { return await (await (await root()).getFileHandle(name)).getFile(); } catch (e) { if (e?.name === 'NotFoundError') return null; throw e; }
    },
    async remove(name) {
      try { await (await root()).removeEntry(name); } catch (e) { if (e?.name !== 'NotFoundError') throw e; }
    },
  };
}

// Индекс кеша в IndexedDB.
export const idbIndex = (idb) => ({
  all: () => idb.cacheAll(),
  get: (id) => idb.cacheGet(id),
  put: async (rec) => { await idb.cachePut(rec); },
  del: async (id) => { await idb.cacheDel(id); },
});

// protect() → ключи фото открытой книги. Нет OPFS — кеша нет (null), загрузка идёт без него.
export function createBrowserCache({ idb, protect, cap }) {
  if (!canCache()) return null;
  return createPhotoCache({ index: idbIndex(idb), files: opfsFiles(), hash: hashHex, protect, cap });
}
