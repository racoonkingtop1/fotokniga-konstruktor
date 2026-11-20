// Дом проекта в интерфейсе (ЛОГИКА §51.10): быстрое сохранение, окно «Где хранить проект?», добавление фото из папки,
// проверка папки проекта, «Вернуть доступ». Решения — core/home.js, файлы — ui/home.js, здесь состояние окон и разметка.

import { esc, ic, tip } from './html.js';
import { emptyHome, planHomeSave, planAddFolder, hashText } from '../core/home.js';
import { serialize } from '../core/savefile.js';
import { mbText } from '../core/package.js';
import { DRIVE_TIP } from '../core/savepreset.js';
import { freeLine, roomText } from '../core/storages.js';
import { openText } from '../core/savefile.js';
import { canHome } from './home.js';
import { filesFromDirectory, keyOfFile } from './photos.js';
import { createLoader, loadOrder, loadReport, loadSummary, cachedFetch } from '../core/loader.js';
import { reasonOf, reasonText, shouldTry } from '../core/outbox.js';
import { moveDir, moveBlock, moveRunText, moveRunTitle, moveFail, moveDone, moveLostText, movePubForm, movePubDone } from '../core/move.js';

const QUEUE_MS = 120000;    // повтор отправки из очереди (ЛОГИКА §51.17.1); автосохранение — по настройке (§55.1)
const CHECK_GAP_MS = 30000; // проверка папки при возврате на вкладку — не чаще раза в 30 секунд
const word = (n, a, b, c) => { const m10 = n % 10, m100 = n % 100; return m10 === 1 && m100 !== 11 ? a : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? b : c; };
const photosWord = (n) => `${n} ${word(n, 'фото', 'фото', 'фото')}`;

