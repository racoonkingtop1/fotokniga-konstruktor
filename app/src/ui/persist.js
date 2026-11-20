// Сохранение книги: автосохранение в браузере, файл проекта, открытие файла и ссылки, выбор версии (ЛОГИКА §11, §12).
// Решения (какая версия новее, подписи) — core/savefile.js; здесь только браузер: IndexedDB, File System Access, замки вкладок.

import { openText, serialize, fileNameOf, fromHash, pickVersion, saveStatus, FILE_EXT } from '../core/savefile.js';

const DELAY_MS = 1500;
export const FILE_TYPES = [{ description: 'Проект фотокниги', accept: { 'application/json': ['.json'] } }];

export const fsSupported = () => 'showSaveFilePicker' in window && 'showOpenFilePicker' in window;

let uidN = 0;
const newId = () => `p${Date.now().toString(36)}${(uidN++).toString(36)}`;

export function createPersist({ store, profile, idb, thumb = () => null, label = () => '', onChange = () => {}, onFirstSave = () => {}, onAdopt = () => {} }) {
  const st = {
    id: store.get().project.id, handle: null, fileAt: null, fileName: null,
    rev: 0, autoRev: 0, fileRev: 0, last: store.get().project,
    saving: false, failed: null, idbOk: true, readOnly: false, readOnlyWhy: '', firstNote: false, locked: null,
  };
  let timer = null;
  let releaseLock = null;

  const dirtyBrowser = () => st.idbOk && !st.failed && st.rev > st.autoRev;
  const dirtyFile = () => st.rev > st.fileRev;
  const status = () => saveStatus({ dirtyFile: dirtyFile(), dirtyBrowser: dirtyBrowser(), saving: st.saving, failed: !!st.failed, readOnly: st.readOnly, hasFile: !!st.handle });

  // ---------- автосохранение ----------
  async function flush() {
    clearTimeout(timer); timer = null;
    if (!st.idbOk || st.readOnly || st.failed === 'quota' || store.pending()) return;
    const project = store.get().project;
    const rev = st.rev;
    if (rev === st.autoRev) return;
    st.saving = true; onChange();
    const savedAt = Date.now();
    const rec = { id: st.id, title: project.title, project, savedAt, baseFileAt: st.fileAt, dirty: rev > st.fileRev, spreads: project.spreads.length };
    const r = await idb.putAutosave(rec);
    st.saving = false;
    if (r.ok) {
      st.autoRev = rev; st.failed = null;
      await idb.putRecent({ id: st.id, title: project.title, savedAt, spreads: project.spreads.length, thumb: thumb(), fmt: label(), hasFile: !!st.handle });
      if (!st.firstNote) { st.firstNote = true; navigator.storage?.persist?.().catch(() => {}); onFirstSave(); }
    } else {
      st.failed = r.code;   // quota → баннер «не хватает места», автосохранение выключено до успешной записи в файл
    }
    onChange();
    if (st.rev !== st.autoRev && !st.failed) plan();
  }
  function plan() { clearTimeout(timer); timer = setTimeout(flush, DELAY_MS); }

  store.subscribe((s) => {
    if (s.project === st.last) return;
    st.last = s.project; st.rev += 1;
    if (!st.readOnly) plan();
    onChange();
  });

  // ---------- замок: одна книга — одна вкладка ----------
  let held = null;   // книга, за которую эта вкладка уже держит замок
  async function claim(id) {
    if (held === id) return true;   // та же книга: замок не отпускаем и не берём заново (отпускается он не сразу)
    releaseLock?.(); releaseLock = null; held = null;
    if (!navigator.locks) { held = id; return true; }
    const ok = await new Promise((res) => {
      navigator.locks.request(`fotokniga:${id}`, { ifAvailable: true }, (lock) => {
        if (!lock) { res(false); return null; }
        res(true);
        return new Promise((r) => { releaseLock = r; });
      });
    });
    if (ok) held = id;
    return ok;
  }

  // Сделать книгу рабочей. opts: handle, fileAt, dirty (есть правки новее файла), readOnly, why, id (иначе из проекта).
  async function adopt(project, opts = {}) {
    clearTimeout(timer);
    const prevId = st.id;
    st.id = opts.id ?? project.id;
    st.handle = opts.handle ?? null; st.fileAt = opts.fileAt ?? null; st.fileName = opts.fileName ?? null;
    st.readOnly = !!opts.readOnly; st.readOnlyWhy = opts.why ?? '';
    st.failed = null;
    if (!st.readOnly && !(await claim(st.id))) { st.readOnly = true; st.readOnlyWhy = 'tab'; }
    if (prevId !== st.id) onAdopt(prevId, st.id);   // список фото у каждой книги свой (ЛОГИКА §51.11.3)
    store.reset(project);
    store.lock(st.readOnly);
    st.last = store.get().project;
    // Счётчики: rev — число смен книги; книга новее файла (dirty) → fileRev отстаёт; не из браузера → автосохранение ещё не сделано.
    st.rev = 0;
    st.fileRev = opts.dirty ? -1 : 0;
    st.autoRev = opts.fromBrowser ? 0 : -1;
    if (!opts.fromBrowser && !st.readOnly) plan();
    onChange();
    return { readOnly: st.readOnly, why: st.readOnlyWhy };
  }

  // ---------- файл ----------
  async function writeHandle(handle, text) {
    const w = await handle.createWritable();
    try { await w.write(text); await w.close(); } catch (e) { try { await w.abort(); } catch { /* уже закрыт */ } throw e; }
  }

  function download(text, name) {
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: name });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }

  // Автосохранение в прежнем режиме «файл без папки» (§55.1): молча и только если право на запись уже выдано; окон не открывает.
  async function autoFile() {
    if (st.readOnly || !st.handle || !dirtyFile() || st.saving) return { ok: false };
    try {
      if ((await st.handle.queryPermission?.({ mode: 'readwrite' })) !== 'granted') return { ok: false };
      const project = store.get().project; const text = serialize(project); const rev = st.rev;
      await writeHandle(st.handle, text);
      st.fileAt = (await st.handle.getFile()).lastModified; st.fileRev = rev; st.failed = null;
      onChange(); st.autoRev = -1; plan();
      return { ok: true };
    } catch { return { ok: false }; }
  }

  // Сохранить в файл. as — всегда с диалогом. Возвращает { ok, name } | { ok: false, cancelled } | { ok: false, message }.
  async function saveFile({ as = false } = {}) {
    const project = store.get().project;
    const text = serialize(project);
    const rev = st.rev;
    try {
      if (!fsSupported()) {
        download(text, fileNameOf(project));
        st.fileRev = rev; st.fileAt = Date.now(); onChange();
        return { ok: true, name: fileNameOf(project), downloaded: true };
      }
      let handle = !as && !st.readOnly ? st.handle : null;
      if (handle) {
        const q = await handle.queryPermission?.({ mode: 'readwrite' });
        if (q !== 'granted' && (await handle.requestPermission?.({ mode: 'readwrite' })) !== 'granted') handle = null;
      }
      handle ??= await window.showSaveFilePicker({ suggestedName: fileNameOf(project), types: FILE_TYPES, id: 'fotokniga-project' });
      await writeHandle(handle, text);
      st.handle = handle; st.fileName = handle.name; st.fileAt = (await handle.getFile()).lastModified; st.fileRev = rev; st.failed = null;
      if (st.readOnly && as) { st.readOnly = false; st.readOnlyWhy = ''; }
      await idb.putHandle(st.id, handle);
      onChange();
      st.autoRev = -1;   // запись в браузере обновится: в ней теперь известно, когда записан файл
      plan();
      return { ok: true, name: handle.name };
    } catch (e) {
      if (e?.name === 'AbortError') return { ok: false, cancelled: true };
      return { ok: false, message: 'Не удалось сохранить файл. Проверьте место и права на папку' };
    }
  }

  // Прочитать файл книги: File или FileSystemFileHandle. Версии сверяются с автосохранением той же книги.
  async function openFile(src) {
    const handle = src?.getFile ? src : null;
    const file = handle ? await handle.getFile() : src;
    let text;
    try { text = await file.text(); } catch { return { ok: false, message: 'Книга не открылась: файл не читается' }; }
    const r = openText(text, profile);
    if (!r.ok) return { ok: false, message: r.message, name: file.name };
    const p = r.project;
    const fileSide = { project: p, savedAt: file.lastModified, name: file.name, handle };
    const rec = (await idb.getAutosave(p.id)).value;
    if (!rec || r.readOnly) return finish(fileSide, null, r);
    const pick = pickVersion({ file: { savedAt: fileSide.savedAt }, browser: { savedAt: rec.savedAt, baseFileAt: rec.baseFileAt, dirty: rec.dirty ?? true } });
    if (!pick.ask) {
      if (pick.keepCopy) await keepCopy(rec, rec.project.id);
      return finish(fileSide, null, r);
    }
    return { ok: true, ask: true, file: fileSide, browser: { project: rec.project, savedAt: rec.savedAt }, diverged: pick.diverged, readOnly: false };
  }

  async function finish(fileSide, browserSide, r) {
    const useBrowser = browserSide && r.choice === 'browser';
    const project = useBrowser ? browserSide.project : fileSide.project;
    const res = await adopt(project, {
      handle: fileSide.handle, fileAt: fileSide.savedAt, fileName: fileSide.name,
      dirty: !!useBrowser, readOnly: r.readOnly, why: r.readOnly ? 'newer' : '', fromBrowser: false,
    });
    if (r.readOnly) { st.readOnly = true; store.lock(true); }
    if (fileSide.handle) await idb.putHandle(st.id, fileSide.handle);
    return { ok: true, ask: false, note: r.note, ...res, migrated: r.migrated };
  }

  // Проигравшая версия не пропадает: запись «Копия до восстановления» в недавних.
  async function keepCopy(rec, id) {
    const copyId = `${id}-copy-${Date.now().toString(36)}`;
    const title = `${rec.title} (копия до восстановления)`.slice(0, 80);
    const copy = { ...rec.project, id: copyId, title };
    const savedAt = Date.now();
    await idb.putAutosave({ id: copyId, title, project: copy, savedAt, baseFileAt: null, dirty: true, spreads: copy.spreads.length, copy: true });
    await idb.putRecent({ id: copyId, title, savedAt, spreads: copy.spreads.length, thumb: null, hasFile: false, copy: true });
  }

  // Ответ на вопрос «какую версию открыть»: which — 'browser' | 'file'. Проигравшая версия сохраняется копией.
  async function choose(offer, which) {
    const win = which === 'browser' ? offer.browser : offer.file;
    const lose = which === 'browser' ? offer.file : offer.browser;
    await keepCopy({ title: lose.project.title, project: lose.project }, win.project.id);
    return finish(offer.file, offer.browser, { choice: which, readOnly: false });
  }

  // Ссылка #j=: открывается как НОВАЯ книга с новым номером; автосохранение текущей не затрагивается.
  async function openLink(hash) {
    const r = fromHash(hash, profile);
    if (!r) return null;
    if (!r.ok) return r;
    const project = { ...r.project, id: newId() };
    await adopt(project, { dirty: true, readOnly: r.readOnly });
    return { ok: true, fromLink: true, readOnly: r.readOnly };
  }

  // Автосохранённая книга из браузера (последняя или выбранная из «Недавних»).
  async function openRecent(id) {
    const rec = (await idb.getAutosave(id)).value;
    if (!rec) return { ok: false, message: 'Запись в браузере повреждена. Откройте файл' };
    const check = openText(JSON.stringify(rec.project), profile);
    if (!check.ok) return { ok: false, message: 'Запись в браузере повреждена. Откройте файл', detail: check.message };
    const handle = await idb.getHandle(id);
    await adopt(check.project, { id, handle, fileAt: rec.baseFileAt, fileName: handle?.name ?? null, dirty: rec.dirty ?? rec.savedAt > (rec.baseFileAt ?? 0), fromBrowser: true, readOnly: check.readOnly });
    return { ok: true, readOnly: st.readOnly };
  }

  // Старт: база доступна? ссылка? последняя книга из браузера? Возвращает что произошло, чтобы экран мог сказать.
  async function start(hash) {
    st.idbOk = await idb.available();
    const first = await openLink(hash);
    if (first) return { how: 'link', ...first, idbOk: st.idbOk };
    if (!st.idbOk) return { how: 'first', idbOk: false };
    const all = (await idb.allAutosaves()).value ?? [];
    const last = all.filter((x) => !x.copy).sort((a, b) => b.savedAt - a.savedAt)[0];
    if (last) {
      const r = await openRecent(last.id);
      if (r.ok) return { how: 'recent', idbOk: true, ...r };
      return { how: 'first', idbOk: true, corrupt: r.message };
    }
    return { how: 'first', idbOk: true };
  }

  // «Открыть как копию»: та же книга под новым номером, правки идут уже туда.
  async function openAsCopy() {
    const p = { ...structuredClone(store.get().project), id: newId() };
    await adopt(p, { dirty: true });
  }

  // «Новая книга»: текущая сначала дописывается в браузер (она остаётся в «Недавних»), затем новая становится рабочей.
  async function openNew(project, opts = {}) {
    await flush();
    await adopt({ ...project, id: newId() }, { dirty: true, readOnly: !!opts.readOnly });
    return { ok: true, readOnly: !!opts.readOnly };
  }

  window.addEventListener('beforeunload', (e) => {
    if (st.readOnly || !dirtyFile()) return;
    e.preventDefault();
    e.returnValue = '';
  });

  return {
    status, flush, saveFile, autoFile, openFile, choose, openLink, openRecent, openAsCopy, openNew, start,
    info: () => ({ id: st.id, hasFile: !!st.handle, fileName: st.fileName, fileAt: st.fileAt, failed: st.failed, idbOk: st.idbOk, readOnly: st.readOnly, why: st.readOnlyWhy, dirtyFile: dirtyFile(), rev: st.rev }),
    recent: async () => ((await idb.allRecent()).value ?? []).sort((a, b) => b.savedAt - a.savedAt),   // лимит 10 снят (ЛОГИКА §51.11.1)
    // Убрать из списка: запись, автосохранение, снимки и запомненные папки; файлы на диске не трогаются.
    removeRecent: async (id) => { await idb.deleteRecent(id); await idb.deleteAutosave(id); await idb.deleteSnapshotsOf?.(id); await idb.deleteHandle(`home:${id}`); await idb.deleteHandle(`yhome:${id}`); await idb.deleteHandle(id); },   // снимки книги удаляются вместе с ней (§25.3)
    ext: FILE_EXT,
  };
}
