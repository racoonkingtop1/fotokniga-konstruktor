// Страница «Все проекты» (ЛОГИКА §51.11): реестр проектов этого браузера, состояние карточек, поиск, «Найти проекты в папке…»,
// «Указать место заново», выход из проекта. Решения — core/projects.js; здесь браузер (IndexedDB, File System Access) и разметка.

import { esc, ic, tip, btn, plural, seg } from './html.js';
import { whenText, openText } from '../core/savefile.js';
import { MANIFEST } from '../core/package.js';
import { yhomeKey } from '../core/storages.js';
import { SAMPLE_TITLE, SAMPLE_SPREADS } from '../core/sample.js';
import { cardState, viewList, markFound, relocateVerdict, skipDir, fmtText, FIND_DEPTH, FIND_MAX_DIRS } from '../core/projects.js';
import { openPackageDir } from './share.js';

const SORT_KEY = 'fk-hub-sort';
const PROBE_MS = 3000;
const ask = { mode: 'readwrite' };
const hkey = (id) => `home:${id}`;
const canDir = () => typeof window !== 'undefined' && 'showDirectoryPicker' in window;
const word = (n, a, b, c) => plural(n, a, b, c);
const spreadsWord = (n) => `${n} ${word(n, 'разворот', 'разворота', 'разворотов')}`;
const tick = () => new Promise((r) => setTimeout(r));
const lsGet = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch { /* память браузера закрыта: выбор не запомнится */ } };
const withTimeout = (p, ms) => Promise.race([p, new Promise((r) => setTimeout(() => r(null), ms))]);

