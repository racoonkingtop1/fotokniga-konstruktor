// Дом проекта «Папка» в браузере (ЛОГИКА §51.10): создание папки проекта, запись по разности, проверка, возврат доступа.
// Решения (что копировать, что пропустить) — core/home.js; здесь только File System Access и IndexedDB.

import { serialize } from '../core/savefile.js';
import { MANIFEST, README, README_TEXT, PHOTO_DIR, readManifest, bookFileName, MSG } from '../core/package.js';
import { homeFolderName, emptyHome, homeFrom, hashText, planHomeSave, applyHomeSave, filesToRemove, nothingToWrite, bookChanged, scanHome, sameBase, versionFile, REMOVED_DIR, VERSIONS_DIR } from '../core/home.js';
import { openPackageDir } from './share.js';

export const canHome = () => typeof window !== 'undefined' && 'showDirectoryPicker' in window;
const hkey = (id) => `home:${id}`;
const ask = { mode: 'readwrite' };

export { homeFolderName };

async function writeBlob(dir, name, data) {
  const fh = await dir.getFileHandle(name, { create: true });
  const w = await fh.createWritable();
  try { await w.write(data); await w.close(); } catch (e) { try { await w.abort(); } catch { /* уже закрыт */ } throw e; }
}

const MSG_KEEP = 'Не удалось сохранить прежнюю версию в «_версии»: ничего не заменено';
const errCode = (e) => (e?.ydCode === 'net' ? 'net' : e?.name === 'QuotaExceededError' ? 'space' : e?.name === 'NotAllowedError' || e?.name === 'SecurityError' ? 'access' : 'write');

// Источник дескриптора дома: у папки — IndexedDB и права браузера, у Яндекс.Диска — запись о папке и токен (§51.14.2).
export const folderSource = (idb) => ({
  get: (id) => idb.getHandle(hkey(id)),
  async query(dir) { try { return await dir.queryPermission(ask); } catch { return 'prompt'; } },
  async request(dir) { try { return await dir.requestPermission(ask); } catch { return 'denied'; } },
  put: (id, dir) => idb.putHandle(hkey(id), dir),
});

