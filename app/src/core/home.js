// Дом проекта «Папка» (ЛОГИКА §51.10): запись по разности, дубликаты, проверка папки, убранные фото.
// Чистые функции: ни файлов, ни браузера. Чтение и запись папки — в ui/home.js.
// Манифест дома — манифест пакета v1 (core/package.js) + дополнительные поля: sizes, next, bookHash, revision, savedAt.

import { PKG_KIND, PKG_V, PHOTO_DIR, MAX_PACKAGE_PHOTOS, packedName, pathOfKey } from './package.js';
export { extraFields } from './package.js';
import { classifyFile } from './photos.js';
import { fileSafeName } from './filename.js';

export const REMOVED_DIR = '_убрано';
export const VERSIONS_DIR = '_версии';   // проигравшая версия книги при конфликте (ЛОГИКА §51.15.1)
export const HOME_MAX_PHOTOS = 5000;   // в доме лимит выше, чем в пакете «Поделиться» (500)

// Хвост ключа «размер|хэш»: одинаковый у одного и того же снимка под разными путями.
export const tailOfKey = (id) => String(id).split('|').slice(-2).join('|');

// Короткий отпечаток текста (FNV-1a + длина): чтобы не переписывать книгу, которая не менялась.
export function hashText(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return `${h.toString(16)}-${text.length}`;
}

// Имя папки проекта: <имя>; если занято — <имя>_2, _3…
export function homeFolderName(rawName, taken) {
  const base = fileSafeName(rawName);
  const has = new Set([...taken].map((n) => String(n).toLowerCase()));
  if (!has.has(base.toLowerCase())) return base;
  for (let i = 2; i < 1000; i++) if (!has.has(`${base}_${i}`.toLowerCase())) return `${base}_${i}`;
  return `${base}_${Date.now()}`;
}

export function emptyHome(bookFile) {
  return { kind: PKG_KIND, v: PKG_V, book: bookFile, photos: {}, sizes: {}, names: {}, next: 1, bookHash: '', revision: 0, savedAt: 0 };
}

// Манифест из разобранного пакета: недостающие поля дома заполняются (пакет «Поделиться» их не пишет).
export function homeFrom(manifest, names = []) {
  const m = { ...emptyHome(manifest.book), ...manifest, photos: { ...manifest.photos }, sizes: { ...(manifest.sizes ?? {}) }, names: { ...(manifest.names ?? {}) } };
  const used = Object.values(m.photos).map((f) => Number.parseInt(String(f).slice(PHOTO_DIR.length + 1), 10)).filter(Number.isFinite);
  const onDisk = names.map((n) => Number.parseInt(n, 10)).filter(Number.isFinite);
  m.next = Math.max(Number.isInteger(m.next) ? m.next : 1, 1 + Math.max(0, ...used, ...onDisk));
  return m;
}

// План записи. project — книга; m — манифест дома; names — файлы в photos/; have(id) — файл фото есть у страницы;
// metaOf(id) → { name, size }. Возвращает:
//  copy — что скопировать { id, file, name, size }; link — ключи, у которых тот же снимок уже лежит (ссылаются на чужой файл);
//  keep — уже на месте; lost — нет ни у страницы, ни в доме; drop — ключи манифеста, которые человек убрал (removed); next — следующий номер.
// ids — ключи списка фото проекта: сам список в книге не хранится, он живёт на странице и в манифесте дома.
export function planHomeSave(ids, m, names, have, metaOf, removed = new Set()) {
  const onDisk = new Set(names);
  const copy = [];
  const link = [];
  const keep = [];
  const lost = [];
  const tails = new Map();   // хвост → файл (уже лежащие и намеченные к копированию)
  for (const [id, f] of Object.entries(m.photos)) if (onDisk.has(f.slice(PHOTO_DIR.length + 1))) tails.set(tailOfKey(id), f);
  let next = m.next;
  for (const id of ids) {
    if (removed.has(id)) continue;
    const f = m.photos[id];
    const meta = metaOf(id) ?? {};
    if (f && onDisk.has(f.slice(PHOTO_DIR.length + 1)) && (m.sizes[id] == null || meta.size == null || m.sizes[id] === meta.size)) { keep.push(id); continue; }
    if (!have(id)) { if (!f) lost.push(id); continue; }
    const tail = tailOfKey(id);
    if (tails.has(tail)) { link.push({ id, file: tails.get(tail), name: meta.name ?? pathOfKey(id) }); continue; }
    const file = packedName(next++, meta.name ?? pathOfKey(id));
    tails.set(tail, file);
    copy.push({ id, file, name: meta.name ?? pathOfKey(id), size: meta.size ?? 0 });
  }
  const drop = Object.keys(m.photos).filter((id) => removed.has(id));
  return { copy, link, keep, lost, drop, next, bytes: copy.reduce((a, e) => a + e.size, 0) };
}

