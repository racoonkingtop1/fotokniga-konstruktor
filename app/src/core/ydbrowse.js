// Обзор Яндекс.Диска «Из Яндекс.Диска…» (ЛОГИКА §51.17.2): список проектов папки приложения, переименование, удаление.
// Без браузера: клиент Диска (core/yandex.js) приходит снаружи, как и пауза.
// Папка без читаемого пакет.json (например «Печать») — не проект и в списке не показывается.

import { YD_ROOT, ydPath } from './yandex.js';
import { MANIFEST, readManifest } from './package.js';
import { homeFolderName, hashText } from './home.js';
import { cloudWhy, bytesText } from './storages.js';

export const LIST_MAX = 100;   // проектов в списке; остальные — «Показаны первые 100»
export const BATCH = 4;        // манифестов за один раз
const MAX_JSON = 5 * 1024 * 1024;
const ru = (a, b) => a.localeCompare(b, 'ru', { numeric: true });

async function readText(y, path) {
  const r = await y.download(path);
  if (!r.ok) return r;
  if (r.blob.size > MAX_JSON) return { ok: false, code: 'broken' };
  try { return { ok: true, text: await r.blob.text() }; } catch { return { ok: false, code: 'net' }; }
}

// Сведения об одной папке: { skip } — не проект (скрыта); { ok:false, folder, code } — проект не прочитался;
// { ok:true, folder, id, title, spreads, photos, bytes, savedAt, fmt }.
export async function readInfo(y, folder) {
  const m = await readText(y, ydPath(folder, MANIFEST));
  if (!m.ok) return m.code === 'missing' ? { skip: true } : { ok: false, folder, code: m.code };
  const mf = readManifest(m.text);
  if (!mf.ok) return mf.why === 'kind' ? { skip: true } : { ok: false, folder, code: 'broken' };
  const man = mf.manifest;
  const b = await readText(y, ydPath(folder, man.book));
  if (!b.ok) return { ok: false, folder, code: b.code };
  let o;
  try { o = JSON.parse(b.text); } catch { return { ok: false, folder, code: 'broken' }; }
  if (!o || typeof o !== 'object' || typeof o.id !== 'string' || !o.id) return { ok: false, folder, code: 'broken' };   // без номера книги открыть нельзя
  const bytes = Object.values(man.sizes ?? {}).reduce((n, v) => n + (Number.isFinite(v) && v > 0 ? v : 0), 0);
  return {
    ok: true, folder, id: o.id, title: typeof o.title === 'string' && o.title.trim() ? o.title : folder,
    spreads: Array.isArray(o.spreads) ? o.spreads.length : null, photos: Object.keys(man.photos).length, bytes, savedAt: man.savedAt || 0,
    fmt: typeof o.format === 'string' ? o.format : '',
  };
}

// Список проектов app:/. onProgress(items) — после каждой порции (список показывается по мере чтения).
// → { ok:true, items, more, folders } | { ok:false, code }. folders — все имена папок (для проверки занятости имени).
export async function listProjects({ y, max = LIST_MAX, batch = BATCH, onProgress = () => {} }) {
  const r = await y.list(YD_ROOT);
  if (!r.ok) return { ok: false, code: r.code };
  const folders = r.items.filter((i) => i.dir).map((i) => i.name).sort(ru);
  const items = [];
  let at = 0;
  while (at < folders.length && items.length < max) {
    const part = folders.slice(at, at + batch);
    at += part.length;
    const got = await Promise.all(part.map(async (f) => { try { return await readInfo(y, f); } catch { return { ok: false, folder: f, code: 'net' }; } }));
    for (const g of got) if (!g.skip && items.length < max) items.push(g);
    onProgress(sortItems(items));
  }
  return { ok: true, items: sortItems(items), more: at < folders.length && items.length >= max, folders };
}

// Свежие сверху; не прочитавшиеся — в конце, по имени папки.
export function sortItems(items) {
  return [...items].sort((a, b) => (a.ok === b.ok ? (a.ok ? (b.savedAt - a.savedAt) || ru(a.title, b.title) : ru(a.folder, b.folder)) : a.ok ? -1 : 1));
}

