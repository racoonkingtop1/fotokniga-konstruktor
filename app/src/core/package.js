// Пакет книги (ЛОГИКА §20): папка с файлом книги, оригиналами фото и манифестом пакет.json.
// Чистые функции: состав, имена, проверка манифеста и путей, разбор #book=. Чтение и запись папок — в ui/share.js.

import { fileSafeName } from './filename.js';
import { FILE_EXT } from './savefile.js';
import { MAX_FILE_BYTES } from './photos.js';

export const PKG_KIND = 'fotokniga-package';
export const PKG_V = 1;
export const MANIFEST = 'пакет.json';
export const README = 'ПРОЧТИ_МЕНЯ.txt';
export const PHOTO_DIR = 'photos';
export const MAX_PACKAGE_PHOTOS = 500;
export const BOOK_KEY = 'book=';
const BOOK_NAME = /^[a-z0-9-]{1,40}$/;
const PHOTO_EXT = ['jpg', 'jpeg', 'png', 'webp'];

export const README_TEXT = 'Это пакет фотокниги.\r\nОткройте конструктор, нажмите «Открыть пакет» и выберите эту папку.\r\nНе переименовывайте и не удаляйте файлы внутри: пакет.json и папку photos.\r\n';

const ext = (name) => (String(name).includes('.') ? String(name).split('.').pop().toLowerCase() : '');

// Ключ фото `путь|размер|хэш`: путь, как он записан в книге (нужен, чтобы ключи совпали при открытии).
export const pathOfKey = (id) => String(id).split('|').slice(0, -2).join('|');

// Какие фото книги нужны пакету, в порядке появления: обложка, затем развороты слева направо; повторы один раз.
export function bookPhotoIds(project) {
  const seen = new Set();
  const out = [];
  const add = (id) => { if (id != null && !seen.has(id)) { seen.add(id); out.push(id); } };
  for (const c of Object.values(project.cover?.slots ?? {})) add(c?.photo);
  for (const s of project.spreads ?? []) for (const c of s.grid?.cells ?? []) add(c.content?.photo);
  return out;
}

// Имя файла внутри пакета: photos/001.jpg; расширение от исходного имени, неизвестное → jpg.
export function packedName(n, originalName) {
  const e = ext(originalName);
  return `${PHOTO_DIR}/${String(n).padStart(3, '0')}.${PHOTO_EXT.includes(e) ? e : 'jpg'}`;
}

// Состав пакета. have(id) — есть ли файл у страницы; metaOf(id) → { name, size } или undefined.
// Возвращает { entries: [{id, file, name, size}], missing: [id], bytes, spreads }.
export function planPackage(project, have, metaOf) {
  const entries = [];
  const missing = [];
  let bytes = 0;
  for (const id of bookPhotoIds(project)) {
    if (!have(id)) { missing.push(id); continue; }
    const m = metaOf(id) ?? {};
    const file = packedName(entries.length + 1, m.name ?? pathOfKey(id));
    entries.push({ id, file, name: m.name ?? pathOfKey(id), size: m.size ?? 0 });
    bytes += m.size ?? 0;
  }
  return { entries, missing, bytes: bytes + 1024, spreads: project.spreads?.length ?? 0 };
}

// Имя папки пакета: <имя>_книга; если такая уже есть — <имя>_книга_2, _3… (существующая не трогается).
export function packageFolderName(rawName, taken) {
  const base = `${fileSafeName(rawName)}_книга`;
  const has = new Set([...taken].map((n) => String(n).toLowerCase()));
  if (!has.has(base.toLowerCase())) return base;
  for (let i = 2; i < 1000; i++) if (!has.has(`${base}_${i}`.toLowerCase())) return `${base}_${i}`;
  return `${base}_${Date.now()}`;
}

export const bookFileName = (rawName) => `${fileSafeName(rawName)}${FILE_EXT}`;

export function buildManifest(bookFile, entries) {
  return { kind: PKG_KIND, v: PKG_V, book: bookFile, photos: Object.fromEntries(entries.map((e) => [e.id, e.file])) };
}