// Манифест после записи плана (ничего не меняет в m).
export function applyHomeSave(m, plan, { bookHash, savedAt }) {
  const photos = { ...m.photos };
  const sizes = { ...m.sizes };
  const names = { ...(m.names ?? {}) };
  for (const e of plan.copy) { photos[e.id] = e.file; sizes[e.id] = e.size; names[e.id] = e.name; }
  for (const l of plan.link) { photos[l.id] = l.file; names[l.id] = l.name; }
  for (const id of plan.drop) { delete photos[id]; delete sizes[id]; delete names[id]; }
  return { ...m, photos, sizes, names, next: plan.next, bookHash, savedAt, revision: (m.revision ?? 0) + 1 };
}

// Файлы, которые уйдут в _убрано: файл не нужен, если на него не ссылается ни один оставшийся ключ.
export function filesToRemove(m, plan, trash) {
  const stay = new Set(Object.entries(m.photos).filter(([id]) => !plan.drop.includes(id)).map(([, f]) => f));
  for (const e of plan.copy) stay.add(e.file);
  for (const l of plan.link) stay.add(l.file);
  const out = new Set();
  for (const id of plan.drop) if (trash.has(id) && m.photos[id] && !stay.has(m.photos[id])) out.add(m.photos[id].slice(PHOTO_DIR.length + 1));
  return [...out];
}

// Сверка версий (§51.15.1): манифест в проекте тот же, что дом прочитал или записал сам? Сравнение на равенство, не «кто новее».
export const sameBase = (m, remote) => (m.revision ?? 0) === (remote.revision ?? 0) && (m.savedAt ?? 0) === (remote.savedAt ?? 0);

// Имя файла проигравшей версии: «Зарайск_облако_20261120-1405.fotokniga.json». who — «облако» | «папка» | «здесь».
export function versionFile(bookFile, who, at = Date.now()) {
  const stem = String(bookFile).replace(/\.fotokniga\.json$/i, '').replace(/\.json$/i, '') || 'книга';
  const d = new Date(at);
  const p = (n) => String(n).padStart(2, '0');
  return `${stem}_${who}_${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.fotokniga.json`;
}

// Нужна ли запись книги и манифеста.
export const bookChanged = (m, hash) => m.bookHash !== hash;
export const nothingToWrite = (m, plan, hash) => !plan.copy.length && !plan.link.length && !plan.drop.length && !bookChanged(m, hash);

// Проверка папки проекта (ЛОГИКА §51.10.3): что появилось в photos/ и что пропало. names — файлы photos/.
export function scanHome(names, m, ids) {
  const inM = new Set(Object.values(m.photos).map((f) => f.slice(PHOTO_DIR.length + 1)));
  const fresh = names
    .filter((n) => !n.startsWith('.') && !inM.has(n) && classifyFile(n, 0) !== 'skip')
    .sort((a, b) => a.localeCompare(b, 'ru', { numeric: true }));
  const onDisk = new Set(names);
  const inList = new Set(ids);
  const gone = Object.entries(m.photos).filter(([id, f]) => inList.has(id) && !onDisk.has(f.slice(PHOTO_DIR.length + 1))).map(([id]) => id);
  return { fresh, gone };
}

// Итог перед «Добавить фото из папки…». found — [{ id, name, size }] (ключ уже посчитан); known — ключи проекта.
// Повтор: тот же снимок под другим путём (хвост ключа) или дубль внутри самой папки.
export function planAddFolder(found, known) {
  const knownTails = new Set([...known].map(tailOfKey));
  const seen = new Set();
  const fresh = [];
  let had = 0;
  let twins = 0;
  for (const f of found) {
    if (known.has(f.id)) { had++; continue; }
    const t = tailOfKey(f.id);
    if (knownTails.has(t) || seen.has(t)) { twins++; continue; }
    seen.add(t);
    fresh.push(f);
  }
  return { fresh, had, twins, bytes: fresh.reduce((a, f) => a + (f.size ?? 0), 0), found: found.length };
}

export const homeRoom = (count) => count <= HOME_MAX_PHOTOS;
export const packageRoom = (count) => count <= MAX_PACKAGE_PHOTOS;
