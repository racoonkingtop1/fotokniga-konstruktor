// Пакет книги в браузере (ЛОГИКА §20): запись папки («Поделиться»), чтение папки («Открыть пакет») и чтение с сайта (#book=).
// Решения (состав, имена, проверка путей) — в core/package.js; здесь только файлы и сеть.

import { serialize, openText } from '../core/savefile.js';
import {
  MANIFEST, README, README_TEXT, PHOTO_DIR, MAX_PACKAGE_PHOTOS, readManifest, buildManifest, packageFolderName, bookFileName,
  pathOfKey, bookDirUrl, MSG,
} from '../core/package.js';
import { classifyFile } from '../core/photos.js';

export const canWriteDir = () => typeof window !== 'undefined' && 'showDirectoryPicker' in window;

const MAX_TEXT = 50 * 1024 * 1024;

async function writeText(dir, name, text) {
  const fh = await dir.getFileHandle(name, { create: true });
  const w = await fh.createWritable();
  try { await w.write(new Blob([text], { type: 'text/plain' })); await w.close(); } catch (e) { try { await w.abort(); } catch { /* уже закрыт */ } throw e; }
}

const fail = (code, message, extra = {}) => ({ ok: false, code, message, ...extra });

// Запись пакета в подпапку выбранной папки. Порядок: фото → книга → манифест (последним) → ПРОЧТИ_МЕНЯ.
// stopped() — человек нажал «Остановить». Неудача или остановка → созданная подпапка удаляется.
export async function writePackage({ parent, rawName, project, plan, fileOf, onProgress, stopped }) {
  const taken = [];
  try { for await (const [n] of parent.entries()) taken.push(n); } catch { return fail('access', MSG.noAccess); }
  const folder = packageFolderName(rawName, taken);
  let dir;
  try { dir = await parent.getDirectoryHandle(folder, { create: true }); } catch { return fail('access', MSG.noAccess); }
  let done = 0;
  let bytes = 0;
  const undo = async () => {
    try { await parent.removeEntry(folder, { recursive: true }); return true; } catch { return false; }
  };
  const abort = async (res) => ({ ...res, folder, removed: await undo(), done });
  try {
    const pd = await dir.getDirectoryHandle(PHOTO_DIR, { create: true });
    for (const e of plan.entries) {
      if (stopped()) return abort(fail('stopped', 'Остановлено'));
      onProgress?.(done + 1, plan.entries.length);
      const file = fileOf(e.id);
      try { await file.slice(0, 1).arrayBuffer(); } catch { return abort(fail('read', `Не удалось прочитать фото ${e.name}`, { photo: e.name })); }
      const fh = await pd.getFileHandle(e.file.slice(PHOTO_DIR.length + 1), { create: true });
      const w = await fh.createWritable();
      try { await w.write(file); await w.close(); } catch (err) { try { await w.abort(); } catch { /* уже закрыт */ } throw err; }
      done++;
      bytes += file.size;
    }
    if (stopped()) return abort(fail('stopped', 'Остановлено'));
    const bookFile = bookFileName(rawName);
    await writeText(dir, bookFile, serialize(project));
    await writeText(dir, MANIFEST, JSON.stringify(buildManifest(bookFile, plan.entries), null, 1));
    await writeText(dir, README, README_TEXT);
    return { ok: true, folder, photos: done, bytes };
  } catch (err) {
    if (err?.name === 'QuotaExceededError') return abort(fail('space', 'Не хватило места'));
    if (err?.name === 'NotAllowedError' || err?.name === 'SecurityError') return abort(fail('access', MSG.noAccess));
    return abort(fail('write', 'Не удалось записать пакет'));
  }
}

/* ---------- чтение: источник даёт книгу и файлы фото ---------- */
// Источник: { manifest, readBook(): Promise<string>, readPhoto(path): Promise<File|null> }. Сбой чтения бросает исключение.

export async function openPackageDir(dir) {
  let mf;
  try {
    const h = await dir.getFileHandle(MANIFEST);
    const f = await h.getFile();
    if (f.size > 5 * 1024 * 1024) return fail('broken', 'Пакет повреждён: пакет.json слишком большой');
    mf = readManifest(await f.text());
  } catch (e) {
    if (e?.name === 'NotFoundError' || e?.name === 'TypeMismatchError') return fail('kind', 'Это не пакет книги. Выберите папку, в которой лежит пакет.json');
    return fail('read', 'Не удалось прочитать папку. Выберите её ещё раз');
  }
  if (!mf.ok) return fail(mf.why, mf.message);
  return {
    ok: true,
    manifest: mf.manifest,
    async readBook() {
      const f = await (await dir.getFileHandle(mf.manifest.book)).getFile();
      if (f.size > MAX_TEXT) throw new Error('big');
      return f.text();
    },
    // Имена файлов в photos/ (ЛОГИКА §20.3): чтобы подхватить фото, добавленные в папку вручную. Нет папки или не читается → пусто.
    async listPhotos() {
      const names = [];
      try {
        const pd = await dir.getDirectoryHandle(PHOTO_DIR);
        for await (const [name, h] of pd.entries()) if (h.kind === 'file') names.push(name);
      } catch { return []; }
      return names;
    },
    async readPhoto(path) {
      try {
        const pd = await dir.getDirectoryHandle(PHOTO_DIR);
        return await (await pd.getFileHandle(path.slice(PHOTO_DIR.length + 1))).getFile();
      } catch (e) {
        if (e?.name === 'NotFoundError' || e?.name === 'TypeMismatchError') return null;
        throw e;
      }
    },
  };
}