const word = (n, a, b, c) => { const m10 = n % 10, m100 = n % 100; return m10 === 1 && m100 !== 11 ? a : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? b : c; };
// «16 разворотов · 2,4 ГБ · <когда>»; число разворотов неизвестно — без него. whenText приходит снаружи (ui).
export const itemMeta = (it, when) => [it.spreads != null ? `${it.spreads} ${word(it.spreads, 'разворот', 'разворота', 'разворотов')}` : '', bytesText(it.bytes), it.savedAt ? when(it.savedAt) : ''].filter(Boolean).join(' · ');

export const listError = (code) => `Не удалось получить список: ${code === 'net' ? 'нет сети' : code === 'auth' ? 'войдите в Яндекс.Диск снова' : 'Яндекс.Диск не отвечает'}`;

const fail = (code, message, extra = {}) => ({ ok: false, code, message, ...extra });
const defaultPause = (ms) => new Promise((r) => setTimeout(r, ms));

// Дождаться серверной операции Диска (перенос большой папки идёт не мгновенно): до `polls` проверок.
async function waitOperation(y, href, pause, polls) {
  if (!href) return { ok: true };   // Диск не назвал операцию: считаем, что она пошла; следующий список покажет итог
  for (let i = 0; i < polls; i++) {
    const s = await y.operation(href);
    if (!s.ok) return s;
    if (s.status === 'success') return { ok: true };
    if (s.status === 'failed') return { ok: false, code: 'failed' };
    await pause(1000);
  }
  return { ok: false, code: 'timeout' };
}

// Переименование (§51.17.2, п. 3): сначала название в книге (файл книги, затем пакет.json — последним), потом имя папки.
// folders — все папки app:/ (занятость имени, регистр не важен). Папка не переименовалась после смены названия — partial: true.
export async function renameProject({ y, folder, title, folders = [], pause = defaultPause, polls = 30 }) {
  const name = String(title ?? '').trim();
  if (!name) return fail('empty', 'Введите название');
  const m = await readText(y, ydPath(folder, MANIFEST));
  if (!m.ok) return fail(m.code, m.code === 'missing' ? 'Проект не найден в Яндекс.Диске' : cloudWhy(m.code));
  const mf = readManifest(m.text);
  if (!mf.ok) return fail('broken', 'Данные проекта в Яндекс.Диске повреждены');
  const b = await readText(y, ydPath(folder, mf.manifest.book));
  if (!b.ok) return fail(b.code, cloudWhy(b.code));
  let o;
  try { o = JSON.parse(b.text); } catch { return fail('broken', 'Книга в Яндекс.Диске не читается'); }
  const next = homeFolderName(name, folders.filter((n) => n !== folder));
  if (o.title !== name) {
    o.title = name;
    const text = JSON.stringify(o, null, 1);
    const up = await y.upload(ydPath(folder, mf.manifest.book), new Blob([text]));
    if (!up.ok) return fail(up.code, cloudWhy(up.code));
    const mm = { ...mf.manifest, bookHash: hashText(text), revision: (mf.manifest.revision ?? 0) + 1, savedAt: Date.now() };
    const um = await y.upload(ydPath(folder, MANIFEST), new Blob([JSON.stringify(mm, null, 1)]));
    if (!um.ok) return fail(um.code, cloudWhy(um.code));
  }
  if (next === folder) return { ok: true, folder, title: name, moved: false };
  const mv = await y.move(ydPath(folder), ydPath(next));
  const done = mv.ok ? (mv.done ? { ok: true } : await waitOperation(y, mv.href, pause, polls)) : mv;
  if (!done.ok) return fail(done.code, done.code === 'exists' ? 'Это имя в Яндекс.Диске уже занято. Название книги изменено, папка осталась прежней' : `${cloudWhy(done.code)}. Название книги изменено, папка осталась прежней`, { partial: true });
  return { ok: true, folder: next, title: name, moved: true };
}

// Удалить проект: папка уходит в корзину Диска (§51.10.4).
export async function deleteProject({ y, folder }) {
  const r = await y.trash(ydPath(folder));
  return r.ok ? { ok: true } : fail(r.code, cloudWhy(r.code));
}
