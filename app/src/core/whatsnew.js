// Окно «Что нового» (ЛОГИКА §53): сравнение номеров, память «что уже видели», выбор блоков. Чистые функции, без DOM.
import { RELEASES, CURRENT } from './releases.js';
import { readTour, storageWorks } from './tour.js';

export const SEEN_KEY = 'fk-seen-version';

// '1.10' → [1, 10]; всё остальное → null
export function parse(v) {
  const m = /^(\d{1,4})\.(\d{1,4})$/.exec(String(v ?? ''));
  return m ? [Number(m[1]), Number(m[2])] : null;
}

// Сравнение по числам, не по строке: -1 | 0 | 1; null, если номер не разобрать.
export function cmp(a, b) {
  const x = parse(a), y = parse(b);
  if (!x || !y) return null;
  return x[0] !== y[0] ? Math.sign(x[0] - y[0]) : Math.sign(x[1] - y[1]);
}

// Запись: undefined — нет записи, строка — как лежит (может быть мусором), null — хранилище не отвечает.
export function readSeenRaw(storage) {
  try { const v = storage.getItem(SEEN_KEY); return v === null ? undefined : v; } catch { return null; }
}

export function writeSeen(storage, v = CURRENT) {
  if (!parse(v)) return false;
  try { storage.setItem(SEEN_KEY, v); return true; } catch { return false; }
}

// Что делать при загрузке (§53.3): 'none' | 'silent' (записать текущую молча) | 'show' (показать окно со всеми версиями).
export function decide(storage, { current = CURRENT } = {}) {
  if (!storageWorks(storage)) return { action: 'none' };
  const raw = readSeenRaw(storage);
  if (raw === null) return { action: 'none' };
  if (raw === undefined) {
    // записи нет: работал ли человек до появления окна? Обучение уже было — да; самый первый вход — нет
    return readTour(storage) !== null ? { action: 'show' } : { action: 'silent' };
  }
  const c = cmp(raw, current);
  if (c === null || c > 0) return { action: 'silent' };   // мусор или вернули старую копию
  return c < 0 ? { action: 'show' } : { action: 'none' };
}
