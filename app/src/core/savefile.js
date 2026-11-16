// Файл проекта (.fotokniga.json), малая ссылка #j= и выбор версии при автосохранении (ЛОГИКА §11, §12).
// Чистые функции: ни файлов, ни браузера; запись и чтение делает слой интерфейса.

import { fileSafeName } from './filename.js';
import { validateProject, migrate, pathText, APP_ID } from './project.js';

export const FILE_EXT = '.fotokniga.json';
export const LINK_KEY = 'j=';
export const LINK_MAX = 4000;
export const RECENT_MAX = 10;

// Имя файла проекта: имя проекта (§10.1), а если оно не задано — название книги; очистка та же, что у файлов для печати.
export function fileNameOf(project) {
  return `${fileSafeName(project?.name ?? project?.title)}${FILE_EXT}`;
}

export function serialize(project) {
  return JSON.stringify(project, null, 1);
}

const ERROR_SHOWN = 3;

// Открытие из текста: JSON → миграции → строгая проверка. Не открывается — понятное сообщение, а не пустая страница.
// profile — профиль или функция (формат) → профиль формата либо null: книга сама называет свой формат.
export function openText(text, profile) {
  let obj;
  try { obj = JSON.parse(text); } catch { return { ok: false, message: 'Книга не открылась: файл не читается как JSON', errors: [] }; }
  const m = migrate(obj);
  if (!m.ok) return { ok: false, message: `Книга не открылась: ${m.message}`, errors: [] };
  if (m.readOnly) return { ok: true, project: m.project, readOnly: true, migrated: false, note: 'Этот файл создан в более новой версии. Править его здесь нельзя, чтобы ничего не потерять' };
  const prof = typeof profile === 'function' ? profile(m.project?.format) : profile;
  if (!prof) {
    const f = typeof m.project?.format === 'string' ? `«${m.project.format.slice(0, 20)}»` : 'не указан';
    return { ok: false, message: `Книга не открылась: формат ${f} здесь не поддерживается`, errors: [] };
  }
  const v = validateProject(m.project, prof);
  if (!v.ok) {
    const first = v.errors.slice(0, ERROR_SHOWN).map(pathText);
    const more = v.errors.length - first.length;
    return { ok: false, message: `Книга не открылась: ${first.join('; ')}${more > 0 ? ` (и ещё ${more})` : ''}`, errors: v.errors };
  }
  return { ok: true, project: m.project, readOnly: false, migrated: m.migrated, from: m.from, to: m.to };
}

// ---------- малая ссылка ----------
// В ссылке остаются только поля схемы: всё чужое отбрасывается (в файле, наоборот, сохраняется).
const KEYS = {
  project: ['app', 'schema', 'id', 'title', 'name', 'createdAt', 'updatedAt', 'revision', 'profile', 'format', 'layer', 'book', 'spreads', 'cover', 'photos', 'colors', 'devs'],
  book: ['bg', 'marginMm', 'gapMm', 'gutterMm', 'gridMode'],
  spread: ['id', 'bg', 'marginMm', 'gapMm', 'gutterMm', 'gridMode', 'grid', 'texts', 'awareFold'],
  grid: ['rows', 'cols', 'cells', 'nextId'],
  cell: ['id', 'r', 'c', 'rs', 'cs', 'content'],
  content: ['photo', 'fit', 'rot', 'tilt', 'crop', 'focus'],
  crop: ['zoom', 'cx', 'cy'],
  text: ['id', 'role', 'text', 'font', 'sizePt', 'line', 'tracking', 'color', 'align', 'follow', 'rect'],
  rect: ['x', 'y', 'w', 'h'],
  cover: ['template', 'spineMm', 'bg', 'plate', 'frame', 'slots', 'texts', 'extra'],
};

const only = (o, keys) => (o && typeof o === 'object' ? Object.fromEntries(keys.filter((k) => k in o).map((k) => [k, o[k]])) : o);

function cleanText(t) {
  const x = only(t, KEYS.text);
  if (x?.rect) x.rect = only(x.rect, KEYS.rect);
  return x;
}

function cleanContent(c) {
  if (!c) return c;
  const x = only(c, KEYS.content);
  if (x.crop) x.crop = only(x.crop, KEYS.crop);
  return x;
}

export function stripUnknown(project) {
  const p = only(project, KEYS.project);
  p.book = only(p.book, KEYS.book);
  p.spreads = (p.spreads ?? []).map((s) => {
    const x = only(s, KEYS.spread);
    if (x.grid) {
      x.grid = only(x.grid, KEYS.grid);
      x.grid.cells = (x.grid.cells ?? []).map((c) => { const y = only(c, KEYS.cell); if ('content' in y) y.content = cleanContent(y.content); return y; });
    }
    x.texts = (x.texts ?? []).map(cleanText);
    return x;
  });
  const c = only(p.cover, KEYS.cover);
  c.slots = Object.fromEntries(Object.entries(c.slots ?? {}).map(([k, v]) => [k, cleanContent(v)]));
  c.texts = Object.fromEntries(Object.entries(c.texts ?? {}).map(([k, v]) => [k, cleanText(v)]));
  if (c.extra) c.extra = c.extra.map(cleanText);
  p.cover = c;
  return p;
}