// Путь внутри пакета допустим: photos/<имя>, без выхода из папки, диска, обратной косой, служебных знаков.
export function safePhotoPath(p) {
  if (typeof p !== 'string' || p.length > 200) return false;
  const m = /^photos\/([^/]+)$/.exec(p);
  if (!m) return false;
  const name = m[1];
  if (name === '.' || name === '..' || name.startsWith('.')) return false;
  if (/[\\:*?"<>|\u0000-\u001f]/.test(name)) return false;
  return true;
}

export const safeBookFile = (n) => typeof n === 'string' && n.length <= 200 && n.endsWith(FILE_EXT) && !/[\\/:*?"<>|\u0000-\u001f]/.test(n) && !n.startsWith('.');

// Дополнительные поля манифеста дома (ЛОГИКА §51.10.2) (недопустимое отбрасывается, а не отклоняет пакет).
export function extraFields(o) {
  const out = {};
  if (o?.sizes && typeof o.sizes === 'object' && !Array.isArray(o.sizes)) {
    out.sizes = Object.fromEntries(Object.entries(o.sizes).filter(([, v]) => Number.isFinite(v) && v >= 0));
  }
  if (o?.names && typeof o.names === 'object' && !Array.isArray(o.names)) {
    out.names = Object.fromEntries(Object.entries(o.names).filter(([, v]) => typeof v === 'string' && v.length <= 200));
  }
  if (Number.isInteger(o?.next) && o.next >= 1 && o.next < 1e7) out.next = o.next;
  if (typeof o?.bookHash === 'string' && o.bookHash.length <= 40) out.bookHash = o.bookHash;
  if (Number.isInteger(o?.revision) && o.revision >= 0) out.revision = o.revision;
  if (Number.isFinite(o?.savedAt) && o.savedAt >= 0) out.savedAt = o.savedAt;
  return out;
}

// Разбор манифеста. Исходы: { ok:true, manifest } | { ok:false, why:'json'|'kind'|'broken'|'path', message }.
export function readManifest(text) {
  let o;
  try { o = JSON.parse(text); } catch { return { ok: false, why: 'json', message: 'Пакет повреждён: пакет.json не читается' }; }
  if (!o || typeof o !== 'object' || Array.isArray(o) || o.kind !== PKG_KIND) return { ok: false, why: 'kind', message: 'Это не пакет книги. Выберите папку, в которой лежит пакет.json' };
  if (!Number.isInteger(o.v) || o.v < 1) return { ok: false, why: 'broken', message: 'Пакет повреждён: не указана версия пакета' };
  if (o.v > PKG_V) return { ok: false, why: 'broken', message: 'Пакет создан в более новой версии программы. Обновите конструктор' };
  if (!safeBookFile(o.book)) return { ok: false, why: 'path', message: 'Пакет отклонён: недопустимый путь. Открывайте только пакеты, которым доверяете' };
  if (!o.photos || typeof o.photos !== 'object' || Array.isArray(o.photos)) return { ok: false, why: 'broken', message: 'Пакет повреждён: нет списка фото' };
  const keys = Object.keys(o.photos);
  if (keys.length > MAX_PACKAGE_PHOTOS) return { ok: false, why: 'broken', message: `Пакет повреждён: больше ${MAX_PACKAGE_PHOTOS} фото` };
  for (const k of keys) if (!safePhotoPath(o.photos[k])) return { ok: false, why: 'path', message: 'Пакет отклонён: недопустимый путь. Открывайте только пакеты, которым доверяете' };
  return { ok: true, manifest: { kind: o.kind, v: o.v, book: o.book, photos: { ...o.photos }, ...extraFields(o) } };
}

export const fitsLimit = (size) => size <= MAX_FILE_BYTES;

// #book=<имя>: null — не наша ссылка; { name } — допустимое имя; { bad: true } — имя недопустимо (в сеть не ходим).
export function parseBookHash(hash) {
  const h = String(hash ?? '').replace(/^#/, '');
  if (!h.startsWith(BOOK_KEY)) return null;
  const name = h.slice(BOOK_KEY.length);
  return BOOK_NAME.test(name) ? { name } : { bad: true };
}

// Каталог готовой книги рядом с приложением; собирается только из допустимого имени.
export const bookDirUrl = (name, base) => new URL(`demo/${name}/`, base).href;

export const mbText = (bytes) => `${(bytes / 1048576).toLocaleString('ru-RU', { minimumFractionDigits: bytes >= 10485760 ? 0 : 1, maximumFractionDigits: 1 })} МБ`;

export const MSG = {
  noBook: 'Такой готовой книги нет',
  network: 'Не удалось загрузить готовую книгу. Проверьте соединение и откройте ссылку ещё раз',
  noAccess: 'Нет доступа к папке. Выберите другую или разрешите запись',
  none: 'Нет ни одного фото. Укажите папку с фото',
  noWrite: 'Поделиться работает в Chrome и Edge. Здесь можно сохранить книгу в файл, но без фото',
};
