// Кеш фото из Яндекс.Диска (ЛОГИКА §51.16.1, §51.16.4): файлы лежат в хранилище браузера, индекс — отдельно.
// Здесь только решения: что вытеснить, что защитить, как посчитать. Само хранилище приходит снаружи:
//   index: { all(), get(id), put({ id, size, used }), del(id) } — IndexedDB (ui/photocache.js);
//   files: { write(name, blob), read(name) → File | null, remove(name) } — OPFS;
//   hash(text) → строка для имени файла (SHA-256 ключа: в ключе слэши и кириллица).

export const GB = 1024 ** 3;
export const CAPS_GB = [1, 3, 5, 10, 20];
export const DEFAULT_CAP_GB = 3;
export const capBytes = (gb) => (CAPS_GB.includes(gb) ? gb : DEFAULT_CAP_GB) * GB;

const isSpace = (e) => e?.name === 'QuotaExceededError';

// deps: index, files, hash, protect() → Set ключей открытой книги, now(), cap (байты).
export function createPhotoCache({ index, files, hash, protect = () => new Set(), now = Date.now, cap = capBytes(DEFAULT_CAP_GB) }) {
  let limit = cap;
  const nameOf = (key) => hash(key);

  const dropOne = async (rec) => {
    try { await files.remove(await nameOf(rec.id)); } catch { /* файла уже нет: запись всё равно уходит */ }
    await index.del(rec.id);
  };

  // Убрать то, что давно не использовалось, пока не влезем в потолок (или в need байт сверх него). Защищённое не трогаем.
  async function evict(over) {
    const all = await index.all();
    const keep = protect();
    const free = all.filter((r) => !keep.has(r.id)).sort((a, b) => a.used - b.used);
    let removed = 0;
    for (const r of free) {
      if (removed >= over) break;
      await dropOne(r);
      removed += r.size;
    }
    return removed;
  }

  const sum = (all) => all.reduce((n, r) => n + r.size, 0);

  return {
    // Файл из кеша или null. Отметка «использовано» обновляется; запись без файла (или с другим размером) убирается.
    async get(key) {
      const rec = await index.get(key);
      if (!rec) return null;
      let f = null;
      try { f = await files.read(await nameOf(key)); } catch { f = null; }
      if (!f || f.size !== rec.size) { await dropOne(rec); return null; }
      await index.put({ ...rec, used: now() });
      return f;
    },

    // Положить скачанное в кеш. { ok } | { ok:false, code:'space' | 'write' }. При нехватке места один раз вытесняем и повторяем.
    async put(key, blob) {
      const name = await nameOf(key);
      for (let tryNo = 0; ; tryNo++) {
        try { await files.write(name, blob); break; } catch (e) {
          if (!isSpace(e)) return { ok: false, code: 'write' };
          if (tryNo >= 1) return { ok: false, code: 'space' };
          const freed = await evict(blob.size).catch(() => 0);
          if (!freed) return { ok: false, code: 'space' };
        }
      }
      await index.put({ id: key, size: blob.size, used: now() });
      await this.trim();
      return { ok: true };
    },

    // Вытеснить лишнее сверх потолка. Возвращает убранные байты.
    async trim() {
      const all = await index.all();
      const over = sum(all) - limit;
      return over > 0 ? evict(over) : 0;
    },

    async setCap(bytes) { limit = bytes; return this.trim(); },
    cap: () => limit,

    // { total, count, cap, over, kept } — kept: сколько занимает защищённое (фото открытой книги).
    async status() {
      const all = await index.all();
      const keep = protect();
      const total = sum(all);
      return { total, count: all.length, cap: limit, over: total > limit, kept: sum(all.filter((r) => keep.has(r.id))) };
    },

    // «Очистить кеш»: всё, кроме фото открытой книги. { removed, kept } в байтах.
    async clear() {
      const all = await index.all();
      const keep = protect();
      let removed = 0;
      for (const r of all) { if (keep.has(r.id)) continue; await dropOne(r); removed += r.size; }
      return { removed, kept: sum(all) - removed };
    },
  };
}

// Потолок кеша человека: отдельная запись в хранилище браузера (число ГБ из CAPS_GB); сбой чтения — 3 ГБ, записи — false.
export const CAP_KEY = 'fk-cache-cap';
export function readCapGb(storage) {
  try { const n = Number(storage.getItem(CAP_KEY)); return CAPS_GB.includes(n) ? n : DEFAULT_CAP_GB; } catch { return DEFAULT_CAP_GB; }
}
export function writeCapGb(storage, gb) {
  if (!CAPS_GB.includes(gb)) return false;
  try { storage.setItem(CAP_KEY, String(gb)); return true; } catch { return false; }
}