// deps: ui, idb, persist, homeUi, render, shell, say, profile (resolve), isNarrow, afterOpen(r, lead), openSample(), openFile(), openPackage(), newBook(), openSettings()
export function createProjects({ ui, idb, persist, homeUi, outbox = null, render, shell, say, profile, isNarrow, afterOpen, openSample, openFile, openPackage, openLink = () => {}, newBook, openSettings, cloudOn = () => false, cloudReady = async () => {}, cloudRoot = () => null, openYd = () => {} }) {
  const hub = () => (ui.hub ??= { items: null, probes: new Map(), bad: new Set(), q: '', sort: lsGet(SORT_KEY) === 'name' ? 'name' : 'edit', menu: false, confirm: null, busy: false });
  const dlg = () => (ui.dialog?.kind === 'hub' ? ui.dialog : null);
  const setHash = (on) => history.replaceState(null, '', location.pathname + location.search + (on ? '#/projects' : ''));

  /* ---------- состояние карточек ---------- */
  // Что известно без запроса прав: где живёт проект, есть ли право, на месте ли папка или файл.
  async function probe(rec) {
    try {
      const yh = await idb.getHandle(`yhome:${rec.id}`);
      if (yh?.folder) { await cloudReady(); return { home: 'yandex', homeName: yh.folder, perm: cloudOn() ? 'granted' : 'prompt' }; }
      const dir = await idb.getHandle(hkey(rec.id));
      if (dir) {
        let perm = 'prompt';
        try { perm = await dir.queryPermission(ask); } catch { perm = 'prompt'; }
        let gone = false;
        if (perm === 'granted') { try { await dir.getFileHandle(MANIFEST); } catch (e) { gone = e?.name === 'NotFoundError' || e?.name === 'TypeMismatchError'; } }
        return { home: 'folder', homeName: dir.name, perm, gone };
      }
      let fileGone = false;
      if (rec.hasFile) {
        const fh = await idb.getHandle(rec.id);
        if (fh) { try { if ((await fh.queryPermission({ mode: 'read' })) === 'granted') await fh.getFile(); } catch (e) { fileGone = e?.name === 'NotFoundError'; } }
      }
      return { home: 'browser', fileGone };
    } catch { return { home: 'browser' }; }
  }

  // Загрузить список и посчитать состояния параллельно (по одному запросу на папку, таймаут 3 с).
  async function load() {
    const h = hub();
    h.probes = new Map();
    const items = await persist.recent();
    const have = new Set(((await idb.allAutosaves()).value ?? []).map((x) => x.id));
    h.bad = new Set(items.filter((r) => !have.has(r.id)).map((r) => r.id));
    h.items = items;
    render();
    await Promise.all(items.map(async (r) => {
      const p = await withTimeout(probe(r), PROBE_MS);
      h.probes.set(r.id, p ?? { home: 'browser' });
    }));
    if (ui.first) render();
  }
  async function reprobe(id) {
    const r = hub().items?.find((x) => x.id === id);
    if (r) hub().probes.set(id, await withTimeout(probe(r), PROBE_MS) ?? { home: 'browser' });
    if (ui.first) render();
  }

  /* ---------- вход и выход ---------- */
  function leave() {
    ui.dialog = null; ui.crop = false; ui.preview = false; ui.first = true; ui.banner = null;
    const h = hub(); h.menu = false; h.confirm = null;
    setHash(true);
    void load();
    render();
  }
  // Кнопка «Все проекты»: сначала быстрое сохранение; не удалось — окно с выбором.
  async function show() {
    const h = hub();
    if (ui.first || h.busy) return;
    h.busy = true;
    const r = await homeUi.exitSave();
    h.busy = false;
    if (!r.ok) { ui.dialog = { kind: 'hub', mode: 'exit', code: r.code, message: r.message, err: null, cloud: homeUi.kind() === 'yandex' }; return render(); }
    await persist.flush();
    leave();
  }
  async function exitRegain() {
    const d = dlg();
    await homeUi.regain();
    const r = await homeUi.exitSave();
    if (ui.dialog !== d) return;
    if (r.ok) return leave();
    d.err = r.message; d.code = r.code; render();
  }
  // Вызывается при запуске: адрес #/projects или нет ни одной книги.
  function boot() { if (ui.first) { setHash(true); void load(); } }

  async function open(id) {
    const r = await persist.openRecent(id);
    if (!r.ok) { hub().bad.add(id); return say('bad', r.message); }
    setHash(false);
    afterOpen(r, 'Проект открыт');
  }

  async function regain(id) {
    const dir = await idb.getHandle(hkey(id));
    if (!dir) return say('warn', 'Папка проекта не запомнена. Укажите её заново');
    let q = 'denied';
    try { q = await dir.requestPermission(ask); } catch { q = 'denied'; }
    if (q !== 'granted') return say('warn', 'Доступ не выдан. Проект откроется, но фото вернутся, когда вы разрешите доступ');
    await reprobe(id);
    if (hub().probes.get(id)?.gone) say('warn', 'Папка найдена, но проекта в ней нет. Нажмите «Указать место»');
  }

  async function relocate(id) {
    const rec = hub().items?.find((x) => x.id === id);
    if (!rec || !canDir()) return;
    let dir;
    try { dir = await window.showDirectoryPicker({ mode: 'readwrite', id: 'fotokniga-home' }); } catch (e) {
      if (e.name === 'AbortError') return;
      return say('bad', 'Нет доступа к папке. Выберите другую или разрешите запись');
    }
    const found = await readProject(dir);
    const v = relocateVerdict(rec, found.ok ? found : null);
    if (!v.ok) return say('bad', v.message);
    await idb.putHandle(hkey(id), dir);
    await reprobe(id);
    say('ok', `Место проекта «${rec.title}» обновлено: папка «${dir.name}»`);
    await open(id);
  }

  async function remove(id) {
    await persist.removeRecent(id);
    await outbox?.done(id);   // очередь отправки стирается, защита фото в кеше снимается (§51.17.1, п. 7)
    const h = hub(); h.confirm = null;
    h.items = (h.items ?? []).filter((x) => x.id !== id);
    say('info', 'Проект удалён из списка. Файлы на диске остались на месте');
  }

  /* ---------- поиск проектов в папке ---------- */
  // Прочитать проект из папки: { ok, id, title, spreads, fmt, savedAt, project } | { ok:false, why }.
  async function readProject(dir) {
    const src = await openPackageDir(dir);
    if (!src.ok) return { ok: false, why: src.message };
    let text;
    try { text = await src.readBook(); } catch { return { ok: false, why: 'файл книги не читается' }; }
    const r = openText(text, profile);
    if (!r.ok) return { ok: false, why: r.message };
    if (r.readOnly) return { ok: false, why: 'книга создана более новой версией конструктора' };
    const p = r.project;
    return { ok: true, id: p.id, title: p.title, spreads: p.spreads.length, fmt: fmtText(p.format), savedAt: src.manifest.savedAt || 0, project: p };
  }

  async function findPick() {
    if (!canDir()) return;
    let root;
    try { root = await window.showDirectoryPicker({ mode: 'readwrite', id: 'fotokniga-find' }); } catch (e) {
      if (e.name === 'AbortError') return;
      return say('bad', 'Нет доступа к папке. Выберите другую или разрешите запись');
    }
    const d = { kind: 'hub', mode: 'find', phase: 'scan', root: root.name, dirs: 0, found: [], skipped: [], stop: false, pick: new Set() };
    ui.dialog = d; render();
    const queue = [{ dir: root, path: root.name, depth: 0 }];
    while (queue.length && !d.stop && ui.dialog === d && d.dirs < FIND_MAX_DIRS) {
      const { dir, path, depth } = queue.shift();
      d.dirs++;
      let isProject = false;
      try { await dir.getFileHandle(MANIFEST); isProject = true; } catch { /* не проект: смотрим вложенные */ }
      if (isProject) {
        const r = await readProject(dir);
        if (r.ok) d.found.push({ ...r, path, dir }); else d.skipped.push({ path, why: r.why });
      } else if (depth < FIND_DEPTH) {
        try { for await (const [n, h] of dir.entries()) if (h.kind === 'directory' && !skipDir(n)) queue.push({ dir: h, path: `${path}\\${n}`, depth: depth + 1 }); } catch { /* папка не читается: пропускаем */ }
      }
      if (d.dirs % 4 === 0) { render(); await tick(); }
    }
    if (ui.dialog !== d) return;
    d.capped = queue.length > 0 && !d.stop;
    const m = markFound(d.found, new Set((hub().items ?? []).map((x) => x.id)));
    d.rows = m.rows;
    d.pick = new Set(m.rows.map((r, i) => (r.known ? -1 : i)).filter((i) => i >= 0));
    d.phase = d.found.length || d.skipped.length ? 'result' : 'none';
    render();
  }

  async function findAdd() {
    const d = dlg();
    if (!d || d.phase !== 'result') return;
    let n = 0;
    for (const i of d.pick) {
      const f = d.rows[i];
      if (!f || f.known) continue;
      const savedAt = f.savedAt || Date.now();
      // Запись в браузере заполняется данными книги: открытие идёт тем же путём, что у любого проекта из списка.
      await idb.putAutosave({ id: f.id, title: f.title, project: f.project, savedAt, baseFileAt: null, dirty: false, spreads: f.spreads });
      await idb.putRecent({ id: f.id, title: f.title, savedAt, spreads: f.spreads, thumb: null, fmt: f.fmt, hasFile: false });
      await idb.putHandle(hkey(f.id), f.dir);
      n++;
    }
    ui.dialog = null;
    say('ok', `Добавлено проектов: ${n}. Фото подключатся при открытии`);
    void load();
  }

  // «Из Яндекс.Диска…» → «Открыть» (§51.17.2, п. 2): проект уже в списке открывается обычным путём; нет (другой компьютер,
  // браузер очищен) — заводится запись: книга из облака, дом «Яндекс.Диск», автосохранение заполняется данными книги.
  async function openFromCloud(folder) {
    const root = cloudRoot();
    if (!root) return say('warn', 'Яндекс.Диск не подключён');
    let dir;
    try { dir = await root.getDirectoryHandle(folder); } catch { return say('bad', 'Проект не найден в Яндекс.Диске'); }
    const r = await readProject(dir);
    if (!r.ok) return say('bad', `Проект не открылся: ${r.why}`);
    const known = (hub().items ?? []).some((x) => x.id === r.id);
    if (!known) {
      const savedAt = r.savedAt || Date.now();
      await idb.putAutosave({ id: r.id, title: r.title, project: r.project, savedAt, baseFileAt: null, dirty: false, spreads: r.spreads });
      await idb.putRecent({ id: r.id, title: r.title, savedAt, spreads: r.spreads, thumb: null, fmt: r.fmt, hasFile: false });
      await idb.putHandle(yhomeKey(r.id), { kind: 'yandex', folder });
    }
    await open(r.id);
  }

  async function openFolder() {
    if (!canDir()) return;
    let dir;
    try { dir = await window.showDirectoryPicker({ mode: 'readwrite', id: 'fotokniga-home' }); } catch (e) {
      if (e.name === 'AbortError') return;
      return say('bad', 'Нет доступа к папке. Выберите другую или разрешите запись');
    }
    const r = await readProject(dir);
    if (!r.ok) return say('bad', 'В этой папке нет проекта. Проект — это папка с файлом пакет.json и подпапкой photos');
    const known = (hub().items ?? []).some((x) => x.id === r.id);
    if (!known) {
      await idb.putAutosave({ id: r.id, title: r.title, project: r.project, savedAt: r.savedAt || Date.now(), baseFileAt: null, dirty: false, spreads: r.spreads });
      await idb.putRecent({ id: r.id, title: r.title, savedAt: r.savedAt || Date.now(), spreads: r.spreads, thumb: null, fmt: r.fmt, hasFile: false });
    }
    await idb.putHandle(hkey(r.id), dir);
    await open(r.id);
  }

  /* ---------- разметка ---------- */
  const HM = { folder: ['folder', (n) => `Папка «${esc(n)}»`], yandex: ['cloud', (n) => `Яндекс.Диск «${esc(n)}»`], browser: ['browser', () => 'Только браузер'] };

  function cardHtml(r) {
    const h = hub();
    const p = h.probes.get(r.id) ?? null;
    const st = cardState({ ...r, bad: h.bad.has(r.id), queued: !!outbox?.has(r.id) }, p);
    const cover = r.thumb ? `<i class="full" style="background-image:url('${esc(r.thumb)}')"></i>` : `<span class="bk-empty">${ic('book')}<small>Пока без превью</small></span>`;
    const meta = st.key === 'bad' ? 'Запись повреждена. Откройте файл' : [r.fmt ? fmtText(r.fmt) : '', spreadsWord(r.spreads ?? 0), whenText(r.savedAt)].filter(Boolean).join(' · ');
    const del = `<span class="bk-trash">${btn('trash', 'recent-del', { id: 'hub-ask', cls: 'danger' }).replace('<button', `<button data-id="${esc(r.id)}"`)}</span>`;
    let foot;
    const ask = h.confirm === r.id
      ? `<div class="menu-pop confirm-pop" role="alertdialog" aria-label="Удалить из списка"><p>Удалить проект из списка? Файлы на диске и в облаке останутся${outbox?.has(r.id) ? '. Неотправленные правки пропадут из этого браузера' : ''}</p><div class="cp-btns"><button class="btn" data-act="hub-no" data-fid="hub-no-${esc(r.id)}">Отмена</button><button class="btn danger" data-act="hub-del" data-id="${esc(r.id)}" data-fid="hub-del-${esc(r.id)}">Удалить</button></div></div>`
      : '';
    if (st.key === 'bad') {
      foot = `<span class="badge bad txt">Не открыть</span><span class="sp"></span>${del}`;
    } else {
      const [i0, fn] = HM[p?.home ?? 'browser'];
      const home = p ? `<span class="homebadge">${ic(i0)}<span>${fn(p.homeName ?? '')}</span></span>` : '';
      const badge = st.badge ? `<span class="badge ${st.badge[0]} txt">${st.badge[1]}</span>` : '';
      const act = st.action === 'regain' ? `<button class="btn" data-act="hub-regain" data-id="${esc(r.id)}" data-fid="hub-rg-${esc(r.id)}"${tip('hub-regain')}>Вернуть доступ</button>`
        : st.action === 'connect' ? `<button class="btn" data-act="settings-storage" data-fid="hub-cn-${esc(r.id)}"${tip('storage-connect')}>Подключить в настройках</button>`
        : st.action === 'relocate' ? `<button class="btn" data-act="hub-relocate" data-id="${esc(r.id)}" data-fid="hub-rl-${esc(r.id)}"${tip('hub-relocate')}>Указать место</button>` : '';
      foot = `${home}${badge}${act}<span class="sp"></span>${del}`;
    }
    const attrs = st.key === 'bad' ? '' : ` tabindex="0" data-act="hub-open" data-id="${esc(r.id)}" data-fid="hub-card-${esc(r.id)}"`;
    return `<li class="bookcard${st.key === 'bad' ? ' bad' : ''}"${attrs}><span class="bk-cover">${cover}</span><b>${esc(r.title)}</b><small>${esc(meta)}</small><div class="bk-foot">${foot}</div>${ask}</li>`;
  }

  const sampleCard = () => `<li class="bookcard sample" tabindex="0" data-act="hub-sample" data-fid="hub-sample"><span class="bk-cover">${ic('book')}</span><b>${esc(SAMPLE_TITLE)} · пример</b><small>Готовый пример · ${SAMPLE_SPREADS} разворотов · откроется копией</small><div class="bk-foot"><span class="sp"></span></div></li>`;

  const mItem = (act, icon, t, { sub = '', off = false } = {}) => `<div class="dd-o" role="menuitem" tabindex="${off ? -1 : 0}" data-act="${act}" data-fid="${act}"${off ? ' aria-disabled="true"' : ''}>${ic(icon)}<span class="v">${t}${sub ? `<small>${sub}</small>` : ''}</span></div>`;
  function menuHtml() {
    const no = !canDir();
    const dirSub = (t) => (no ? 'Только в Chrome и Edge' : t);
    return `<div class="menu-pop hub-menu" role="menu" style="top:calc(100% + 4px);right:0">${mItem('hub-m-file', 'folder', 'Файл проекта…', { sub: '.fotokniga.json' })}${mItem('hub-m-folder', 'folder', 'Папку проекта…', { sub: dirSub('Папка с пакет.json и фото'), off: no })}${mItem('hub-m-zip', 'folder', 'ZIP-архив…', { sub: 'Появится позже', off: true })}${mItem('hub-m-package', 'share', 'Пакет книги…', { sub: dirSub('Папка «Поделиться»'), off: no })}${mItem('hub-m-yandex', 'cloud', 'Из Яндекс.Диска…', { sub: 'Проекты из папки приложения' })}${mItem('hub-m-link', 'link', 'По ссылке Яндекс.Диска…', { sub: 'Книга, которой поделились' })}<div class="dd-sep"></div>${mItem('hub-m-find', 'search', 'Найти проекты в папке…', { sub: dirSub('Ищем книги внутри выбранной папки'), off: no })}</div>`;
  }

  function topHtml() {
    const h = hub();
    const compact = isNarrow();
    const ob = compact
      ? `<button class="btn icon" data-act="hub-menu" data-fid="hub-open" aria-haspopup="menu" aria-expanded="${h.menu}" aria-label="Открыть проект"${tip('hub-open', 'bottom')}>${ic('folder')}</button>`
      : `<button class="btn" data-act="hub-menu" data-fid="hub-open" aria-haspopup="menu" aria-expanded="${h.menu}"${tip('hub-open', 'bottom')}>${ic('folder')}Открыть проект${ic('chev')}</button>`;
    const nw = compact
      ? `<button class="btn icon primary" data-act="new-book" data-fid="hub-new" aria-label="Новая фотокнига"${tip('hub-new', 'bottom')}>${ic('plus')}</button>`
      : `<button class="btn primary" data-act="new-book" data-fid="hub-new"${tip('hub-new', 'bottom')}>${ic('plus')}Новая фотокнига</button>`;
    return `<header class="topbar"><div class="title"><b>${compact ? 'Фотокниги' : 'Конструктор фотокниг'}</b></div><span class="sp"></span>${nw}<span class="hub-open" style="position:relative;display:inline-flex">${ob}${h.menu ? menuHtml() : ''}</span>${btn('settings', 'hub-settings', { id: 'settings-open', pos: 'bottom' })}</header>`;
  }

  function pageHtml() {
    const h = hub();
    const warn = [];
    if (!persist.info().idbOk) warn.push(`<div class="banner top warn">${ic('warn')}<span class="t">В этом режиме браузер не запоминает проекты. Сохраняйте в папку или файл</span></div>`);
    if (location.hostname === 'localhost') warn.push(`<div class="banner top warn">${ic('warn')}<span class="t">Вы открыли конструктор по адресу localhost. Проекты, сохранённые на 127.0.0.1, здесь не видны</span><button class="btn" data-act="hub-127" data-fid="hub-127">Открыть 127.0.0.1:${esc(location.port || '8767')}</button></div>`);
    const all = h.items ?? [];
    const list = viewList(all, h.q, h.sort);
    const tools = all.length ? `<div class="hub-tools"><div class="field-s">${ic('search')}<input class="inp" value="${esc(h.q)}" placeholder="Поиск по названию" aria-label="Поиск по названию" data-hub="q" data-fid="hub-q"${tip('hub-search')}></div>${seg('hub-sort', h.sort, [['edit', 'По правке'], ['name', 'По названию']], 'Сортировка')}</div>` : '';
    const empty = `<div class="empty-state">${ic('book')}<h2>Соберите фотокнигу для печати</h2><span>Начните с формата и числа разворотов</span><div class="row"><button class="btn primary" data-act="new-book" data-fid="first-new" data-autofocus>${ic('plus')}Новая фотокнига</button><button class="btn" data-act="hub-menu" data-fid="first-open">${ic('folder')}Открыть проект</button></div><span class="hint">Проект живёт в папке на диске или в Яндекс.Диске (его подключают в «Настройках») и сохраняется сам. Только в браузере его можно потерять при очистке данных сайта</span></div>`;
    const none = `<div class="empty-state">${ic('search')}<b>Ничего не найдено</b><span>Попробуйте другое слово или очистите поиск</span><button class="btn" data-act="hub-clear" data-fid="hub-clear">Очистить поиск</button></div>`;
    const body = h.items === null ? '<div class="empty-state"><span role="status">Читаю список проектов…</span></div>' : !all.length ? empty : !list.length ? none : '';
    return `${warn.join('')}<section class="home" aria-label="Все проекты"><div class="wrap"><div class="home-head"><h1>Все проекты</h1></div>${tools}${body}<ul class="bookgrid">${list.map(cardHtml).join('')}${all.length && !h.q.trim() ? sampleCard() : ''}</ul></div></section>`;
  }

  const ban = (kind, t) => `<div class="banner ${kind}">${ic(kind === 'ok' ? 'check' : 'warn')}<span class="t">${t}</span></div>`;
  function html(d) {
    if (d.mode === 'exit') {
      const lost = d.code === 'lost';
      return shell(d.cloud ? 'Не удалось сохранить в Яндекс.Диск' : 'Не удалось сохранить в папку', `${ban('bad', esc(d.err ?? d.message))}<p class="hint" style="margin:0">${lost ? (d.cloud ? 'Выйдите: проект останется в списке, правки сохранятся в браузере. Создать проект в Яндекс.Диске заново можно, открыв его' : 'Выйдите: проект останется в списке, правки сохранятся в браузере. Папку можно указать заново на странице проектов') : `Выйдите: проект останется в списке, правки сохранятся в браузере. Или ${d.code === 'access' ? (d.cloud ? 'подключите Яндекс.Диск: правки отправятся' : 'верните доступ и сохраните в папку') : 'повторите сохранение'}`}</p>`,
        `<button class="btn" data-act="dlg-cancel" data-fid="dlg-cancel2">Остаться</button><button class="btn" data-act="hub-exit-go" data-fid="hub-exit-go">Выйти</button>${lost ? '' : `<button class="btn primary" data-act="hub-exit-regain" data-fid="dlg-ok" data-primary>${d.code !== 'access' ? 'Повторить и выйти' : d.cloud ? 'Подключить Яндекс.Диск' : 'Вернуть доступ и выйти'}</button>`}`, true);
    }
    if (d.mode === 'find') {
      if (d.phase === 'scan') return shell(`Ищем проекты в папке «${esc(d.root)}»`, `<div class="bar"><i style="width:${Math.min(100, Math.round((100 * d.dirs) / FIND_MAX_DIRS))}%"></i></div><p style="margin:0" role="status">Просмотрено ${d.dirs} ${word(d.dirs, 'папка', 'папки', 'папок')}, найдено ${d.found.length}</p><p class="hint" style="margin:0">Ничего не копируется и не меняется: только читаем пакет.json</p>`, `<button class="btn" data-act="hub-find-stop" data-fid="home-stop">Остановить</button>`, true, false);
      if (d.phase === 'none') return shell('Проекты не найдены', `<div class="banner info">${ic('info')}<span class="t">В этой папке нет проектов конструктора. Проект — это папка с файлом пакет.json и подпапкой photos</span></div>`, `<button class="btn primary" data-act="dlg-cancel" data-fid="dlg-ok" data-primary>Понятно</button>`, true);
      const rows = d.rows.map((f, i) => `<li><label class="check" style="width:100%"><input type="checkbox" data-hub-pick="${i}"${d.pick.has(i) ? ' checked' : ''}${f.known ? ' disabled' : ''}> <span style="flex:1"><b>${esc(f.title)}</b><br><small class="hint">${esc(`${f.fmt} · ${spreadsWord(f.spreads)} · ${f.path}`)}</small></span>${f.known ? '<span class="badge info txt">Уже в списке</span>' : ''}</label></li>`).join('');
      const skipped = d.skipped.length ? ban('warn', `Пропущено ${d.skipped.length}: ${d.skipped.slice(0, 3).map((s) => `«${esc(s.path)}» не открылась (${esc(s.why)})`).join('; ')}`) : '';
      const stopped = d.stop ? ban('warn', 'Поиск остановлен: показано найденное к этому моменту') : d.capped ? ban('warn', `Просмотрено ${FIND_MAX_DIRS} папок, дальше не смотрели. Выберите папку поближе к проектам`) : '';
      const n = d.pick.size;
      return shell(`Найдено в папке «${esc(d.root)}»`, `${rows ? `<ul class="list" style="gap:var(--s2)">${rows}</ul>` : ''}${skipped}${stopped}`, `<button class="btn" data-act="dlg-cancel" data-fid="dlg-cancel2">Закрыть</button><button class="btn primary" data-act="hub-find-add" data-fid="dlg-ok" data-primary${n ? '' : ' aria-disabled="true"'}>Добавить ${n}</button>`, true);
    }
    return '';
  }

  // Действия; true — обработано.
  function act(name, d) {
    const h = hub();
    switch (name) {
      case 'hub-show': void show(); return true;
      case 'hub-menu': h.menu = !h.menu; render(); return true;
      case 'hub-m-file': h.menu = false; render(); openFile(); return true;
      case 'hub-m-folder': h.menu = false; render(); void openFolder(); return true;
      case 'hub-m-package': h.menu = false; render(); openPackage(); return true;
      case 'hub-m-find': h.menu = false; render(); void findPick(); return true;
      case 'hub-m-link': h.menu = false; render(); openLink(); return true;
      case 'hub-m-yandex': h.menu = false; render(); openYd(); return true;
      case 'hub-open': void open(d.id); return true;
      case 'hub-sample': void openSample(); return true;
      case 'hub-regain': void regain(d.id); return true;
      case 'hub-relocate': void relocate(d.id); return true;
      case 'hub-ask': h.confirm = d.id; render(); return true;
      case 'hub-no': h.confirm = null; render(); return true;
      case 'hub-del': void remove(d.id); return true;
      case 'hub-sort': h.sort = d.v === 'name' ? 'name' : 'edit'; lsSet(SORT_KEY, h.sort); render(); return true;
      case 'hub-clear': h.q = ''; ui.focusFid = 'hub-q'; render(); return true;
      case 'hub-127': location.href = `${location.protocol}//127.0.0.1:${location.port || '8767'}/`; return true;
      case 'hub-exit-go': leave(); return true;
      case 'hub-exit-regain': void exitRegain(); return true;
      case 'hub-find-stop': if (dlg()) dlg().stop = true; return true;
      case 'hub-find-add': void findAdd(); return true;
      default: return false;
    }
  }
  const input = (el) => { if (el.matches('[data-hub="q"]')) { hub().q = el.value; render(); return true; } return false; };
  const change = (el) => {
    if (!el.matches('[data-hub-pick]') || !dlg()) return false;
    const i = Number(el.dataset.hubPick);
    if (el.checked) dlg().pick.add(i); else dlg().pick.delete(i);
    render();
    return true;
  };
  const closeMenu = () => { if (ui.hub?.menu) { ui.hub.menu = false; render(); return true; } return false; };

  return { openFromCloud, recent: async () => (await idb.allRecent()).value ?? [], show, boot, topHtml, pageHtml, html, act, input, change, closeMenu, load, setHash };
}