// deps: ui, store, lib, home, persist, render, shell(title, body, foot, wide, close), metaOf, usageOf(id) → число мест, legacySave(),
//       cloud { connected(), openStorage(back) } — Яндекс.Диск подключён ли и открыть «Настройки → Хранилища» (§51.14.4)
//       profile(format) — профиль формата для открытия книги из облака (§51.15.1)
//       outbox — очередь отправки (core/outbox.js, §51.17.1)
export function createHomeUi({ ui, store, lib, home, persist, render, shell, metaOf, usageOf, legacySave, cloud, profile = () => null, cache = () => null, openStorageTab = () => {}, outbox }) {
  let synced = null;       // книга, для которой дом уже подключён
  let savedRev = 0;        // правка, с которой дом совпадает
  let busy = false;
  let conflict = false;    // в проекте другая версия (§51.15.1): подпись шапки и кнопка «Разобраться»
  let told = false;        // баннер про автоотправку при конфликте — один раз за сеанс
  let lastCheck = 0;
  const ignored = new Set();   // «Оставить как есть»: об этих пропавших фото в этой сессии больше не спрашиваем
  const ids = () => ui.photos.map((p) => p.id);
  const banner = (kind, text, action = null) => { ui.banner = text ? { kind, text, ...(action ? { action } : {}) } : null; render(); };
  const dlg = () => (ui.dialog?.kind === 'home' ? ui.dialog : null);
  const pending = () => home.pending();

  /* ---------- загрузка фото из облака по требованию (ЛОГИКА §51.16) ---------- */
  let loadFor = null;          // книга, для которой идёт загрузка
  let renderTimer = 0;
  let cacheTold = false;       // «не хватило места для кеша» — один раз за сеанс
  const soon = () => { if (!renderTimer) renderTimer = setTimeout(() => { renderTimer = 0; render(); }, 200); };
  const cacheFail = () => {
    if (cacheTold) return;
    cacheTold = true;
    banner('warn', 'В браузере не хватило места для кеша: фото открываются, но при следующем открытии скачаются снова. Освободите место или уменьшите потолок кеша', { act: 'home-open-storage', label: 'Открыть хранилища' });
  };
  const keysOfBook = () => {
    const p = store.get().project;
    const of = (cells) => cells.map((c) => c.content?.photo).filter((x) => x != null);
    return { spreads: p.spreads.map((s) => of(s.grid.cells)), cover: Object.values(p.cover?.slots ?? {}).map((c) => c?.photo).filter((x) => x != null), cur: store.get().cur };
  };
  async function acceptPhoto(key, file) {
    if (loadFor !== persist.info().id) return { ok: false, code: 'broken' };
    const res = await lib.add([{ file, path: key.split('|').slice(0, -2).join('|') }], new Set(), () => {});
    if (res.added.length) {
      for (const m of res.added) { const n = home.nameOf(m.id); if (n) m.name = n; }
      ui.photos.push(...res.added);
      return { ok: true };
    }
    return res.counts?.dupes ? { ok: true } : { ok: false, code: res.counts?.big ? 'big' : 'broken' };
  }
  const loader = createLoader({
    fetchOne: (key) => cachedFetch({ cache: cache(), download: (k) => home.download(k), nameOf: (k) => home.fileNameOf(k), onCacheFail: cacheFail })(key),
    accept: acceptPhoto,
    onChange: (i) => { if (i.status === 'idle') return; if (i.status === 'run') return soon(); finishLoad(i); },   // idle — отмена: перерисовку делает тот, кто отменил
  });
  function finishLoad(i) {
    clearTimeout(renderTimer); renderTimer = 0;
    if (i.status === 'done') {
      if (!i.total) return render();
      const s = loadSummary(i, photosWord);
      if (s.text) { banner(s.kind, s.text); if (s.kind === 'ok') { const t = ui.banner; setTimeout(() => { if (ui.banner === t) { ui.banner = null; render(); } }, 6000); } }
      else render();
      return;
    }
    const r = loadReport(i);
    if (!r) return render();
    banner(r.kind, r.text, r.action === 'go' ? { act: 'home-load-go', label: 'Продолжить' } : r.action === 'connect' ? { act: 'home-connect', label: 'Подключить в настройках' } : null);
  }
  // Начать (или начать заново) загрузку недостающих фото открытого облачного проекта.
  function startLoad() {
    const keys = home.wanted();
    loadFor = persist.info().id;
    if (!keys.length) return loader.cancel();
    loader.start(loadOrder(keys, keysOfBook()));
  }
  // Что видит экран: null — загрузки нет; иначе { i, n, st } для полосы над списком фото и ячеек «Загружается…».
  const loading = () => { const i = loader.info(); return loader.active() && i.left ? { i: i.i, n: i.total, st: i.status } : null; };

  /* ---------- состояние для шапки ---------- */
  function dirty() { return persist.info().rev !== savedRev || pending() > 0; }
  const queued = () => outbox.get(persist.info().id);   // запись очереди открытого проекта (§51.17.1)
  // «Не отправлено в Яндекс.Диск «Зарайск» · нет сети»; остальные причины без названия (таблица §51.17.1)
  function queuedState(q) {
    const text = q.reason === 'net' ? `Не отправлено в Яндекс.Диск «${homeName()}» · ${reasonText(q.reason)}` : `Не отправлено · ${reasonText(q.reason)}`;
    return { id: 'queued', text, tip: 'save-state-cloud', action: q.reason === 'auth' ? { act: 'home-connect', label: 'Подключить', tip: 'storage-connect' } : { act: 'home-send', label: 'Отправить сейчас', tip: 'yd-send' } };
  }
  const clock = (t) => new Date(t).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  // null — у книги нет дома «Папка»: шапка показывает прежнее состояние.
  function state() {
    const i = home.info();
    if (!i.has) return null;
    const n = `«${i.name}»`;   // текст без разметки: шапка экранирует его сама (main.js, saveStateHtml)
    if (i.kind === 'yandex') {
      if (i.access === 'ask' && queued()?.reason === 'auth') return queuedState(queued());   // вход истёк при отправке: «Не отправлено · войдите снова»
      if (i.access === 'ask') return { id: 'access', text: 'Яндекс.Диск не подключён', tip: 'save-state-yd-off', action: { act: 'home-connect', label: 'Подключить', tip: 'storage-connect' } };
      if (i.access === 'offline') return { id: 'access', text: 'Яндекс.Диск недоступен', tip: 'save-state-yd-off', action: { act: 'home-regain', label: 'Повторить', tip: 'yd-retry' } };
      if (i.access === 'lost') return { id: 'lost', text: `Проект ${n} не найден в Яндекс.Диске`, tip: 'save-state-yd-off', action: recreateAct };
      if (conflict) return conflictState();
      if (busy) return { id: 'saving', text: 'Отправляется в Яндекс.Диск…', tip: 'save-state-yd' };
      if (queued()) return queuedState(queued());
      if (dirty()) return { id: 'dirty', text: `Не сохранено в Яндекс.Диск ${n}`, tip: 'save-state-yd-dirty' };
      return { id: 'ok', text: `Сохранено в Яндекс.Диск ${n}${i.savedAt ? ` · ${clock(i.savedAt)}` : ''}`, tip: 'save-state-yd' };
    }
    if (i.access === 'ask') return { id: 'access', text: `Нужен доступ к папке ${n}`, tip: 'save-state-access', action: { act: 'home-regain', label: 'Вернуть доступ', tip: 'return-access' } };
    if (i.access === 'lost') return { id: 'lost', text: `Папка ${n} не найдена`, tip: 'save-state-access' };
    if (conflict) return conflictState();
    if (busy) return { id: 'saving', text: 'Сохраняется…', tip: 'save-state-folder' };
    if (dirty()) return { id: 'dirty', text: `Не сохранено в папку ${n}`, tip: 'save-state-folder' };
    return { id: 'ok', text: `Сохранено в папку ${n}${i.savedAt ? ` · ${clock(i.savedAt)}` : ''}`, tip: 'save-state-folder' };
  }
  const homeName = () => home.info().name;
  const recreateAct = { act: 'home-recreate', label: 'Создать заново', tip: 'yd-recreate' };
  const resolveAct = { act: 'home-resolve', label: 'Разобраться', tip: 'yd-resolve' };
  const placeIn = () => (home.info().kind === 'yandex' ? 'в Яндекс.Диске' : 'в папке');
  const conflictState = () => ({ id: 'conflict', text: `${placeIn()[0].toUpperCase()}${placeIn().slice(1)} другая версия`, tip: 'save-state-yd-conflict', action: resolveAct });
  const isCloud = () => home.info().kind === 'yandex';
  // «в папку «Зарайск»» / «в Яндекс.Диск «Зарайск»»
  const whereText = () => (isCloud() ? `в Яндекс.Диск «${homeName()}»` : `в папку «${homeName()}»`);
  const connectAct = { act: 'home-connect', label: 'Подключить в настройках' };
  const fixAct = (code) => (code === 'lost' && isCloud() ? recreateAct : code === 'versions' ? { act: 'home-resolve', label: 'Повторить' } : code !== 'access' ? null : isCloud() ? (cloud.connected() ? { act: 'home-regain', label: 'Повторить' } : connectAct) : { act: 'home-regain', label: 'Вернуть доступ' });

  /* ---------- подключение дома книги ---------- */
  // Вызывается при каждой отрисовке: дешёвое сравнение номера книги; подключение идёт один раз на книгу.
  let lastCur = null;
  function sync() {
    if (ui.first) { synced = null; return; }   // вышли в «Все проекты»: при следующем открытии (и того же проекта) дом подключается заново, счётчик «сохранено» не тянется из прошлого раза
    const cur = store.get().cur;
    if (cur !== lastCur) { lastCur = cur; if (loader.active()) loader.raise(loadOrder(loader.pendingKeys(), keysOfBook())); }   // переход на разворот поднимает его фото (§51.16.2)
    const id = persist.info().id;
    if (synced === id) return;
    synced = id; conflict = false; told = false; loader.cancel();
    void (async () => {
      const r = await home.attach(id);
      if (id !== persist.info().id) return;
      savedRev = persist.info().rev;
      // §55.3, п. 3: книга из кеша новее проекта (закрыли вкладку с несохранённым) — отпечаток не совпадает, книга несохранённая
      if (r.has) markIfDiffers();
      attachedId = id;
      await outbox.ready();
      if (r.kind === 'yandex' && outbox.has(id)) await restoreQueued(id);
      if (id !== persist.info().id) return;
      if (r.access === 'ok') { await check({ opening: true }); void trySend('open'); }
      else if (r.kind === 'yandex' && r.access === 'ask') banner('warn', `Проект «${r.name}» лежит в Яндекс.Диске, а он не подключён: фото вернутся после подключения`, connectAct);
      else if (r.kind === 'yandex' && r.access === 'lost') banner('warn', `Проект «${r.name}» не найден в Яндекс.Диске`, recreateAct);
      else if (r.kind === 'yandex' && r.access === 'offline') banner('warn', 'Яндекс.Диск недоступен: фото вернутся, когда связь появится', { act: 'home-regain', label: 'Повторить' });
      else if (r.access === 'ask') banner('warn', `Папка проекта «${r.name}»: нужен доступ, чтобы вернуть фото`, { act: 'home-regain', label: 'Вернуть доступ' });
      else render();
      tryMove();
    })();
  }

  // Отпечаток книги не совпал с записанным в проекте — книга несохранённая (счётчик правок этого не знает).
  function markIfDiffers() {
    const mf = home.manifest();
    if (mf?.bookHash && hashText(serialize(store.get().project)) !== mf.bookHash) savedRev = -1;
  }

  async function regain() {
    if (isCloud() && !cloud.connected()) return cloud.openStorage(ui.dialog);
    const r = await home.regain();
    if (!r.ok && isCloud()) return banner('warn', r.message);
    if (!r.ok) return banner('warn', r.lost ? 'Папка проекта не найдена или это не проект. Укажите её заново в «Все проекты»' : 'Доступ не выдан. Фото вернутся, когда вы разрешите доступ');
    markIfDiffers();
    if (ui.banner?.action?.act === 'home-connect' || ui.banner?.action?.act === 'home-regain') ui.banner = null;   // «не подключён» / «нужен доступ» устарели
    await check({ opening: true });
  }

  /* ---------- сохранение ---------- */
  async function save({ silent = false } = {}) {
    if (busy) return;
    const id = persist.info().id;
    const was = outbox.has(id);
    busy = true; render();
    const rev0 = persist.info().rev;   // §55.3: «сохранено» — то, что ушло в запись, а не правки за время отправки
    const r = await home.save(store.get().project, ids(), {});
    busy = false;
    if (r.ok) {
      savedRev = rev0; conflict = false;
      await outbox.done(id);
      if (silent) return was ? recovered() : render();
      const parts = [];
      if (r.wrote.photos) parts.push(`${r.wrote.photos} ${word(r.wrote.photos, 'новое фото', 'новых фото', 'новых фото')}`);
      if (r.wrote.book) parts.push('книга');
      if (r.trashed) parts.push(`убрано в «_убрано»: ${r.trashed}`);
      const lost = r.lost ? `. Не хватает файлов: ${r.lost}. Верните доступ к папке с фото` : '';
      const big = r.big ? `. Слишком большие для хранилища, пропущены: ${r.big}` : '';
      if (r.replaced) return banner('ok', `Сохранено ${whereText()}: ваша версия заменила ${isCloud() ? 'облачную' : 'версию в папке'}, прежняя лежит в «_версии»`);
      return banner(r.lost || r.big ? 'warn' : 'ok', r.nothing ? `Уже сохранено ${whereText()}: ничего не изменилось` : `Сохранено ${whereText()}: ${parts.join(' и ') || 'список фото обновлён'}${lost}${big}`);
    }
    if (r.code === 'stopped') return render();
    if (r.code === 'conflict') return onConflict(silent);
    await queueFail(id, r, !silent);
    if (silent && (r.code === 'access' || r.code === 'net')) return render();
    return banner(r.code === 'space' ? 'bad' : 'warn', r.message, fixAct(r.code));
  }

  /* ---------- очередь отправки (ЛОГИКА §51.17.1) ---------- */
  // Правки ушли после сбоя: тихий баннер на 6 секунд.
  function recovered() {
    banner('ok', `Связь появилась: правки отправлены ${whereText()}`);
    const t = ui.banner;
    setTimeout(() => { if (ui.banner === t) { ui.banner = null; render(); } }, 6000);
  }
  // Фото, которых нет в облаке, копируются в кеш браузера и защищены от вытеснения, пока не уйдут. Нет кеша или места — «только в этой вкладке».
  async function stashPhotos(keys, prev) {
    const c = cache();
    if (!keys.length) return false;
    if (!c) return true;
    let tabOnly = false;
    const have = new Set(prev && !prev.tabOnly ? prev.photos : []);
    for (const k of keys) {
      if (have.has(k)) continue;
      try { const r = await c.put(k, lib.fileOf(k)); if (!r.ok) tabOnly = true; } catch { tabOnly = true; }
    }
    return tabOnly;
  }
  // Запись не вышла: если причина понятная (сеть, вход, сервер, место) — проект встаёт в очередь.
  async function queueFail(id, r, manual) {
    if (!isCloud()) return;
    let reason = reasonOf(r);
    if (r.code === 'access') { const a = home.info().access; reason = a === 'offline' ? 'net' : a === 'lost' ? null : 'auth'; }
    if (!reason) return;
    const keys = home.unsent(ids());
    const names = {};
    for (const k of keys) { const n = metaOf(k)?.name; if (n) names[k] = n; }
    const prev = outbox.get(id);
    await outbox.fail(id, { title: store.get().project.title, reason, photos: keys, names, tabOnly: false, manual });
    const tabOnly = await stashPhotos(keys, prev);
    if (tabOnly) await outbox.patch(id, { tabOnly: true });
    render();
  }
  // Открыли проект с очередью: фото, которые не успели уйти, возвращаются из кеша браузера.
  async function restoreQueued(id) {
    const q = outbox.get(id);
    const c = cache();
    if (!q?.photos.length) return;
    loadFor = id;
    let miss = 0;
    for (const key of q.photos) {
      if (lib.has(key)) continue;
      let f = null;
      try { f = c ? await c.get(key) : null; } catch { f = null; }
      if (!f) { miss++; continue; }
      const n = q.names?.[key] ?? String(key.split('|')[0]).split('/').pop();
      const res = await acceptPhoto(key, new File([f], n, { lastModified: Date.now() }));   // в кеше файл лежит под служебным именем: тип снимка определяется по имени
      if (res.ok) { const m = ui.photos.find((p) => p.id === key); if (m) m.name = n; } else miss++;
    }
    if (miss) banner('warn', `Не все неотправленные фото нашлись в кеше браузера: ${miss}. Добавьте их в проект заново`);
  }
  // Отправить то, что не ушло. trigger — core/outbox.js: manual | online | tab | timer | connect | open.
  async function trySend(trigger) {
    const id = persist.info().id;
    const rec = outbox.get(id);
    const manual = trigger === 'manual';
    if (!rec || !isCloud() || busy || persist.info().readOnly) return;
    if (!manual && (dlg() || conflict)) return;   // окно «дома» открыто (создание, конфликт, фото): не мешаем; остальные окна (настройки, обучение) отправке не помеха
    if (!shouldTry(rec, trigger)) return;
    if (conflict) return void openResolve();
    if (!cloud.connected()) return manual ? banner('warn', 'Яндекс.Диск не подключён: правки не отправлены', connectAct) : undefined;
    if (home.info().access === 'ask' || home.info().access === 'offline') {
      const g = await home.regain();
      if (!g.ok) return manual ? banner('warn', g.message, { act: 'home-regain', label: 'Повторить' }) : render();
      await check({ opening: true });
    }
    if (id !== persist.info().id) return;
    await outbox.touch(id);
    await persist.flush();
    await save({ silent: !manual });
  }

  // Кто-то записал в проект после нас (§51.15.1): по кнопке — окно; по таймеру — молча, подпись и один баннер.
  function onConflict(silent) {
    conflict = true;
    if (!silent) return void openResolve();
    if (told) return render();
    told = true;
    banner('warn', `В ${isCloud() ? 'Яндекс.Диске' : 'папке'} другая версия проекта: автоотправка остановлена`, resolveAct);
  }

  async function quickSave() {
    if (persist.info().readOnly) return banner('warn', 'Книга открыта только для чтения');
    await persist.flush();
    const i = home.info();
    if (i.has) {
      if (i.kind === 'yandex' && !cloud.connected()) return banner('warn', 'Яндекс.Диск не подключён: правки не отправлены', connectAct);
      if (i.access === 'ask' || i.access === 'offline') { const r = await home.regain(); if (!r.ok) return banner('warn', r.message, i.kind === 'yandex' ? { act: 'home-regain', label: 'Повторить' } : null); await check({ opening: true }); }
      return save();
    }
    if (!canHome() || persist.info().hasFile) return legacySave();
    return openNew();
  }

  // Выход в «Все проекты» (ЛОГИКА §51.11.3): быстрое сохранение без сообщений. { ok } | { ok:false, code, message, name }.
  // Выход из проекта: недокачанные фото больше не нужны, загрузка останавливается (§51.16.2, п. 5).
  async function exitSave() {
    const r = await exitSaveRun();
    if (r.ok) loader.cancel();
    return r;
  }
  async function exitSaveRun() {
    const i0 = home.info();
    if (persist.info().readOnly || !i0.has) return { ok: true };
    await persist.flush();
    const fail = (code, message) => ({ ok: false, code, message, name: home.info().name });
    if (home.info().access === 'ask') {
      if (!dirty()) return { ok: true };   // права нет, а правок нет: выходим без вопросов
      const g = await home.regain();
      if (!g.ok) return fail('access', isCloud() ? `Яндекс.Диск не подключён: правки не отправлены` : `Браузер потерял доступ к папке «${i0.name}»`);
    }
    if (!home.ok()) return fail('lost', `Папка «${i0.name}» не найдена`);
    busy = true; render();
    const rev0 = persist.info().rev;
    const r = await home.save(store.get().project, ids(), {});
    busy = false;
    if (r.ok) { savedRev = rev0; await outbox.done(persist.info().id); return { ok: true }; }
    if (r.code === 'conflict') { conflict = true; return fail('conflict', `В ${isCloud() ? 'Яндекс.Диске' : 'папке'} другая версия: правки не отправлены. Они сохранены в браузере`); }
    await queueFail(persist.info().id, r, true);
    return fail(r.code, r.code === 'access' && !isCloud() ? `Браузер потерял доступ к папке «${i0.name}»` : r.message);
  }

  // Очередь отправляется по правилам очереди (место и сервер после трёх повторов — только вручную).
  setInterval(() => {
    if (!home.ok() || busy || persist.info().readOnly) return;
    if (queued()) void trySend('timer');
  }, QUEUE_MS);
  // Автосохранение (§55.1): раз в N минут, молча; настройка меняется — таймер переставляется сразу. Кеш браузера от него не зависит (persist.js).
  let autoTimer = 0;
  function autoTick() {
    if (persist.info().readOnly || busy || ui.dialog) return;
    if (home.info().has) { if (home.ok() && !queued() && dirty()) void save({ silent: true }); return; }
    void persist.autoFile();   // прежний режим «файл без папки»: только если право на запись уже выдано
  }
  function rearmAuto() {
    clearInterval(autoTimer); autoTimer = 0;
    const s = ui.settings;
    if (s?.autoSave) autoTimer = setInterval(autoTick, s.autoSaveMin * 60000);
  }
  rearmAuto();
  window.addEventListener('online', () => { void trySend('online'); });
  window.addEventListener('beforeunload', (e) => {
    if (!home.info().has || persist.info().readOnly || !dirty()) return;
    e.preventDefault(); e.returnValue = '';
  });

  /* ---------- где хранить проект ---------- */
  function openNew(choice = 'folder') {
    const project = store.get().project;
    const plan = planHomeSave(ids(), emptyHome('x'), [], (id) => lib.has(id), metaOf);
    ui.dialog = { kind: 'home', mode: 'new', phase: 'form', choice, name: project.name ?? project.title ?? '', plan, err: null, stop: false, i: 0, n: 0 };
    render();
  }

  async function createGo() {
    const d = dlg();
    if (!d) return;
    if (d.choice === 'browser') { ui.dialog = null; return banner('info', 'Книга сохраняется в этом браузере. Очистка данных сайта её сотрёт: позже сохраните в папку'); }
    const toCloud = d.choice === 'yandex';
    let parent = null;
    if (toCloud) {
      if (!cloud.connected()) { d.err = { kind: 'warn', text: 'Яндекс.Диск не подключён. Подключите его в «Настройках»' }; return render(); }
      const room = roomText(d.plan.bytes, ui.cloud.total, ui.cloud.used);
      if (room) { d.err = { kind: 'bad', text: `${room}. Освободите место или выберите другое` }; return render(); }
    } else {
      try { parent = await window.showDirectoryPicker({ mode: 'readwrite', id: 'fotokniga-home' }); } catch (e) {
        if (e.name === 'AbortError') return;
        d.err = { kind: 'bad', text: 'Нет доступа к папке. Выберите другую или разрешите запись' }; return render();
      }
    }
    d.phase = 'run'; d.err = null; d.stop = false; d.i = 1; d.n = d.plan.copy.length; render();
    const rev0 = persist.info().rev;
    const r = await home.create(store.get().project, ids(), d.name || 'Книга', {
      id: persist.info().id, parent, kind: toCloud ? 'yandex' : 'folder', onProgress: (i, n) => { d.i = i; d.n = n; render(); }, stopped: () => d.stop,
    });
    if (ui.dialog !== d) return;
    if (r.ok) { savedRev = rev0; d.phase = 'done'; d.result = r; return render(); }
    d.phase = 'form';
    d.err = { kind: r.code === 'stopped' ? 'warn' : 'bad', text: r.code === 'stopped' ? 'Остановлено. Проект не создан' : toCloud ? `${r.message}. Проект не создан` : r.code === 'space' ? `Не хватило места: записано ${r.done ?? 0} из ${d.plan.copy.length} фото. Выберите другую папку или освободите место. Копия не создана` : r.message };
    render();
  }

  /* ---------- «Перенести проект…» (ЛОГИКА §51.18) ---------- */
  let attachedId = null;   // книга, чей дом уже подключён (sync)
  let moveWant = null;     // { id }: после открытия проекта из обзора Диска показать окно переноса
  let planKey = ''; let planVal = null;
  const movePlan = () => {   // что сейчас перенесётся: то, что на странице; пересчёт только при смене числа фото
    const key = `${persist.info().id}|${ui.photos.length}`;
    if (key !== planKey) { planKey = key; planVal = planHomeSave(ids(), emptyHome('x'), [], (id) => lib.has(id), metaOf); }
    return planVal;
  };
  // Сколько фото ещё не на странице и ждёт ли их загрузка. Загрузка кончилась, а фото нет — их нет в проекте (в итоге «нет файлов»).
  const moveWanted = () => {
    const n = home.wanted().length;
    const st = loader.info().status;
    return { n, waiting: n > 0 && st !== 'done', gone: n > 0 && st === 'done' ? n : 0 };
  };
  const moveBlockOf = (d) => {
    const i = home.info();
    const w = moveWanted();
    return moveBlock({ readOnly: persist.info().readOnly, conflict, dir: d.dir, access: i.access, kind: i.kind, name: i.name, connected: cloud.connected(), canDir: canHome(), wanted: w.waiting ? w.n : 0 });
  };

  function openMove() {
    if (ui.first) return;
    ui.saveMenu = false;
    if (persist.info().readOnly) return banner('warn', 'Книга открыта только для чтения');
    const i = home.info();
    if (!i.has) return openNew();
    const dir = moveDir(i.kind);
    ui.dialog = { kind: 'home', mode: 'move', phase: 'form', dir, from: { kind: i.kind, name: i.name }, name: i.name, err: null, stop: false, i: 0, n: 0 };
    planKey = '';
    if (home.wanted().length && !loader.active()) startLoad();
    render();
    if (dir === 'disk') void checkPub(ui.dialog);
  }
  // Открыт ли доступ по ссылке к прежней папке (§55.8): фоновое чтение; не вышло — pub остаётся null, окно не меняется.
  async function checkPub(d) {
    const y = cloud.client?.();
    const path = home.dir()?.path;
    if (!y || !path) return;
    const r = await y.publicUrl(path);
    if (!r.ok) return;
    d.pub = !!r.url;
    if (ui.dialog === d) render();
  }
  // Проект только что открыт из обзора Диска («Скачать на диск»): окно переноса откроется, когда дом подключён.
  function moveWhenReady() {
    const id = persist.info().id;
    if (!id || ui.first) return;   // проект не открылся: показывать окно переноса не для чего
    moveWant = { id };
    tryMove();
  }
  function tryMove() {
    if (!moveWant) return;
    const id = persist.info().id;
    if (id !== moveWant.id) { moveWant = null; return; }
    if (attachedId !== id) return;
    moveWant = null;
    moveFromDisk();
  }
  // «Скачать на диск» из обзора Диска: у проекта дом уже не в Яндекс.Диске (его переносили раньше) — окно переноса не нужно.
  function moveFromDisk() {
    const i = home.info();
    if (i.kind === 'yandex' && i.has) return openMove();
    banner('info', `Проект открыт ${i.has ? `из папки «${i.name}»` : 'из браузера'}: копия в Яндекс.Диске осталась от прежнего переноса и больше не обновляется`);
  }

  async function moveGo() {
    const d = dlg();
    if (!d || d.mode !== 'move' || d.phase !== 'form') return;
    if (moveBlockOf(d) || moveWanted().waiting) return;
    const plan = movePlan();
    const toCloud = d.dir === 'cloud';
    let parent = null;
    if (toCloud) {
      const room = roomText(plan.bytes, ui.cloud.total, ui.cloud.used);
      if (room) { d.err = { kind: 'bad', text: `${room}. Освободите место или выберите другое` }; return render(); }
    } else {
      try { parent = await window.showDirectoryPicker({ mode: 'readwrite', id: 'fotokniga-home' }); } catch (e) {
        if (e.name === 'AbortError') return;
        d.err = { kind: 'bad', text: 'Нет доступа к папке. Выберите другую или разрешите запись' }; return render();
      }
    }
    if (ui.dialog !== d || moveBlockOf(d)) return;   // пока выбирали папку, всё могло измениться
    const id = persist.info().id;
    const was = d.from.name;
    await persist.flush();
    d.phase = 'run'; d.err = null; d.stop = false; d.i = 1; d.n = plan.copy.length || 1; render();
    const rev0 = persist.info().rev;
    const r = await home.create(store.get().project, ids(), d.name.trim() || was, {
      id, parent, kind: toCloud ? 'yandex' : 'folder', onProgress: (i, n) => { d.i = i; d.n = n; render(); }, stopped: () => d.stop,
    });
    if (ui.dialog !== d) return;
    if (!r.ok) { d.phase = 'form'; d.err = moveFail(r, d.dir, plan.copy.length); return render(); }
    savedRev = rev0; conflict = false; told = false;
    if (!toCloud) { loader.cancel(); await outbox.done(id); }   // всё, что ждало отправки, уже в новом доме (§51.18.1, п. 6)
    d.phase = 'done'; d.result = moveDone({ r: { ...r, lost: (r.lost ?? 0) + moveWanted().gone }, dir: d.dir, title: store.get().project.title ?? r.folder, was });
    const pd = movePubDone(d.pub, d.dir, was);
    if (pd) d.result.warns.push(pd);
    render();
  }

  /* ---------- добавить фото из папки ---------- */
  async function addFromFolder() {
    let dir;
    try { dir = await window.showDirectoryPicker({ mode: 'read', id: 'fotokniga-add' }); } catch (e) {
      if (e.name === 'AbortError') return;
      return banner('bad', 'Не удалось открыть папку');
    }
    const d = { kind: 'home', mode: 'add', phase: 'scan', folder: dir.name, found: null, plan: null, err: null, stop: false, i: 0, n: 0 };
    ui.dialog = d; render();
    const all = await filesFromDirectory(dir);
    const items = [];
    for (const f of all) {
      if (f.path.includes(`/${'_убрано'}/`)) continue;
      items.push({ id: await keyOfFile(f.file, f.path), file: f.file, path: f.path, name: f.file.name, size: f.file.size });
    }
    if (ui.dialog !== d) return;
    d.found = items;
    d.plan = planAddFolder(items.filter((x) => /\.(jpe?g|png|webp|nef|heic|heif)$/i.test(x.name)), new Set(ids()));
    d.phase = 'form'; render();
  }

  async function addGo() {
    const d = dlg();
    if (!d || d.phase !== 'form' || !d.plan.fresh.length) return;
    d.phase = 'run'; d.stop = false; d.i = 1; d.n = d.plan.fresh.length; render();
    const known = new Set(ids());
    const res = await lib.add(d.plan.fresh.map((x) => ({ file: x.file, path: x.path })), known, (i, n) => { d.i = i; d.n = n; render(); });
    ui.photos.push(...res.added);
    const rev0 = persist.info().rev;
    const r = await home.save(store.get().project, ids(), { stopped: () => d.stop });
    if (ui.dialog !== d) return;
    d.phase = 'done'; d.res = res; d.save = r;
    if (r.ok) savedRev = rev0;
    render();
  }

  /* ---------- проверка папки проекта ---------- */
  // opening — первая проверка при открытии (подключает фото из папки); иначе ручная или по возврату на вкладку.
  async function check({ opening = false, manual = false } = {}) {
    if (!home.ok()) return;
    lastCheck = Date.now();
    const msgs = [];
    let restored = 0;
    if (opening && isCloud()) {
      startLoad();
    } else if (opening) {
      say('info', 'Подключаю фото из папки проекта…');
      const r = await home.restore((i, n) => { if (i % 5 === 0 || i === n) say('info', `Подключаю фото из папки проекта: ${i} из ${n}`); });
      if (r.added.length) { ui.photos.push(...r.added); restored = r.added.length; }
      if (r.missing) msgs.push(`Не удалось прочитать фото: ${r.missing}`);
    }
    if (manual && isCloud() && !loader.active() && home.wanted().length) startLoad();
    const s = await home.scan(ids());
    if (!s.ok) return render();
    let fresh = 0;
    if (s.fresh.length) {
      const { list, failed } = await home.readFresh(s.fresh);
      const res = await lib.add(list, new Set(ids()), () => {});
      ui.photos.push(...res.added);
      home.adopt(res.added);
      fresh = res.added.length;
      if (failed) msgs.push(`Не удалось прочитать новых файлов: ${failed}`);
    }
    const gone = s.gone.filter((id) => !ignored.has(id));
    if (gone.length) ui.dialog = { kind: 'home', mode: 'gone', ids: gone };
    const lead = [];
    if (restored) lead.push(`Из папки проекта подключено ${photosWord(restored)}`);
    if (fresh) lead.push(`В папке проекта новых фото: ${fresh}. Добавлены в список`);
    const text = [...lead, ...msgs].join('. ');
    if (text) return banner(msgs.length ? 'warn' : 'ok', text);
    if (manual && !gone.length) return banner('info', 'В папке проекта всё на месте: новых и пропавших фото нет');
    if (opening) { if (ui.banner?.kind === 'info') ui.banner = null; return render(); }
    render();
  }
  const say = (kind, text) => { ui.banner = { kind, text }; render(); };

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    void trySend('tab');
    if (!home.ok() || ui.dialog || busy || Date.now() - lastCheck < CHECK_GAP_MS) return;
    void check();
  });

  /* ---------- убрать фото ---------- */
  function removeAsk(id) {
    const p = metaOf(id);
    if (!p) return;
    ui.dialog = { kind: 'home', mode: 'rm', id, name: p.name, uses: usageOf(id), v: 'both' };
    render();
  }
  function removeGo() {
    const d = dlg();
    if (!d || d.uses) return;
    ui.photos = ui.photos.filter((p) => p.id !== d.id);
    home.markRemoved([d.id], d.v === 'both');
    ui.dialog = null;
    banner('info', d.v === 'both' ? `Фото ${d.name} убрано из проекта. Файл уйдёт в папку «_убрано» при ближайшем сохранении` : `Фото ${d.name} убрано из проекта. Файл остаётся в папке: при проверке он снова появится в списке`);
  }
  function goneGo(remove) {
    const d = dlg();
    if (!d) return;
    if (!remove) for (const id of d.ids) ignored.add(id);
    if (remove) {
      const free = d.ids.filter((id) => !usageOf(id));
      ui.photos = ui.photos.filter((p) => !free.includes(p.id));
      home.markRemoved(free, false);
    }
    ui.dialog = null; render();
  }

  /* ---------- конфликт версий (ЛОГИКА §51.15.1) ---------- */
  const when = (t) => {
    if (!t) return 'время неизвестно';
    const d = new Date(t); const n = new Date(); const y = new Date(n); y.setDate(n.getDate() - 1);
    const hm = clock(t);
    return d.toDateString() === n.toDateString() ? `сегодня в ${hm}` : d.toDateString() === y.toDateString() ? `вчера в ${hm}` : `${d.toLocaleDateString('ru-RU')} в ${hm}`;
  };
  const spreadsWord = (n) => `${n} ${word(n, 'разворот', 'разворота', 'разворотов')}`;

  async function openResolve() {
    if (home.info().access !== 'ok') return regain();
    const d = { kind: 'home', mode: 'conflict', phase: 'load', theirs: null, err: null };
    ui.dialog = d; render();
    const t = await home.fetchTheirs();
    if (ui.dialog !== d) return;
    if (!t.ok) { ui.dialog = null; return banner('warn', t.lost ? `Проект «${homeName()}» не найден ${isCloud() ? 'в Яндекс.Диске' : 'в папке'}` : t.message, t.lost && isCloud() ? recreateAct : null); }
    d.theirs = t; d.phase = 'form'; render();
  }
  async function mineGo() {
    const d = dlg();
    if (!d || d.phase !== 'form') return;
    d.phase = 'run'; d.what = 'Сохраняю прежнюю версию и записываю вашу…'; d.err = null; busy = true; render();
    const rev0 = persist.info().rev;
    const r = await home.save(store.get().project, ids(), { resolve: 'mine' });
    busy = false;
    if (ui.dialog !== d) return render();
    if (r.ok) { savedRev = rev0; conflict = false; ui.dialog = null; return banner('ok', r.replaced ? `Сохранено ${whereText()}: ваша версия заменила ${isCloud() ? 'облачную' : 'версию в папке'}, прежняя лежит в «_версии»` : `Сохранено ${whereText()}`); }
    if (r.code === 'conflict') return void openResolve();   // записали ещё раз, пока мы думали
    d.phase = 'form'; d.err = { kind: 'bad', text: r.message }; render();
  }
  async function takeGo() {
    const d = dlg();
    if (!d || d.phase !== 'form' || !d.theirs?.text) return;
    d.phase = 'run'; d.what = 'Сохраняю вашу версию в «_версии» и открываю версию из проекта…'; d.err = null; render();
    const fail = (text) => { d.phase = 'form'; d.err = { kind: 'bad', text }; render(); };
    const parsed = openText(d.theirs.text, profile);
    if (!parsed.ok) return fail(`Версия в проекте не открывается: ${parsed.message.replace(/^Книга не открылась: /, '')}`);
    const k = await home.keepMine(store.get().project);
    if (!k.ok) return fail(k.message);
    store.commit(parsed.project);
    home.rebase(d.theirs.m);
    await persist.flush();
    savedRev = persist.info().rev; conflict = false;
    ui.dialog = null; render();
    await check({ opening: true });
    banner('ok', `Открыта версия из ${isCloud() ? 'Яндекс.Диска' : 'папки'}. Ваша прежняя лежит в «_версии»`);
  }

  /* ---------- «Создать заново» (ЛОГИКА §51.15.2) ---------- */
  function openRecreate() {
    if (!cloud.connected()) return cloud.openStorage(ui.dialog);
    const plan = planHomeSave(ids(), emptyHome('x'), [], (id) => lib.has(id), metaOf);
    ui.dialog = { kind: 'home', mode: 'recreate', phase: 'form', plan, err: null, stop: false, i: 0, n: 0 };
    render();
  }
  async function recreateGo() {
    const d = dlg();
    if (!d || d.phase !== 'form') return;
    const room = roomText(d.plan.bytes, ui.cloud.total, ui.cloud.used);
    if (room) { d.err = { kind: 'bad', text: `${room}. Освободите место` }; return render(); }
    d.phase = 'run'; d.err = null; d.stop = false; d.i = 1; d.n = d.plan.copy.length; render();
    const name = homeName();
    const rev0 = persist.info().rev;
    const r = await home.create(store.get().project, ids(), name, { id: persist.info().id, kind: 'yandex', onProgress: (i, n) => { d.i = i; d.n = n; render(); }, stopped: () => d.stop });
    if (ui.dialog !== d) return;
    if (!r.ok) { d.phase = 'form'; d.err = { kind: r.code === 'stopped' ? 'warn' : 'bad', text: r.code === 'stopped' ? 'Остановлено. Проект не создан' : `${r.message}. Проект не создан` }; return render(); }
    savedRev = rev0; conflict = false; ui.dialog = null;
    const lead = `Проект «${r.folder}» создан заново в Яндекс.Диске: ${r.wrote.photos ? `книга и ${photosWord(r.wrote.photos)}` : 'только книга'}`;
    banner(r.lost || r.big ? 'warn' : 'ok', `${lead}${r.lost ? `. Не хватает файлов: ${r.lost}` : ''}${r.big ? `. Слишком большие для хранилища, пропущены: ${r.big}` : ''}`);
  }

  /* ---------- «Очистить _убрано» (ЛОГИКА §51.15.3) ---------- */
  async function openClean() {
    if (!home.ok()) return;
    const d = { kind: 'home', mode: 'clean', phase: 'load', c: null, rm: true, ver: false };
    ui.dialog = d; render();
    const c = await home.trashCount();
    if (ui.dialog !== d) return;
    d.c = c; d.rm = c.n > 0; d.ver = c.n === 0 && c.versions > 0; d.phase = 'form'; render();
  }
  const cleanCount = (d) => (d.rm ? d.c.n : 0) + (d.ver ? d.c.versions : 0);
  async function cleanGo() {
    const d = dlg();
    if (!d || d.phase !== 'form' || !cleanCount(d)) return;
    const bytes = d.rm ? d.c.bytes : 0;
    d.phase = 'run'; render();
    const r = await home.emptyTrash({ removed: d.rm, versions: d.ver });
    if (ui.dialog !== d) return;
    ui.dialog = null;
    if (r.ok) return banner('ok', `Очищено: убрано ${r.done} ${word(r.done, 'файл', 'файла', 'файлов')}${bytes ? ` (${mbText(bytes)})` : ''}`);
    banner('warn', `Убрано ${r.done} из ${r.total}. Остальные остались`, { act: 'home-clean', label: 'Повторить' });
  }

  /* ---------- разметка окон ---------- */
  const opt = (act, v, sel, icon, title, sub, off = false) => `<button class="btn choice" data-act="${act}" data-v="${v}" data-fid="home-${v}" aria-pressed="${sel}"${off ? ' aria-disabled="true"' : ''} style="align-items:flex-start;height:auto;padding:var(--s3)">${ic(icon)}<span style="display:flex;flex-direction:column;gap:2px;text-align:left"><b>${title}</b><span class="hint" style="white-space:normal">${sub}</span></span></button>`;
  const ban = (e) => (e ? `<div class="banner ${e.kind}">${ic('warn')}<span class="t">${esc(e.text)}</span></div>` : '');
  const kv = (rows) => `<dl class="kv">${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>`;
  const cancel = (t = 'Отмена') => `<button class="btn" data-act="dlg-cancel" data-fid="dlg-cancel2">${t}</button>`;
  const run = (title, d, what, stopAct) => shell(title, `<div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${d.n ? Math.round((100 * (d.i - 1)) / d.n) : 0}"><i style="width:${d.n ? Math.round((100 * (d.i - 1)) / d.n) : 0}%"></i></div><p style="margin:0" role="status">${what} ${d.i} из ${d.n}</p>`, `<button class="btn" data-act="${stopAct}" data-fid="home-stop">Остановить</button>`, true, false);

  function html(d) {
    if (d.mode === 'new') return newHtml(d);
    if (d.mode === 'move') return moveHtml(d);
    if (d.mode === 'add') return addHtml(d);
    if (d.mode === 'gone') return goneHtml(d);
    if (d.mode === 'rm') return rmHtml(d);
    if (d.mode === 'conflict') return conflictHtml(d);
    if (d.mode === 'recreate') return recreateHtml(d);
    if (d.mode === 'clean') return cleanHtml(d);
    return '';
  }

  const wait = (title, text, foot = '') => shell(title, `<div class="bar"><i style="width:100%;opacity:.4"></i></div><p style="margin:0" role="status">${esc(text)}</p>`, foot, true, false);

  function conflictHtml(d) {
    const cl = isCloud();
    const title = `Правки есть и здесь, и ${cl ? 'в облаке' : 'в папке'}`;
    if (d.phase === 'load') return shell(title, `<div class="bar"><i style="width:100%;opacity:.4"></i></div><p style="margin:0" role="status">Читаю версию ${cl ? 'в облаке' : 'в папке'}…</p>`, cancel(), true);
    if (d.phase === 'run') return wait(title, d.what);
    const t = d.theirs;
    const mine = store.get().project.spreads.length;
    const rows = [['Здесь', `несохранённые правки · ${spreadsWord(mine)}`], [cl ? 'В Яндекс.Диске' : 'В папке', `${when(t.savedAt)} · правка ${t.revision}${t.spreads != null ? ` · ${spreadsWord(t.spreads)}` : ''}`]];
    const unread = t.text == null ? `<div class="banner warn">${ic('warn')}<span class="t">Книгу ${cl ? 'в облаке' : 'в папке'} прочитать не удалось: число разворотов неизвестно</span></div>` : '';
    const body = `${ban(d.err)}${kv(rows)}${unread}<p class="hint" style="margin:0">Ничего не стирается: версия, которую вы не выберете, ляжет в папку «_версии» проекта</p>`;
    return shell(title, body, `${cancel()}<button class="btn${t.text == null ? ' disabled' : ''}" data-act="home-take" data-fid="home-take"${t.text == null ? ' aria-disabled="true"' : ''}>Взять из ${cl ? 'облака' : 'папки'}</button><button class="btn primary" data-act="home-mine" data-fid="dlg-ok" data-primary>Оставить здесь</button>`, true);
  }

  function recreateHtml(d) {
    if (d.phase === 'run') return run('Создаю проект заново…', d, 'Фото', 'home-stop');
    const n = d.plan.copy.length;
    const name = esc(homeName());
    const c = ui.cloud;
    const body = n
      ? `${ban(d.err)}<p style="margin:0">Папки «${name}» нет в Яндекс.Диске: её убрали или переименовали. Создам новую из книги и фото, открытых на этой странице.</p>${kv([['Фото на странице', `${n} (≈ ${esc(mbText(d.plan.bytes))})`], ...(c.total ? [['Свободно в Яндекс.Диске', esc(freeLine(c.total, c.used))]] : [])])}<p class="hint" style="margin:0">Если вернуть старую папку из Корзины Яндекс.Диска, она останется отдельным проектом</p>`
      : `${ban(d.err)}<p style="margin:0">Папки «${name}» нет в Яндекс.Диске.</p><div class="banner warn">${ic('warn')}<span class="t">Фото на странице нет, проект создастся только с книгой. Если папку убрали случайно, верните её из Корзины Яндекс.Диска</span></div>`;
    return shell('Создать проект заново?', body, `${cancel()}<button class="btn primary" data-act="home-recreate-go" data-fid="dlg-ok" data-primary>${n ? 'Создать' : 'Создать только с книгой'}</button>`, true);
  }

  function cleanHtml(d) {
    const title = 'Очистить служебные папки';
    if (d.phase === 'load') return wait(title, 'Считаю файлы…', cancel());
    if (d.phase === 'run') return wait(title, 'Очищаю…');
    const c = d.c;
    if (!c.n && !c.versions) return shell(title, `<div class="banner info">${ic('info')}<span class="t">В «_убрано» пусто: чистить нечего</span></div>`, `<button class="btn primary" data-act="dlg-cancel" data-fid="dlg-ok" data-primary>Понятно</button>`, true);
    const cl = isCloud();
    const row = (act, name, sub, on) => `<li><label class="check" style="width:100%"><input type="checkbox" data-act="${act}" data-fid="${act}"${on ? ' checked' : ''}> <span style="flex:1"><b>${name}</b><br><small class="hint">${sub}</small></span></label></li>`;
    const files = (n) => `${n} ${word(n, 'файл', 'файла', 'файлов')}`;
    const intro = c.n ? `<p style="margin:0">В photos/_убрано ${files(c.n)} (${esc(mbText(c.bytes))}). ${cl ? 'Они уйдут в корзину Яндекс.Диска, оттуда их можно вернуть.' : 'Они удалятся насовсем, вернуть будет нельзя.'}</p>` : '';
    const rows = `${c.n ? row('home-clean-rm', '_убрано', `${files(c.n)} · ${esc(mbText(c.bytes))}`, d.rm) : ''}${c.versions ? row('home-clean-ver', '_версии', `${c.versions} ${word(c.versions, 'копия', 'копии', 'копий')} книги`, d.ver) : ''}`;
    const k = cleanCount(d);
    return shell(title, `${intro}<ul class="list" style="gap:var(--s2)">${rows}</ul>`, `${cancel()}<button class="btn danger${k ? '' : ' disabled'}" data-act="home-clean-go" data-fid="dlg-ok"${k ? ' data-primary' : ' aria-disabled="true"'}>${cl ? 'Убрать' : 'Удалить'} ${files(k)}${cl ? ' в корзину' : ''}</button>`, true);
  }

  // Подпись пункта «В Яндекс.Диске»: подключён — сколько уйдёт и сколько свободно; нет — как подключить.
  function yandexSub(d) {
    if (!cloud.connected()) return 'Проект целиком в облаке, открывается с любого компьютера. Сначала подключите Диск в «Настройках»';
    const c = ui.cloud;
    const free = c.total ? `. Свободно ${esc(freeLine(c.total, c.used))}` : '';
    return `Всё хранится в облаке: ${photosWord(d.plan.copy.length)}, ≈ ${esc(mbText(d.plan.bytes))}${free}`;
  }

  function newHtml(d) {
    const cl = d.choice === 'yandex';
    if (d.phase === 'run') return run(cl ? 'Отправляю фото в Яндекс.Диск…' : 'Копирую фото…', d, 'Фото', 'home-stop');
    if (d.phase === 'done') {
      const r = d.result;
      const big = r.big ? `<div class="banner warn">${ic('warn')}<span class="t">Слишком большие для хранилища, пропущены: ${r.big}</span></div>` : '';
      return shell('Проект создан', `<div class="banner ok">${ic('check')}<span class="t">${cl ? `Проект «${esc(r.folder)}» лежит в Яндекс.Диске` : `Папка «${esc(r.folder)}» готова`}: данные и ${photosWord(r.wrote.photos)}</span></div>${big}<p class="hint" style="margin:0">Теперь «Сохранить» пишет ${cl ? 'в Яндекс.Диск' : 'в эту папку'} и отправляет только новое</p>`, `<button class="btn primary" data-act="dlg-cancel" data-fid="dlg-ok" data-primary>Продолжить</button>`, true);
    }
    const n = d.plan.copy.length;
    const yd = d.choice === 'yandex';
    const body = `${ban(d.err)}${opt('home-choice', 'folder', d.choice === 'folder', 'folder', 'В папке на диске <span class="badge ok txt">Рекомендуется</span>', `Фото копируются в папку проекта: ${photosWord(n)}, ≈ ${esc(mbText(d.plan.bytes))}. Свободное место на диске браузер не сообщает: если не хватит, скажем при копировании`)}${opt('home-choice', 'yandex', d.choice === 'yandex', 'cloud', 'В Яндекс.Диске', yandexSub(d))}${opt('home-choice', 'browser', d.choice === 'browser', 'browser', 'Только в браузере', 'Как раньше. Очистка данных сайта сотрёт проект')}${yd && !cloud.connected() ? `<div class="banner warn" style="flex-wrap:wrap">${ic('warn')}<span class="t" style="flex:1 1 160px">Яндекс.Диск не подключён</span><button class="btn" data-act="home-connect" data-fid="home-connect">Подключить в настройках</button></div>` : ''}${d.choice !== 'browser' ? `<div class="field"><label for="home-name">Имя проекта и папки</label><input class="inp" id="home-name" data-home-name value="${esc(d.name)}" maxlength="80"><span class="hint">${yd ? 'В папке приложения на Яндекс.Диске появится папка с этим именем' : 'Внутри выбранной папки появится подпапка с этим именем'}</span></div>${yd ? '' : `<div class="banner info">${ic('info')}<span class="t">${esc(DRIVE_TIP)}</span></div>`}` : ''}`;
    const off = yd && !cloud.connected();
    return shell('Где хранить проект?', body, `${cancel()}<button class="btn primary${off ? ' disabled' : ''}" data-act="home-go" data-fid="dlg-ok"${off ? ' aria-disabled="true"' : ' data-primary'}>${yd ? 'Создать в Яндекс.Диске' : d.choice === 'folder' ? 'Выбрать папку и создать' : 'Создать'}</button>`, true);
  }

  /* ---------- окно «Перенести проект» ---------- */
  function moveHtml(d) {
    const title = 'Перенести проект';
    if (d.phase === 'run') return run(moveRunTitle, d, `${moveRunText(d.dir)}:`, 'home-stop');
    if (d.phase === 'done') {
      const o = d.result;
      return shell('Проект перенесён', `<div class="banner ok">${ic('check')}<span class="t">${esc(o.lead)}</span></div>${o.warns.map((w) => `<div class="banner warn">${ic('warn')}<span class="t">${esc(w)}</span></div>`).join('')}<div class="banner info">${ic('info')}<span class="t">${esc(o.keep)}</span></div>`, `<button class="btn primary" data-act="dlg-cancel" data-fid="dlg-ok" data-primary>Продолжить</button>`, true);
    }
    const blk = moveBlockOf(d);
    const actBtn = (a) => (a ? `<button class="btn" data-act="${a.act}" data-fid="${a.act}">${a.label}</button>` : '');
    const blockBan = (b) => `<div class="banner warn" style="flex-wrap:wrap">${ic('warn')}<span class="t" style="flex:1 1 160px">${esc(b.text)}</span>${actBtn(b.action)}</div>`;
    if (blk && (blk.code === 'conflict' || blk.code === 'readonly')) return shell(title, blockBan(blk), `<button class="btn primary" data-act="dlg-cancel" data-fid="dlg-ok" data-primary>Понятно</button>`, true);
    const cl = d.dir === 'cloud';
    const plan = movePlan();
    const w = moveWanted();
    const n = plan.copy.length;
    const lostN = plan.lost.length + w.gone;
    const li = loader.info();
    const rep = w.waiting ? loadReport(li) : null;
    const pc = li.total ? Math.round((100 * li.i) / li.total) : 0;
    const wait = w.waiting
      ? (rep ? `<div class="banner ${rep.kind}" style="flex-wrap:wrap">${ic('warn')}<span class="t" style="flex:1 1 160px">${esc(rep.text)}</span>${rep.action === 'go' ? `<button class="btn" data-act="home-load-go" data-fid="home-load-go">Продолжить загрузку</button>` : rep.action === 'connect' ? `<button class="btn" data-act="home-connect" data-fid="home-connect">Подключить в настройках</button>` : ''}</div>`
        : `<div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pc}"><i style="width:${pc}%"></i></div><p style="margin:0" role="status">Догружаю фото: ${li.i} из ${li.total}</p>`)
      : '';
    const rows = kv([['Сейчас', cl ? `Папка «${esc(d.from.name)}»` : `Яндекс.Диск «${esc(d.from.name)}»`], ['Куда', cl ? 'Яндекс.Диск (папка приложения)' : 'Папка на диске: выберите при переносе'], ['Что перенесётся', `Данные и ${photosWord(n)} (≈ ${esc(mbText(plan.bytes))})`]]);
    const lost = lostN ? `<div class="banner warn">${ic('warn')}<span class="t">${esc(moveLostText(lostN))}</span></div>` : '';
    const field = `<div class="field"><label for="move-name">Имя проекта и папки</label><input class="inp" id="move-name" data-move-name value="${esc(d.name)}" maxlength="80" autocomplete="off"><span class="hint">${cl ? 'В папке приложения на Яндекс.Диске появится папка с этим именем' : 'Внутри выбранной папки появится подпапка с этим именем'}</span></div>`;
    const tipBan = cl ? '' : `<div class="banner info">${ic('info')}<span class="t">${esc(DRIVE_TIP)}</span></div>`;
    const keep = `<div class="banner info">${ic('info')}<span class="t">Прежняя копия останется где была и перестанет обновляться. Мы её не удаляем</span></div>`;
    const off = !!blk || w.waiting;
    const pubT = movePubForm(d.pub, d.dir);
    const pubBan = pubT ? `<div class="banner warn">${ic('warn')}<span class="t">${esc(pubT)}</span></div>` : '';
    const body = `${ban(d.err)}${blk ? blockBan(blk) : ''}${wait}${rows}${lost}${pubBan}${field}${tipBan}${keep}`;
    return shell(title, body, `${cancel()}<button class="btn primary${off ? ' disabled' : ''}" data-act="home-move-go" data-fid="dlg-ok"${off ? ' aria-disabled="true"' : ' data-primary'}>${cl ? 'Перенести в Яндекс.Диск' : `${ic('folder')}Выбрать папку и перенести`}</button>`, true);
  }

  function addHtml(d) {
    if (d.phase === 'scan') return shell('Добавить фото из папки', `<div class="bar"><i style="width:100%;opacity:.4"></i></div><p style="margin:0" role="status">Читаю папку «${esc(d.folder)}»…</p>`, cancel(), true);
    if (d.phase === 'run') return run('Добавляю фото…', d, 'Фото', 'home-stop');
    if (d.phase === 'done') {
      const c = d.res.counts;
      const ok = d.save?.ok;
      const body = ok
        ? `<div class="banner ok">${ic('check')}<span class="t">Добавлено ${photosWord(c.added)}${d.plan.had + d.plan.twins ? `. Пропущено: ${d.plan.had} уже были, ${d.plan.twins} повторов` : ''}</span></div><p class="hint" style="margin:0">Они лежат в папке проекта; «Сохранить» ничего лишнего не перепишет</p>`
        : `<div class="banner ${d.save?.code === 'space' ? 'bad' : 'warn'}">${ic('warn')}<span class="t">${esc(d.save?.message ?? 'Не удалось записать в папку проекта')}. Фото добавлены в список; когда освободите место, нажмите «Сохранить»</span></div>`;
      return shell(ok ? 'Фото добавлены' : 'Фото добавлены в список', body, `<button class="btn primary" data-act="dlg-cancel" data-fid="dlg-ok" data-primary>Готово</button>`, true);
    }
    const p = d.plan;
    if (!p.fresh.length) return shell('Добавить фото из папки', `<div class="banner info">${ic('info')}<span class="t">${p.found ? `Новых фото нет: все ${p.found} уже есть в проекте` : 'В этой папке нет фото, которые можно добавить'}</span></div>`, `<button class="btn primary" data-act="dlg-cancel" data-fid="dlg-ok" data-primary>Понятно</button>`, true);
    return shell('Добавить фото из папки', `${kv([['Папка', esc(d.folder)], ['Найдено', String(p.found)], ['Новых', `<b>${p.fresh.length}</b>`], ['Уже в проекте', `${p.had}${p.had ? ' · пропускаем' : ''}`], ['Повторы по содержимому', `${p.twins}${p.twins ? ' · пропускаем' : ''}`], ['Скопируется', `≈ ${esc(mbText(p.bytes))}`]])}<p class="hint" style="margin:0">Фото попадут в список. В развороты они не ставятся</p>`, `${cancel()}<button class="btn primary" data-act="home-add-go" data-fid="dlg-ok" data-primary>Добавить ${p.fresh.length}</button>`, true);
  }

  function goneHtml(d) {
    const rows = d.ids.map((id) => { const n = usageOf(id); return `<li><b>${esc(home.nameOf(id) ?? id.split('|')[0])}</b><br><small class="hint">${n ? `Стоит в ${n} ${word(n, 'месте', 'местах', 'местах')}` : 'В разворотах не стоит'}</small></li>`; }).join('');
    const free = d.ids.filter((id) => !usageOf(id)).length;
    return shell('Фото пропали из папки', `<p style="margin:0">Из папки проекта пропали ${photosWord(d.ids.length)}. Книга не менялась.</p><ul class="list" style="gap:var(--s2)">${rows}</ul>${free < d.ids.length ? '<p class="hint" style="margin:0">Фото, стоящие в разворотах, остаются в проекте: верните файл в папку или очистите ячейки</p>' : ''}`,
      `<button class="btn" data-act="home-gone-keep" data-fid="dlg-cancel2">Оставить как есть</button><button class="btn primary" data-act="home-gone-remove" data-fid="dlg-ok" data-primary${free ? '' : ' aria-disabled="true"'}>Убрать из проекта${free ? ` (${free})` : ''}</button>`, true);
  }

  function rmHtml(d) {
    if (d.uses) return shell('Убрать фото', `<div class="banner warn">${ic('warn')}<span class="t">Фото ${esc(d.name)} стоит в ${d.uses} ${word(d.uses, 'месте', 'местах', 'местах')}. Сначала очистите эти ячейки: кнопка «Найти на развороте» на карточке фото покажет, где оно стоит</span></div>`, `<button class="btn primary" data-act="dlg-cancel" data-fid="dlg-ok" data-primary>Понятно</button>`, true);
    return shell('Убрать фото', `<p style="margin:0">Фото ${esc(d.name)} уйдёт из проекта.</p><div class="field">${opt('home-rm-v', 'both', d.v === 'both', 'trash', 'Из проекта и из папки', 'Файл уйдёт в папку «_убрано» при ближайшем сохранении. Вернуть можно вручную')}${opt('home-rm-v', 'proj', d.v === 'proj', 'folder', 'Только из проекта', 'Файл останется в папке и при проверке снова появится в списке')}</div>`, `${cancel()}<button class="btn danger" data-act="home-rm-go" data-fid="dlg-ok" data-primary>Убрать</button>`, true);
  }

  // Действия окон и кнопок; true — обработано.
  function act(name, d) {
    switch (name) {
      case 'home-regain': void regain(); return true;
      case 'home-send': void trySend('manual'); return true;
      case 'home-connect': cloud.openStorage(ui.dialog); return true;
      case 'home-check': void check({ manual: true }); return true;
      case 'home-load-stop': loader.stop(); return true;
      case 'home-load-go': loader.resume(); render(); return true;
      case 'home-open-storage': openStorageTab(); return true;
      case 'home-go': void createGo(); return true;
      case 'home-move': openMove(); return true;
      case 'home-move-go': void moveGo(); return true;
      case 'home-stop': if (dlg()) dlg().stop = true; return true;
      case 'home-choice': if (dlg()) { dlg().choice = d.v; render(); } return true;
      case 'home-add-go': void addGo(); return true;
      case 'home-rm': removeAsk(d.pid); return true;
      case 'home-rm-v': if (dlg()) { dlg().v = d.v; render(); } return true;
      case 'home-rm-go': removeGo(); return true;
      case 'home-gone-keep': goneGo(false); return true;
      case 'home-gone-remove': goneGo(true); return true;
      case 'home-resolve': void openResolve(); return true;
      case 'home-mine': void mineGo(); return true;
      case 'home-take': void takeGo(); return true;
      case 'home-recreate': openRecreate(); return true;
      case 'home-recreate-go': void recreateGo(); return true;
      case 'home-clean': void openClean(); return true;
      case 'home-clean-rm': if (dlg()?.mode === 'clean') { dlg().rm = !dlg().rm; render(); } return true;
      case 'home-clean-ver': if (dlg()?.mode === 'clean') { dlg().ver = !dlg().ver; render(); } return true;
      case 'home-clean-go': void cleanGo(); return true;
      default: return false;
    }
  }
  // Диск подключили: дом проекта в облаке, ждавший входа, перечитывается и возвращает фото.
  async function afterConnect() {
    const i = home.info();
    if (i.kind === 'yandex' && (i.access === 'ask' || i.access === 'offline')) await regain();
    else if (loader.info().status === 'auth') { ui.banner = null; loader.resume(); render(); }
    void trySend('connect');
  }
  const input = (el) => { if ((el.matches('[data-home-name]') || el.matches('[data-move-name]')) && dlg()) { dlg().name = el.value; return true; } return false; };

  // «Поделиться» (§55.4): перед открытием доступа записать несохранённое; { ok } | { ok: false, reason }.
  async function saveForShare() {
    await persist.flush();
    await save({ silent: true });
    const h = state();
    return h?.id === 'ok' ? { ok: true } : { ok: false, reason: h?.text ?? '' };
  }
  return { saveForShare, dirPath: () => home.dir()?.path ?? '', rearmAuto, kind: () => home.info().kind, queueSend: () => trySend('manual'), queueOpen: () => persist.info().id, loading, pendingPhoto: (id) => loader.pending(id), loaderInfo: loader.info, afterConnect, openClean, sync, state, quickSave, exitSave, openNew, openMove, moveFromDisk, moveWhenReady, addFromFolder, check, act, input, html, regain, active: () => home.ok(), has: () => home.info().has };
}