// deps: idb, lib, metaOf(id) → { name, size } | undefined; source — откуда берётся дескриптор (по умолчанию папка на диске);
// kind: 'folder' | 'yandex' (для сообщений и подписей).
export function createHome({ idb, lib, metaOf, source = folderSource(idb), kind = 'folder' }) {
  const cloud = kind === 'yandex';
  const NO_ACCESS = cloud ? 'Подключите Яндекс.Диск в «Настройках»' : 'Нужен доступ к папке проекта';
  const st = { id: null, dir: null, m: null, access: 'none', name: '', savedAt: 0, trash: new Set(), removed: new Set(), adopted: false, checkedAt: 0 };

  const names = async () => {
    const out = [];
    try {
      const pd = await st.dir.getDirectoryHandle(PHOTO_DIR);
      for await (const [n, h] of pd.entries()) if (h.kind === 'file') out.push(n);
    } catch { /* папки photos нет: пусто */ }
    return out;
  };

  async function loadManifest() {
    const src = await openPackageDir(st.dir);
    if (!src.ok) return { ok: false, code: src.code, message: src.message };
    st.m = homeFrom(src.manifest, await names());
    photosDir = null;
    st.savedAt = st.m.savedAt || 0;
    return { ok: true, src };
  }

  // Подключить дом книги (при открытии): дескриптор из браузера, права, манифест.
  async function attach(id) {
    st.id = id; st.dir = null; st.m = null; st.access = 'none'; st.name = ''; st.trash = new Set(); st.removed = new Set(); st.adopted = false; st.savedAt = 0; photosDir = null;
    if (!cloud && !canHome()) return info();
    const dir = await source.get(id);
    if (!dir) return info();
    st.dir = dir; st.name = dir.name;
    if ((await source.query(dir)) !== 'granted') { st.access = 'ask'; return info(); }
    await open();
    return info();
  }

  // Манифест дома после выданного права. В облаке сначала различаем «проекта нет» и «Диск недоступен» (§51.14.3).
  async function open() {
    if (cloud) {
      try { await st.dir.getFileHandle(MANIFEST); } catch (e) {
        if (e?.ydCode === 'missing' || e?.ydCode === 'type') { st.access = 'lost'; return { ok: false, lost: true, message: 'Проект не найден в Яндекс.Диске' }; }
        st.access = e?.ydCode === 'auth' ? 'ask' : 'offline';
        return { ok: false, message: e?.message ?? 'Яндекс.Диск недоступен' };
      }
    }
    const r = await loadManifest();
    st.access = r.ok ? 'ok' : (r.code === 'kind' || r.code === 'read' ? 'lost' : 'ok');
    return r.ok ? r : { ...r, lost: st.access === 'lost' };
  }

  // Подключить готовую папку проекта без запоминания (копия проекта, §51.12.3): { ok, code?, message?, book? }.
  async function attachDir(dir) {
    st.dir = dir; st.name = dir.name; st.access = 'none'; st.m = null; st.trash = new Set(); st.removed = new Set(); st.adopted = false;
    const r = await loadManifest();
    if (!r.ok) return r;
    st.access = 'ok';
    return { ok: true, book: st.m.book };
  }

  const info = () => ({ has: !!st.dir, access: st.access, name: st.name, savedAt: st.savedAt, id: st.id, kind });

  // «Вернуть доступ»: нужен клик человека.
  async function regain() {
    if (!st.dir) return { ok: false, message: 'Папка проекта не выбрана' };
    if ((await source.request(st.dir)) !== 'granted') return { ok: false, message: cloud ? NO_ACCESS : 'Доступ к папке не выдан' };
    const r = await open();
    if (!r.ok) { if (!cloud) st.access = 'lost'; return { ok: false, lost: cloud ? !!r.lost : true, message: r.message }; }
    return { ok: true };
  }

  // Список фото проекта живёт в манифесте дома (в книге его нет): вернуть на страницу всё, чего на ней ещё нет.
  // Возвращает { added: [meta], missing } — missing: файл не читается или не картинка.
  async function restore(onProgress) {
    if (st.access !== 'ok') return { added: [], missing: 0, skipped: true };
    const want = Object.keys(st.m.photos).filter((id) => !lib.has(id) && !st.removed.has(id));
    if (!want.length) return { added: [], missing: 0 };
    const list = [];
    let miss = 0;
    const pd = await st.dir.getDirectoryHandle(PHOTO_DIR).catch(() => null);
    let i = 0;
    for (const id of want) {
      onProgress?.(++i, want.length);
      try {
        const file = await (await pd.getFileHandle(st.m.photos[id].slice(PHOTO_DIR.length + 1))).getFile();
        list.push({ file, path: id.split('|').slice(0, -2).join('|') });
      } catch { miss++; }
    }
    const res = await lib.add(list, new Set(), () => {});
    for (const m of res.added) if (st.m.names?.[m.id]) m.name = st.m.names[m.id];
    return { added: res.added, missing: miss + (list.length - res.added.length - (res.counts?.dupes ?? 0)) };
  }

  // Загрузка по требованию (ЛОГИКА §51.16): что из манифеста ещё нет на странице, как это скачать, что защитить в кеше.
  const fileNameOf = (id) => String(st.m?.photos?.[id] ?? '').slice(PHOTO_DIR.length + 1);
  const wanted = () => (st.access === 'ok' && st.m ? Object.keys(st.m.photos).filter((id) => !lib.has(id) && !st.removed.has(id)) : []);
  let photosDir = null;   // папка photos/ открытого проекта: в облаке каждый заход за ней — запрос, поэтому держим дескриптор
  async function download(id) {
    if (st.access !== 'ok' || !st.m?.photos?.[id]) return { ok: false, code: 'read' };
    try {
      photosDir ??= await st.dir.getDirectoryHandle(PHOTO_DIR);
      return { ok: true, file: await (await photosDir.getFileHandle(fileNameOf(id))).getFile() };
    } catch (e) {
      if (e?.ydCode === 'type') { photosDir = null; return { ok: false, code: 'missing' }; }
      return { ok: false, code: e?.ydCode ?? (e?.name === 'NotFoundError' ? 'missing' : 'read') };
    }
  }

  // Запись по разности. project — книга; opts: onProgress(i, n), stopped(). Возвращает
  // { ok, nothing?, wrote: { photos, book }, links, lost, trashed } | { ok:false, code, message }.
  // Манифест, который сейчас лежит в проекте (для сверки версий, §51.15.1). Сбой чтения бросает исключение.
  async function peek() {
    const f = await (await st.dir.getFileHandle(MANIFEST)).getFile();
    if (f.size > 5 * 1024 * 1024) return { ok: false, message: 'Данные проекта в хранилище повреждены' };
    const mf = readManifest(await f.text());
    if (!mf.ok) return { ok: false, message: mf.message };
    return { ok: true, m: homeFrom(mf.manifest, await names()) };
  }
  const bookTextOf = async (m) => (await (await st.dir.getFileHandle(m.book)).getFile()).text();
  const exists = async (dir, name) => { try { await dir.getFileHandle(name); return true; } catch { return false; } };

  // Проигравшая версия книги — файлом в _версии (§51.15.1). Возвращает имя файла; сбой бросает исключение.
  async function keepVersion(who, text, bookFile = st.m.book) {
    const vd = await st.dir.getDirectoryHandle(VERSIONS_DIR, { create: true });
    let name = versionFile(bookFile, who);
    for (let k = 2; await exists(vd, name); k++) name = versionFile(bookFile, who).replace(/(\.fotokniga\.json)$/, `_${k}$1`);
    await writeBlob(vd, name, text);
    return name;
  }
  // «Взять из облака»: сначала своя книга уходит в _версии. { ok } | { ok:false, message }.
  async function keepMine(project) {
    try { await keepVersion('здесь', serialize(project)); return { ok: true }; } catch { return { ok: false, message: MSG_KEEP }; }
  }
  // Что лежит в проекте сейчас: { ok, revision, savedAt, spreads | null, m, text | null } для окна конфликта.
  async function fetchTheirs() {
    try {
      const pk = await peek();
      if (!pk.ok) return { ok: false, message: pk.message };
      let text = null; let spreads = null;
      try { text = await bookTextOf(pk.m); const o = JSON.parse(text); spreads = Array.isArray(o.spreads) ? o.spreads.length : null; } catch { /* книга не прочиталась: число неизвестно */ }
      return { ok: true, revision: pk.m.revision ?? 0, savedAt: pk.m.savedAt ?? 0, spreads, m: pk.m, text };
    } catch (e) { return { ok: false, message: e?.ydCode ? e.message : 'Не удалось прочитать проект', lost: e?.name === 'NotFoundError' }; }
  }
  // Основа сверки теперь манифест из проекта (после «Взять из облака»).
  function rebase(m) { st.m = m; st.savedAt = m.savedAt || 0; st.adopted = false; }

  // opts: onProgress(i, n), stopped(); resolve: 'mine' — конфликт решён «Оставить здесь»; verify: false — новая папка (сверять нечего).
  async function save(project, ids, { onProgress, stopped = () => false, resolve = null, verify = true } = {}) {
    if (st.access !== 'ok') return { ok: false, code: 'access', message: st.access === 'lost' ? (cloud ? 'Проект не найден в Яндекс.Диске' : 'Папка проекта не найдена') : st.access === 'offline' ? 'Яндекс.Диск недоступен. Повторите позже' : NO_ACCESS };
    let done = 0;   // сколько фото уже записано: при сбое окно называет это число (§51.10.2, §51.18.2)
    try {
      let list = await names();
      const text = serialize(project);
      const hash = hashText(text);
      let plan = planHomeSave(ids, st.m, list, (id) => lib.has(id), metaOf, st.removed);
      if (nothingToWrite(st.m, plan, hash) && !st.adopted) return { ok: true, nothing: true, wrote: { photos: 0, book: false }, links: 0, lost: plan.lost.length, trashed: 0 };
      let replaced = false;
      if (verify) {   // сверка версий: после нас в проект не записывали? (§51.15.1)
        const pk = await peek();
        if (!pk.ok) return { ok: false, code: 'write', message: pk.message };
        if (!sameBase(st.m, pk.m)) {
          if (resolve !== 'mine') return { ok: false, code: 'conflict', message: 'В проекте записана другая версия', theirs: { revision: pk.m.revision ?? 0, savedAt: pk.m.savedAt ?? 0 } };
          try { await keepVersion(cloud ? 'облако' : 'папка', await bookTextOf(pk.m), pk.m.book); } catch { return { ok: false, code: 'versions', message: MSG_KEEP }; }
          rebase(pk.m);
          list = await names();
          plan = planHomeSave(ids, st.m, list, (id) => lib.has(id), metaOf, st.removed);
          replaced = true;
        }
      }
      const pd = await st.dir.getDirectoryHandle(PHOTO_DIR, { create: true });
      const okCopy = [];
      let failed = 0;
      let big = 0;
      for (const e of plan.copy) {
        if (stopped()) return { ok: false, code: 'stopped', message: 'Остановлено', done };
        onProgress?.(done + 1, plan.copy.length, e);
        const file = lib.fileOf(e.id);
        try { await file.slice(0, 1).arrayBuffer(); } catch { failed++; continue; }
        try { await writeBlob(pd, e.file.slice(PHOTO_DIR.length + 1), file); } catch (err) {
          if (err?.ydCode === 'big') { big++; continue; }   // файл больше лимита хранилища: он пропущен, остальные идут (§51.7)
          throw err;
        }
        okCopy.push(e); done++;
      }
      const plan2 = { ...plan, copy: okCopy };
      const moves = filesToRemove(st.m, plan2, st.trash);
      let trashed = 0;
      if (moves.length) {
        const td = await pd.getDirectoryHandle(REMOVED_DIR, { create: true });
        const have = new Set(); for await (const [n] of td.entries()) have.add(n);
        for (const n of moves) {
          try {
            const f = await (await pd.getFileHandle(n)).getFile();
            let to = n; for (let k = 2; have.has(to); k++) to = n.replace(/(\.[^.]*)?$/, `_${k}$1`);
            await writeBlob(td, to, f); have.add(to);
            await pd.removeEntry(n); trashed++;
          } catch { /* файл уже убран или занят: ключ из манифеста всё равно уйдёт, файл останется на месте */ }
        }
      }
      const bookFile = st.m.book;
      const bookDirty = bookChanged(st.m, hash);
      if (bookDirty) await writeBlob(st.dir, bookFile, text);
      const next = applyHomeSave(st.m, plan2, { bookHash: hash, savedAt: Date.now() });
      await writeBlob(st.dir, MANIFEST, JSON.stringify(next, null, 1));
      st.m = next; st.savedAt = next.savedAt; st.adopted = false;
      for (const id of plan.drop) { st.trash.delete(id); st.removed.delete(id); }
      return { ok: true, wrote: { photos: okCopy.length, book: bookDirty }, links: plan.link.length, lost: plan.lost.length + failed, trashed, big, replaced };
    } catch (e) {
      if (e?.name === 'NotFoundError' && verify) { st.access = 'lost'; return { ok: false, code: 'lost', message: cloud ? 'Проект не найден в Яндекс.Диске' : 'Папка проекта не найдена', done }; }
      const code = errCode(e);
      if (code === 'access') st.access = 'ask';
      if (e?.ydCode) return { ok: false, code, message: e.message, why: e.ydCode, done };   // облако: текст из таблицы §51.7; why — код облака для очереди (§51.17.1)
      return { ok: false, code, message: code === 'space' ? 'Не хватило места на диске' : code === 'access' ? MSG.noAccess : 'Не удалось записать в папку проекта', done };
    }
  }

  // Создать папку проекта внутри выбранной и записать всё. Возвращает как save + { folder }.
  async function create(project, ids, rawName, { id, parent, onProgress, stopped = () => false, remember = true } = {}) {
    if (id) st.id = id;
    let dir = null;
    const taken = [];
    try { for await (const [n] of parent.entries()) taken.push(n); } catch (e) { return { ok: false, code: errCode(e), message: e?.ydCode ? e.message : MSG.noAccess }; }
    const folder = homeFolderName(rawName, taken);
    try { dir = await parent.getDirectoryHandle(folder, { create: true }); } catch (e) { return { ok: false, code: errCode(e), message: e?.ydCode ? e.message : MSG.noAccess }; }
    const prev = { ...st };
    st.dir = dir; st.name = dir.name; st.access = 'ok'; st.m = emptyHome(bookFileName(rawName)); st.trash = new Set(); st.removed = new Set();
    const r = await save(project, ids, { onProgress, stopped, verify: false });
    if (!r.ok) {
      try { await parent.removeEntry(folder, { recursive: true }); } catch { /* останется недописанная папка: человеку сказано в окне */ }
      Object.assign(st, prev);
      return { ...r, folder };
    }
    try { await writeBlob(dir, README, README_TEXT); } catch { /* памятка не обязательна */ }
    if (remember) await source.put(st.id, dir);
    return { ...r, folder: dir.name };
  }

  // Проверка папки проекта: новые файлы в photos/ и пропавшие. Возвращает { ok, fresh, gone }.
  async function scan(ids) {
    if (st.access !== 'ok') return { ok: false };
    st.checkedAt = Date.now();
    const list = await names();
    if (st.access !== 'ok' || !st.m) return { ok: false };   // пока читали список, дом переподключили (смена книги)
    return { ok: true, ...scanHome(list, st.m, ids.filter((id) => !st.removed.has(id))) };
  }

  // Прочитать новые файлы photos/ в библиотеку (в ключ идёт путь photos/<имя>, как в §20.3).
  async function readFresh(freshNames) {
    const pd = await st.dir.getDirectoryHandle(PHOTO_DIR);
    const list = [];
    let failed = 0;
    for (const n of freshNames) {
      try { list.push({ file: await (await pd.getFileHandle(n)).getFile(), path: `${PHOTO_DIR}/${n}` }); } catch { failed++; }
    }
    return { list, failed };
  }

  // «Из проекта и из папки»: пометить ключи, чьи файлы уйдут в _убрано при ближайшем сохранении.
  // Файлы, найденные в photos/ вручную: регистрируются в манифесте на своём месте, копировать их не нужно.
  // added — меты из lib.add (path = photos/<имя>). Манифест на диске обновится при ближайшем сохранении.
  function adopt(added) {
    for (const p of added) {
      const file = String(p.path ?? '');
      if (!file.startsWith(`${PHOTO_DIR}/`)) continue;
      st.m.photos[p.id] = file; st.m.sizes[p.id] = p.size ?? 0; st.m.names[p.id] = p.name;
      st.adopted = true;
    }
  }

  // Фото страницы, которых в проекте ещё нет (очередь отправки, §51.17.1): их нужно беречь, пока не ушли.
  const unsent = (ids) => (st.m ? ids.filter((id) => !st.m.photos[id] && !st.removed.has(id) && lib.has(id)) : []);

  // trash=true — файл уйдёт в _убрано; false — файл останется в папке, ключ уйдёт из манифеста.
  const markRemoved = (ids, trash) => { for (const id of ids) { st.removed.add(id); if (trash) st.trash.add(id); else st.trash.delete(id); } };
  const unmarkRemoved = (ids) => { for (const id of ids) { st.removed.delete(id); st.trash.delete(id); } };

  const countDir = async (dir) => { let n = 0, bytes = 0; for await (const [, h] of dir.entries()) if (h.kind === 'file') { n++; bytes += h.size ?? (await h.getFile()).size; } return { n, bytes }; };
  // Что лежит в служебных папках: { n, bytes } — _убрано, versions — число копий книги в _версии.
  async function trashCount() {
    const out = { n: 0, bytes: 0, versions: 0 };
    try { const c = await countDir(await (await st.dir.getDirectoryHandle(PHOTO_DIR)).getDirectoryHandle(REMOVED_DIR)); out.n = c.n; out.bytes = c.bytes; } catch { /* папки нет: пусто */ }
    try { out.versions = (await countDir(await st.dir.getDirectoryHandle(VERSIONS_DIR))).n; } catch { /* папки нет */ }
    return out;
  }
  // «Очистить»: файлы по одному (в облаке — в корзину Диска), пустая папка уходит последней. { ok, done, total }.
  async function emptyTrash({ removed = true, versions = false } = {}) {
    let done = 0, total = 0, ok = true;
    const wipe = async (parent, name) => {
      let d;
      try { d = await parent.getDirectoryHandle(name); } catch { return; }
      const files = [];
      try { for await (const [n, h] of d.entries()) if (h.kind === 'file') files.push(n); } catch { ok = false; return; }
      total += files.length;
      for (const n of files) { try { await d.removeEntry(n); done++; } catch { ok = false; return; } }
      try { await parent.removeEntry(name, { recursive: true }); } catch { ok = false; }
    };
    if (removed) { let pd = null; try { pd = await st.dir.getDirectoryHandle(PHOTO_DIR); } catch { /* нет photos */ } if (pd) await wipe(pd, REMOVED_DIR); }
    if (versions) await wipe(st.dir, VERSIONS_DIR);
    return { ok, done, total };
  }

  return { unsent, attach, attachDir, info, regain, restore, save, create, scan, readFresh, markRemoved, unmarkRemoved, trashCount, emptyTrash, fetchTheirs, keepMine, rebase, wanted, download, fileNameOf, keysOf: () => new Set(Object.keys(st.m?.photos ?? {})), manifest: () => st.m, pending: () => st.removed.size + (st.adopted ? 1 : 0), adopt, nameOf: (id) => st.m?.names?.[id] ?? null, dir: () => st.dir, ok: () => st.access === 'ok' };
}