// base64url от UTF-8: кириллица в названии не раздувается в %XX.
const toB64 = (s) => {
  const bytes = new TextEncoder().encode(s);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const fromB64 = (s) => {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(bin, (ch) => ch.charCodeAt(0)));
};

// Фрагмент ссылки «j=…»; длиннее LINK_MAX — не создаётся.
export function toLink(project) {
  const frag = LINK_KEY + toB64(JSON.stringify(stripUnknown(project)));
  if (frag.length > LINK_MAX) return { ok: false, length: frag.length, message: `Книга слишком большая для ссылки (${frag.length} из ${LINK_MAX} знаков). Сохраните её в файл` };
  return { ok: true, fragment: frag, length: frag.length };
}

// Из адресной строки: нет #j= — null; есть — результат openText по расшифрованному тексту, чужие поля отброшены.
export function fromHash(hash, profile) {
  const h = String(hash ?? '').replace(/^#/, '');
  if (!h.startsWith(LINK_KEY)) return null;
  if (h.length > LINK_MAX) return { ok: false, message: 'Книга не открылась: ссылка длиннее допустимого', errors: [] };
  let text;
  try { text = fromB64(h.slice(LINK_KEY.length)); } catch { return { ok: false, message: 'Книга не открылась: ссылка повреждена', errors: [] }; }
  let obj;
  try { obj = JSON.parse(text); } catch { return { ok: false, message: 'Книга не открылась: ссылка повреждена', errors: [] }; }
  if (obj?.app !== APP_ID) return { ok: false, message: 'Книга не открылась: это не ссылка фотокниги', errors: [] };
  const r = openText(JSON.stringify(stripUnknown(obj)), profile);
  return r.ok ? { ...r, fromLink: true } : r;
}

// ---------- версии: файл и автосохранение ----------
// file: { savedAt } — время файла; browser: { savedAt, baseFileAt, dirty } — запись в браузере: когда сделана,
// каким был файл при последней записи в него и есть ли правки новее файла. Время файла берётся у самого файла,
// файловые системы бывают с точностью до 2 с — отсюда допуск.
export const FILE_TIME_TOLERANCE_MS = 2000;

// Решение по таблице §11. Ничего не теряем: проигравшая версия сохраняется копией (keepCopy / по ответу человека).
export function pickVersion({ file, browser }) {
  if (!browser) return { use: 'file', ask: false };
  if (!file) return { use: 'browser', ask: false };
  if (!browser.dirty) return { use: 'file', ask: false };   // в браузере то же, что в файле, либо файл новее
  const fileChanged = browser.baseFileAt == null || file.savedAt > browser.baseFileAt + FILE_TIME_TOLERANCE_MS;
  if (!fileChanged) return { use: 'browser', ask: true, diverged: false };
  if (file.savedAt > browser.savedAt) return { use: 'file', ask: false, keepCopy: true };   // файл правили после последней правки в браузере
  return { use: 'browser', ask: true, diverged: true };
}

// Подпись у названия: что сказать о сохранности.
export function saveStatus({ dirtyFile, dirtyBrowser, saving, failed, readOnly, hasFile }) {
  if (readOnly) return { id: 'ro', text: 'Только чтение' };
  if (failed) return { id: 'fail', text: 'Ошибка сохранения' };
  if (saving || dirtyBrowser) return { id: 'saving', text: 'Сохраняется…' };
  if (dirtyFile) return { id: 'nofile', text: hasFile ? 'Не сохранено в файл' : 'Есть в браузере, в файл не сохранено' };
  return { id: 'ok', text: 'Сохранено' };
}

// Список «Недавних»: свежая запись вперёд, повтор по id заменяется, не больше RECENT_MAX.
export function pushRecent(list, entry) {
  return [entry, ...list.filter((x) => x.id !== entry.id)].slice(0, RECENT_MAX);
}

// «сегодня в 14:20», «вчера в 21:05», «12 октября в 09:00» (с годом, если не этот). Время локальное.
const MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
export function whenText(ms, now = Date.now()) {
  const d = new Date(ms);
  const n = new Date(now);
  const day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  const diff = Math.round((day(n) - day(d)) / 86400000);
  if (diff === 0) return `сегодня в ${hm}`;
  if (diff === 1) return `вчера в ${hm}`;
  const date = `${d.getDate()} ${MONTHS[d.getMonth()]}${d.getFullYear() === n.getFullYear() ? '' : ` ${d.getFullYear()}`}`;
  return `${date} в ${hm}`;
}