export async function openPackageHttp(name, base, fetchFn = fetch) {
  const root = bookDirUrl(name, base);
  const get = async (rel) => {
    const url = root + rel.split('/').map(encodeURIComponent).join('/');
    let r;
    try { r = await fetchFn(url, { cache: 'no-cache' }); } catch { throw Object.assign(new Error('net'), { net: true }); }
    if (r.status === 404) return null;
    if (!r.ok) throw Object.assign(new Error(`http ${r.status}`), { net: true });
    return r;
  };
  let mf;
  try {
    const r = await get(MANIFEST);
    if (!r) return fail('none', MSG.noBook);
    mf = readManifest(await r.text());
  } catch { return fail('net', MSG.network); }
  if (!mf.ok) return fail(mf.why === 'kind' ? 'none' : mf.why, mf.why === 'kind' ? MSG.noBook : mf.message);
  return {
    ok: true,
    manifest: mf.manifest,
    net: true,
    async readBook() {
      const r = await get(mf.manifest.book);
      if (!r) throw new Error('нет файла книги');
      return r.text();
    },
    async readPhoto(path) {
      const r = await get(path);
      if (!r) return null;
      const blob = await r.blob();
      return new File([blob], path.slice(PHOTO_DIR.length + 1), { type: blob.type });
    },
  };
}

// Прочитать книгу и фото из источника. Ничего не открывает: книга и фото возвращаются целиком, либо ошибка (наполовину не открывается).
// Возвращает { ok:true, project, readOnly, added, counts, note? } | { ok:false, message }.
export async function loadPackage(src, { lib, known, profile, onProgress }) {
  let text;
  try { text = await src.readBook(); } catch { return { ok: false, message: src.net ? MSG.network : 'Пакет повреждён: файл книги не читается' }; }
  const r = openText(text, profile);
  if (!r.ok) return { ok: false, message: `Пакет повреждён: ${r.message.replace(/^Книга не открылась: /, '')}` };
  const ids = Object.keys(src.manifest.photos);
  const list = [];
  let i = 0;
  for (const id of ids) {
    onProgress?.(++i, ids.length);
    const meta = r.project.photos.find((p) => p.id === id);
    let file;
    try { file = await src.readPhoto(src.manifest.photos[id]); } catch { return { ok: false, message: src.net ? MSG.network : 'Не удалось прочитать фото пакета. Откройте пакет ещё раз' }; }
    if (file) list.push({ file, path: meta?.path ?? pathOfKey(id) });
  }
  const res = await lib.add(list, known, (k, n) => onProgress?.(k, n));
  for (const m of res.added) {
    const bm = r.project.photos.find((p) => p.id === m.id);
    if (bm?.name) m.name = bm.name;
  }
  const extra = await loadExtras(src, { lib, known, onProgress });
  return { ok: true, project: r.project, readOnly: r.readOnly, note: r.note, added: [...res.added, ...extra.added], counts: res.counts, extra: { added: extra.added.length, failed: extra.failed } };
}

// Фото, которые положили в photos/ вручную и которых нет в манифесте (ЛОГИКА §20.3). Только в список фото, в развороты не ставятся.
// Сбой чтения такого файла не отменяет открытие: он считается в failed. Всего с манифестными не больше MAX_PACKAGE_PHOTOS.
async function loadExtras(src, { lib, known, onProgress }) {
  const none = { added: [], failed: 0 };
  if (!src.listPhotos) return none;
  let names;
  try { names = await src.listPhotos(); } catch { return none; }
  const inManifest = new Set(Object.values(src.manifest.photos));
  const fresh = names
    .filter((n) => !n.startsWith('.') && !inManifest.has(`${PHOTO_DIR}/${n}`) && classifyFile(n, 0) !== 'skip')
    .sort((a, b) => a.localeCompare(b, 'ru', { numeric: true }));
  if (!fresh.length) return none;
  const room = Math.max(0, MAX_PACKAGE_PHOTOS - Object.keys(src.manifest.photos).length);
  let failed = Math.max(0, fresh.length - room);
  const list = [];
  for (const n of fresh.slice(0, room)) {
    let file = null;
    try { file = await src.readPhoto(`${PHOTO_DIR}/${n}`); } catch { /* считаем ниже */ }
    if (file) list.push({ file, path: `${PHOTO_DIR}/${n}` }); else failed++;
  }
  const res = await lib.add(list, known, (k, n) => onProgress?.(k, n));
  const c = res.counts || {};
  failed += (c.heic || 0) + (c.big || 0) + (c.huge || 0) + (c.broken || 0) + (c.noPreview?.length || 0);
  return { added: res.added, failed };
}
