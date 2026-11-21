// Экран приложения: разворот и обложка на холсте, лента фото, лента разворотов, панель с вкладками, проверки.
// Разметка и классы — из design/components.css; тексты подсказок — design/tips.js; значки — design/icons.js.

import { focusFrame } from '../core/focus.js';
import { canDevelop, devOf, setPhotoDev, devMessage } from '../core/rawdev.js';
import { cancelDevelop } from './rawdev.js';
import { setPhotoColor, colorOf, addSpread, removeSpread, duplicateSpread, planSpreadCount, changeLayer, moveSpread, profileDrift, applyProfileUpdate } from '../core/project.js';
import { planFormatChange, applyFormatChange, formatAvailability } from '../core/reformat.js';
import { spreadRange, workArea, profileFor, retarget, formatList, spreadAspect, coverSize, DEFAULT_FORMAT } from '../core/profile.js';
import { spreadLayout, cropWindow } from '../core/layout.js';
import { coverLayout, setReadyCover, setCoverTemplate, setCoverBg, setCoverPlate, setCoverText, placeCoverPhoto, clearCoverSlot, roleName } from '../core/cover.js';
import { setSpacingAll, fillGridAll, setGridModeAll, chooseLayoutAll, chooseMyLayoutAll } from '../core/edit.js';
import {
  placePhoto, clearCellAt, chooseLayout, setSpacing, movePhotoAt, usage, editContent, setSpreadBg, setBookBg, setTitle, setName,
  addSpreadText, updateSpreadText, removeSpreadText, setAwareFold, addTextAt, applyFontPair,
  fillGrid, mergeCellsAt, moveBorderAt, removeCellAt, chooseMyLayout, setGridMode,
} from '../core/edit.js';
import { readLayouts, writeLayouts, addLayout, removeLayout, restoreLayout, nextName, newLayoutId, spreadOnly as shapeSpreadOnly, NAME_MAX } from '../core/layouts.js';
import { FONTS, PT_MM } from '../core/text.js';
import { formatShot, captionColor } from '../core/exif.js';
import { rotateContent, cropContent, fitContent, tiltContent } from '../core/content.js';
import { normTilt } from '../core/tilt.js';
import { findCell, crossingCells } from '../core/grid.js';
import { sortPhotos } from '../core/photos.js';
import { seriesOf, similarOrder, similarNote } from '../core/similar.js';
import { isHelpKey } from './keys.js';
import { planBuild, runBuild, DENSITY, DENSITY_KEYS } from '../core/autobuild.js';
import { nextLayout, relayoutState, emptyCells, fillEmpty, placesOf, nextPlace } from '../core/relayout.js';
import { runChecks, summarize, LEVELS, crossesFold } from '../core/checks.js';
import { applyColor, histogram, autoValues, STYLES, matchStyle, isNeutral } from '../core/color.js';
import { fromSlider, COLOR_TOOLS, fmt as colorFmt } from './colorpanel.js';
import { readPresets, writePresets, addPreset, removePreset, restorePreset, matchPreset, nextPresetName, newPresetId, presetSummary, presetValues, KEEP_KEYS } from '../core/presets.js';
import { readSettings, writeSettings, dpiThresholds } from '../core/settings.js';
import { WHO, OPEN_TEXT, stateOfCode, isCloudShare, stateOfUrl, saveFailText } from '../core/sharecloud.js';
import { qualityLevel } from '../core/quality.js';
import { shareFromHist } from '../core/darkness.js';
import { createSettings } from './settings.js';
import { createCloud } from './cloud.js';
import { createHome } from './home.js';
import { createHomeSwitch } from './homeswitch.js';
import { createBrowserCache } from './photocache.js';
import { createOutbox } from '../core/outbox.js';
import { capBytes, readCapGb } from '../core/photocache.js';
import { createYdFs } from '../core/ydfs.js';
import { yhomeKey, projectsUsed } from '../core/storages.js';
import { createHomeUi } from './homedlg.js';
import { createYdBrowse } from './ydbrowse.js';
import { createSaveUi } from './savedlg.js';
import { createProjects } from './projects.js';
import { moveIndex } from '../core/listnav.js';
import { createStore } from './store.js';
import { morph } from './morph.js';
import { drawSpread, sizeCanvas } from './render.js';
import { createLibrary, darkOf, filesFromDrop, filesFromDirectory } from './photos.js';
import { createFonts, fitBlock } from './textdraw.js';
import { leftPanelHtml, rightPanelHtml, ltabsHtml, layoutCards, snapsAcc } from './panels.js';
import { esc, ic, tip, tipText, btn, pct, plural, lblh, seg } from './html.js';
import { createIdb } from './idb.js';
import { createPersist, fsSupported, FILE_TYPES } from './persist.js';
import { createExporter } from './exporter.js';
import { createExport } from './exportdlg.js';
import { createPrint } from './printdlg.js';
import { createTrial } from './trialprint.js';
import { openViewer } from './viewer.js';
import { toLink, whenText, FILE_EXT, openText } from '../core/savefile.js';
import { LIMITS as SNAP, reasonName, compare as snapCompare, missingPhotos, autoFailText, metaLine as snapMeta } from '../core/snapshots.js';
import { createSnaps } from './snaps.js';
import { planPackage, packageFolderName, parseBookHash, mbText, MSG as PKG_MSG, MANIFEST, readManifest } from '../core/package.js';
import { canWriteDir, writePackage, openPackageDir, openPackageHttp, openPackageYd, loadPackage } from './share.js';
import { createYandexPublic } from '../core/yandex.js';
import { openHelp, HELP_MSG, topicForDialog, DRAWER_TOPICS, helpAskText } from '../core/help.js';
import { parseYdLink, parseYdHash, ydAppLink, YD_MSG, sizeText } from '../core/ydpublic.js';
import { createReorder } from './reorder.js';
import { createTour } from './tour.js';
import { createWhatsNew, newsHtml } from './whatsnew.js';
import * as pane from './panesize.js';
import * as screen from '../core/screen.js';
import { shouldAsk, writeTour } from '../core/tour.js';
import { newBookDefaults, checkNewBook, buildNewBook, layerFor } from '../core/newbook.js';
import { buildSample } from '../core/sample.js';

const TP = window.TIPS;
const QCLS = { good: 'good', medium: 'mid', poor: 'low', blurry: 'low' };
const QTIP = { good: 'q-good', medium: 'q-mid', poor: 'q-low', blurry: 'q-blur' };
const COVER = -1;   // номер «страницы» обложки в ленте
const SAVE_TIP = { ok: 'save-state', saving: 'save-state', ro: 'save-state', nofile: 'save-state-file', fail: 'save-state-err' };

async function boot() {
  const catalog = await (await fetch('../profile/formats.json')).json();
  const resolve = (format) => profileFor(catalog, format);   // профиль формата либо null
  const profile = resolve(DEFAULT_FORMAT);   // живой профиль: при открытии книги другого формата содержимое заменяется на месте
  const store = createStore(buildSample(resolve(DEFAULT_FORMAT)));   // рабочая заготовка до выбора книги; на «Первом запуске» её не видно и не сохраняют
  const syncProfile = (s) => { if (profile.format !== s.project.format) retarget(profile, resolve(s.project.format)); };
  store.subscribe(syncProfile);   // первым: все остальные подписчики видят уже нужный профиль
  const lib = createLibrary();
  const ui = {
    first: false, photos: [], sort: 'date', free: false, guides: true, banner: null, narrowOk: false, drag: null, drawer: null, swapFrom: null, focusFid: null,
    ltab: 'photo', dev: { busy: null, msg: null }, crop: false, dialog: null, booted: false, tourAsked: false, fontsV: 0, snaps: { for: null, list: [], loaded: false, ask: null, edit: null, msg: null }, scope: 'all', reach: { layout: 'this', bg: 'this', spacing: 'this' }, gp: { rows: 2, cols: 2 }, cgp: { rows: 1, cols: 2 }, editText: null,
    open: { layout: true, spacing: true, bg: true, checksrp: false, 'cover-tpl': true, 'cover-bg': true, grid: true, cellgrid: true, pairs: true, fine: false, frame: true, color: true, snap: true },
    colorHide: null, colorHideAt: '', colorErr: null, colorHist: null, colorTab: 'light',
  };
  const root = document.getElementById('app');
  const colors = () => ({ placeholder: getComputedStyle(document.documentElement).getPropertyValue('--surface-2').trim() || '#E0E0E0' });
  // Класс экрана (ЛОГИКА §60): по эффективной ширине окна с учётом «Размер интерфейса»; граница «правка ограничена» NARROW прежняя.
  const lsUi = (() => { try { return window.localStorage; } catch { return null; } })();
  let uiPref = lsUi ? screen.load(lsUi) : screen.sanitize(null);
  const zoomOk = (() => { try { return !!window.CSS?.supports?.('zoom', '2'); } catch { return false; } })();
  const sc = () => screen.screenOf(window.innerWidth, window.innerHeight, zoomOk ? uiPref.size : 'auto');
  const isNarrow = () => sc().narrow;
  const saveUiPref = () => { if (lsUi) screen.save(lsUi, uiPref); };
  let noProps = false, onlyOn = false;
  const pmin = () => uiPref.propsMin && screen.canFoldProps(sc());   // правая панель свёрнута кнопкой
  const foldPropsBtn = () => (screen.canFoldProps(sc()) ? btn('panel', 'hide-panel', { id: 'hide-panel' }) : '');
  // «Только холст» (клавиша F) и «Показать панель»: плавающие кнопки вместо панелей
  const floatsHtml = () => (onlyOn ? `<div class="float only-back"><button class="btn" data-act="only-off" data-fid="only-off"${tip('only-off')}>${ic('panel')}Вернуть панели <kbd>F</kbd></button></div>` : pmin() && !onlyOn ? `<div class="float only-back"><button class="btn" data-act="show-panel" data-fid="show-panel"${tip('show-panel')}>${ic('panel')}Показать панель</button></div>` : '');
  const rootK = () => (zoomOk ? sc().k : 1);
  // Масштаб интерфейса: CSS zoom на корне, размеры корня пересчитаны, чтобы он по-прежнему занимал окно целиком.
  function applyScale() {
    const x = sc();
    const on = zoomOk && x.k !== 1;
    root.style.zoom = on ? String(x.k) : '';
    root.style.width = on ? `${window.innerWidth / x.k}px` : '';
    root.style.height = on ? `${window.innerHeight / x.k}px` : '';
  }

  /* ---------- размеры блоков экрана (ЛОГИКА §38.1): тянем за край, размер в localStorage, на узком экране не применяется ---------- */
  const ls = (() => { try { return window.localStorage; } catch { return null; } })();
  let paneSaved = pane.load(ls);
  const paneNow = () => pane.effective(paneSaved, sc().w);
  const PANE_VAR = { panel: '--panel-w', props: '--props-w', film: '--film-h' };
  const PANE_LABEL = { panel: 'Ширина левой панели', props: 'Ширина правой панели', film: 'Высота ленты разворотов' };
  const paneOn = () => !isNarrow() && !ui.first && !ui.preview;
  function paneApply() {
    const z = paneNow(), on = paneOn();
    for (const k of pane.NAMES) { if (on && !(k === 'panel' && lminOn()) && z[k] !== pane.DEFAULTS[k]) root.style.setProperty(PANE_VAR[k], `${z[k]}px`); else root.style.removeProperty(PANE_VAR[k]); }
    if (on && z.film !== pane.FILM_BASE) root.style.setProperty('--film-k', String(z.film / pane.FILM_BASE)); else root.style.removeProperty('--film-k');
  }
  const paneEdgesHtml = () => {
    const z = paneNow();
    return pane.NAMES.filter((k) => !(k === 'panel' && lminOn()) && !(k === 'props' && noProps)).map((k) => `<div class="sizer" role="separator" aria-orientation="${k === 'film' ? 'horizontal' : 'vertical'}" tabindex="0" data-edge="${k}" data-fid="edge-${k}" aria-label="${PANE_LABEL[k]}" aria-valuenow="${z[k]}" aria-valuemin="${pane.LIMITS[k][0]}" aria-valuemax="${pane.LIMITS[k][1]}"${tip('resize-edge')}></div>`).join('');
  };
  function panePlace() {
    const r = root.getBoundingClientRect();
    const kk = rootK();
    const rel = (el) => { const b = el.getBoundingClientRect(); return { l: (b.left - r.left) / kk, t: (b.top - r.top) / kk, r: (b.right - r.left) / kk, b: (b.bottom - r.top) / kk }; };
    const q = (x) => root.querySelector(x);
    const put = (k, css) => { const e = q(`.sizer[data-edge="${k}"]`); if (e) Object.assign(e.style, css); };
    const rail = q('.rail'), main = q('.main'), panel = q('.panel'), film = q('.film');
    if (rail && main) { const a = rel(rail), m = rel(main); put('panel', { left: `${(a.r + m.l) / 2 - 4}px`, top: `${a.t}px`, height: `${a.b - a.t}px` }); }
    if (panel && main) { const m = rel(main), a = rel(panel); put('props', { left: `${(m.r + a.l) / 2 - 4}px`, top: `${a.t}px`, height: `${a.b - a.t}px` }); }
    if (film && main) { const m = rel(main), f = rel(film); put('film', { top: `${(m.b + f.t) / 2 - 4}px`, left: `${f.l}px`, width: `${f.r - f.l}px` }); }
  }
  // Новый размер блока: в пределах, с записью; ничего не пишет в проект и не попадает в «Отменить».
  function paneSet(k, wanted, save) {
    const z = paneNow();
    const { value } = pane.limitDrag(k, wanted, z, sc().w);
    paneSaved = { ...z, [k]: value };
    paneApply();
    panePlace();
    const e = root.querySelector(`.sizer[data-edge="${k}"]`);
    if (e) e.setAttribute('aria-valuenow', String(value));
    if (save) pane.save(ls, paneSaved);
  }
  // Обучение (ЛОГИКА §24): слой отдельно от #app; тур ничего не пишет в книгу, только в хранилище браузера пометку «прошёл/пропустил».
  // Свои раскладки (§32): коллекция общая для книг, хранится в браузере; без записи живёт в памяти страницы.
  const tourStorage = (() => { try { return window.localStorage; } catch { return { getItem() { throw new Error('нет хранилища'); }, setItem() { throw new Error('нет хранилища'); }, removeItem() { throw new Error('нет хранилища'); } }; } })();
  ui.my = readLayouts(tourStorage);
  ui.myUndo = null;
  // Свои пресеты цвета (§46): та же схема хранения, что у раскладок.
  ui.presets = readPresets(tourStorage);
  ui.presetUndo = null; ui.presetErr = null; ui.dd = false; ui.ddPhoto = null;
  // Настройки (§48): значения человека и компьютера, в книгу не пишутся.
  ui.settings = readSettings(tourStorage); ui.setTab = 'presets'; ui.setStoreFail = false;
  const tour = createTour({
    root, isNarrow, storage: tourStorage,
    prepare: () => { ui.drawer = null; render(); },
    onEnd: (how) => { if (how !== 'done') say('info', isNarrow() ? 'Обучение закрыто. Его можно запустить в «Книга» → «Показать обучение»' : 'Обучение закрыто. Вернуться к нему можно в «Настройки» → «О приложении»'); else render(); },
  });
  const tourBusy = () => !!ui.dialog || !!ui.viewer?.open || print.busy() || ui.first || !!ui.preview;
  const newsBusy = () => !!ui.dialog || !!ui.viewer?.open || print.busy() || !!ui.preview || tour.active();
  const whatsNew = createWhatsNew({ ui, storage: tourStorage, render: () => render(), busy: newsBusy });
  const fonts = createFonts(() => { ui.fontsV += 1; render(); });

  const metaOf = (id) => ui.photos.find((p) => p.id === id);
  // Уровень качества ячейки (цвет метки, плашка «Качество») считается по границам dpi из «Настроек» (§48.3).
  const layoutOf = (i, project = store.get().project) => {
    const L = i === COVER ? coverLayout(project, profile, metaOf) : spreadLayout(project, profile, i, metaOf);
    const th = dpiThresholds(ui.settings);
    for (const c of L.cells) if (c.state === 'photo') c.quality = qualityLevel(c.dpi, th);
    return L;
  };
  const bitmapOf = (id) => lib.previewOf(id) ?? lib.thumbOf(id);

  /* ---------- сохранение: браузер, файл, печать ---------- */
  const coverThumb = () => {
    try {
      const c = document.createElement('canvas');
      // Обложка целиком; если на ней нет фото — первый разворот с фото; если фото нет нигде — null (в карточке заглушка).
      const has = (l) => l.cells.some((x) => x.state === 'photo' && lib.thumbOf(x.photo));
      let L = layoutOf(COVER);
      if (!has(L)) {
        const n = store.get().project.spreads.findIndex((_, i) => has(layoutOf(i)));
        if (n < 0) return null;
        L = layoutOf(n);
      }
      sizeCanvas(c, 360, L, 1);
      drawSpread(c.getContext('2d'), L, (id) => lib.thumbOf(id), metaOf, { ...colors(), fonts, onColorFail: () => {} });
      return c.toDataURL('image/jpeg', 0.6);
    } catch { return null; }
  };
  let saveKey = '';
  const photoStash = new Map();   // номер книги → её список фото
  let keepIds = null;   // пока открывается готовая книга: фото, нужные ей, не забывать при смене книги
  const idb = createIdb();
  // Очередь отправки в Яндекс.Диск (§51.17.1): записи в IndexedDB; её фото защищены в кеше, пока не уйдут.
  const fromIdb = async (p) => { const r = await p; if (!r.ok) throw r.error ?? new Error('idb'); };
  const outbox = createOutbox({ store: { all: () => idb.outboxAll(), put: (rec) => fromIdb(idb.outboxPut(rec)), del: (id) => fromIdb(idb.outboxDel(id)) } });
  void outbox.load().then((n) => { if (n) render(); });
  // Кеш фото из Яндекс.Диска (§51.16): защищены фото открытой книги и неотправленные; нет OPFS — кеша нет, загрузка идёт без него.
  const photoCache = createBrowserCache({ idb, protect: () => new Set([...home.keysOf(), ...outbox.protectedKeys()]), cap: capBytes(readCapGb(tourStorage)) });
  const snaps = createSnaps({ idb });
  const persist = createPersist({
    store, profile: resolve, idb, thumb: coverThumb, label: () => store.get().project.format.replace('x', '×'),
    // У каждой книги свой список фото (ЛОГИКА §51.11.3): у проекта с папкой он вернётся из папки, у остальных лежит в памяти страницы.
    onAdopt: (prev, next) => {
      if (home.ok() && home.info().id === prev) { lib.forget(ui.photos.map((p) => p.id).filter((id) => !keepIds?.has(id))); photoStash.delete(prev); } else photoStash.set(prev, ui.photos);
      ui.photos = photoStash.get(next) ?? [];
    },
    onChange: () => {
      const i = persist.info();
      const key = `${persist.status().id}|${i.failed}|${i.readOnly}|${i.idbOk}|${i.hasFile}`;
      if (key !== saveKey) { saveKey = key; render(); }
    },
    onFirstSave: () => { if (!ui.banner) say('info', 'Книга хранится в браузере; если очистить данные сайта, она и снимки пропадут. Сохраняйте в файл'); },
  });
  const exporter = createExporter({ profile, lib, fonts, metaOf });
  const print = createPrint({
    profile, store, exporter, layoutOf,
    checksOf: () => checks(),
    listHtml: (items) => checksList(items),
    refresh: () => { if (ui.dialog) ui.dialog.focused = false; render(); },
    closeDialog: () => { ui.dialog = null; },
    cloud: { connected: () => cloud.connected(), root: () => (cloud.connected() ? ydfs.dir(['Печать']) : null), openStorage: () => openStorage(ui.dialog) },
    openChecks: () => { ui.dialog = { kind: 'checks' }; render(); },
  });

  const exp = createExport({
    profile, store, exporter, layoutOf,
    refresh: () => { if (ui.dialog) ui.dialog.focused = false; render(); },
    closeDialog: () => { exp.close(); ui.dialog = null; render(); },
    shell: (...a) => dlgShell(...a),
  });

  // Окно «Настройки» (§48). Источник для «Заменить значениями фото» берётся при открытии из выбранной ячейки.
  const settingsSource = () => {
    const c = selectedCell(); const st = store.get();
    if (!c || isNeutral(colorOf(st.project, c.photo) ?? {})) return null;
    const n = layoutOf(st.cur).cells.findIndex((x) => x.id === c.id) + 1;
    return { photo: c.photo, label: `${metaOf(c.photo)?.name ?? 'фото'} · ${st.cur === COVER ? 'обложка' : `разворот ${st.cur + 1}, ячейка ${n}`}` };
  };
  const cloud = createCloud({ idb, ui, render: () => render() });
  void cloud.load().then((on) => { if (on) render(); });
  const settings = createSettings({
    narrow: () => isNarrow(), tourOff: () => tourBusy() && ui.dialog?.kind !== 'settings' || tour.active(),
    cloud, onConnected: () => homeUi.afterConnect(), cache: () => photoCache, projectsSize: () => projectsSize(), outbox, sendNow: () => homeUi.queueSend(), openId: () => (ui.first ? null : homeUi.queueOpen()), openYd: () => void ydb.open(), onAutoChange: () => homeUi.rearmAuto(),
    ui, storage: tourStorage, render: () => render(), shell: (...a) => dlgShell(...a), readOnly: () => persist.info().readOnly,
    source: settingsSource,
    valuesOf: (photo) => { const v = colorOf(store.get().project, photo); return metaOf(photo) && v && !isNeutral(v) ? v : null; },
    summary: (values) => presetSummary(values, COLOR_LABEL, colorFmt, 3),
    view: {
      size: () => uiPref.size,
      set: (v) => { uiPref = screen.sanitize({ ...uiPref, size: v }); const ok = lsUi ? screen.save(lsUi, uiPref) : false; render(); return ok; },
      info: () => ({ k: rootK(), zoom: zoomOk, wide: window.innerWidth > screen.NARROW }),
    },
  });
  const settingsBusy = () => !!ui.dialog || tour.active() || !!ui.viewer?.open || !!ui.preview || print.busy();

  // Яндекс.Диск как папка (§51.14.1): тот же дом, другой источник дескриптора.
  const ydfs = createYdFs({ client: () => cloud.client(), onAuth: () => cloud.expire() });
  const ySource = {
    get: async (id) => { const r = await idb.getHandle(yhomeKey(id)); return r?.folder ? ydfs.dir([r.folder]) : null; },
    query: async () => { await cloud.ready(); return cloud.connected() ? 'granted' : 'prompt'; },
    request: async () => { await cloud.ready(); return cloud.connected() ? 'granted' : 'denied'; },
    put: (id, dir) => idb.putHandle(yhomeKey(id), { kind: 'yandex', folder: dir.name }),
  };
  const home = createHomeSwitch({
    folder: createHome({ idb, lib, metaOf }), yandex: createHome({ idb, lib, metaOf, source: ySource, kind: 'yandex' }), idb,
    yandexRoot: () => (cloud.connected() ? ydfs.root() : null),
  });
  const openStorage = (back) => settings.open({ tab: 'storage', back });
  // «Занято проектами» (§51.16.4): папки app:/ и размеры из пакет.json каждой; папка без читаемого пакет.json не считается.
  const projectsSize = () => {
    const root = ydfs.root();
    return projectsUsed({
      list: async () => { const out = []; for await (const [n, h] of root.entries()) if (h.kind === 'directory') out.push(n); return out; },
      sizesOf: async (name) => {
        try {
          const f = await (await (await root.getDirectoryHandle(name)).getFileHandle(MANIFEST)).getFile();
          if (f.size > 5 * 1024 * 1024) return null;
          const mf = readManifest(await f.text());
          return mf.ok ? (mf.manifest.sizes ?? {}) : null;
        } catch (e) { if (e?.ydCode === 'missing' || e?.ydCode === 'type') return null; throw e; }
      },
    });
  };
  const homeUi = createHomeUi({
    cloud: { connected: () => cloud.connected(), openStorage }, ui, store, lib, home, persist, render: () => render(), shell: (...a) => dlgShell(...a), metaOf,
    usageOf: (id) => usage(store.get().project).get(id) ?? 0, legacySave: () => saveFile(false), profile: (f) => resolve(f),
    cache: () => photoCache, openStorageTab: () => openStorage(null), outbox,
  });
  // Пока фото грузятся из облака, действия, которым нужны размеры всех фото, ждут (§51.16.1, п. 8).
  const waitText = () => { const l = homeUi.loading(); return l ? `${TP['wait-photos'][0]} (${l.i} из ${l.n})` : ''; };

  // «Сохранить…» (§51.12): пресеты, быстрые пункты, «Копия проекта» (свой экземпляр дома: дом проекта не меняется).
  const saveUi = createSaveUi({
    ui, store, lib, metaOf, render: () => render(), shell: (...a) => dlgShell(...a),
    copyHome: createHome({ idb, lib, metaOf }), homeInfo: () => home.info(), homeDir: () => home.dir(), blocked: () => waitText(),
    canDir: () => canWriteDir(), isNarrow: () => isNarrow(),
    snapState: () => { const i = persist.info(); const full = ui.snaps.list.filter((x) => !x.bad && !x.auto).length >= SNAP.manual; return { dead: !i.idbOk || i.readOnly || full, why: tipText(full ? 'snap-limit' : !i.idbOk ? 'snap-no-idb' : 'snap-ro') }; },
    openers: {
      snap: () => void snapSave(),
      print: () => { ui.saveMenu = false; print.open(); ui.dialog = { kind: 'print' }; render(); },
      screen: (scope) => { ui.saveMenu = false; exp.open(scope ? { scope } : {}); ui.dialog = { kind: 'export' }; render(); },
      share: () => { ui.saveMenu = false; ui.dialog = null; openShare(); },
      move: () => homeUi.openMove(),
    },
  });

  const projects = createProjects({
    ui, idb, persist, homeUi, outbox, render: () => render(), shell: (...a) => dlgShell(...a), say: (...a) => say(...a), profile: resolve,
    isNarrow: () => isNarrow(), afterOpen: (...a) => afterOpen(...a), cloudOn: () => cloud.connected(), cloudReady: () => cloud.ready(),
    openSample: () => persist.openNew(buildSample(resolve(DEFAULT_FORMAT))).then((r) => afterOpen(r, 'Открыта копия примера')),
    openFile: () => openFilePicker(), openPackage: () => openPackagePicker(), openLink: () => ydOpen(),
    cloudRoot: () => (cloud.connected() ? ydfs.root() : null), openYd: () => void ydb.open(),
  });
  // «Из Яндекс.Диска…» (§51.17.2): обзор проектов папки приложения.
  const ydb = createYdBrowse({
    ui, idb, cloud: { connected: () => cloud.connected(), ready: () => cloud.ready(), client: () => cloud.client(), expire: () => cloud.expire(), openStorage }, render: () => render(), shell: (...a) => dlgShell(...a), say: (...a) => say(...a),
    openProject: (folder) => projects.openFromCloud(folder), moveOpen: async (folder, already) => { if (already) return homeUi.moveFromDisk(); const before = ui.first ? null : homeUi.queueOpen(); await projects.openFromCloud(folder); if (!ui.first && homeUi.queueOpen() !== before) homeUi.moveWhenReady(); }, openId: () => (ui.first ? null : homeUi.queueOpen()), createFromBook: () => homeUi.openNew('yandex'), recent: () => projects.recent(),
  });

  const trial = createTrial({ store, layoutOf, bitmapOf, metaOf, fonts, refresh: () => render() });

  const say = (kind, text) => { ui.banner = text ? { kind, text } : null; render(); };
  const returned = (n, lead = '') => `${lead}${n} ${n === 1 ? 'фото вернулось' : 'фото вернулись'} в ленту`;
  // lead — начало сообщения о возврате («Раскладка изменена, »); при возврате фото в ленту к сообщению добавляется «Отменить».
  const apply = (r, lead = '') => {
    if (!r.ok) { say('warn', r.message ?? 'Так сделать нельзя'); return false; }
    store.commit(r.project);
    const back = r.freed?.length ? returned(r.freed.length) : '';
    ui.banner = r.switched ? { kind: 'info', text: `Раскладка изменена, режим сетки: на весь разворот${back ? `. ${back}` : ''}`, undo: true }
      : back ? { kind: 'info', text: `${lead}${back}`, undo: true } : null;
    render();
    return true;
  };

  /* ---------- проверки ---------- */
  let memo = { key: '', items: [] };
  const darkMemo = new Map();   // «фото|значения цвета» → доля тёмных, %
  function checks() {
    const s = store.get();
    const st = ui.settings;
    const key = `${s.project.revision}|${ui.photos.length}|${homeUi.loaderInfo().left}|${ui.fontsV}|${lib.dark.size}|${JSON.stringify(s.project.colors ?? '')}|${st.darkY}|${st.darkShare}|${st.dpiGood}|${st.dpiMedium}|${st.dpiBlurry}`;
    if (memo.key !== key) {
      const ctx = {
        photo: metaOf,
        waiting: (id) => homeUi.pendingPhoto(id),
        dark: (id) => {   // кэш хранит гистограмму яркости, доля считается по порогу из «Настроек» (§48.6)
          const v = colorOf(s.project, id);
          if (!v) return shareFromHist(lib.dark.get(id), st.darkY) ?? undefined;
          const k = `${id}|${JSON.stringify(v)}`;
          if (!darkMemo.has(k)) { const bm = lib.thumbOf(id); darkMemo.set(k, bm ? darkOf(bm, v) : undefined); }
          return shareFromHist(darkMemo.get(k), st.darkY) ?? undefined;
        },
        darkShare: st.darkShare,
        dpi: dpiThresholds(st),
        photos: ui.photos,
        fontState: (f) => fonts.state(f),
        fit: (b, box) => (fonts.state(b.font) === 'ok' ? fitBlock(b, box) : { overflow: false }),
      };
      memo = { key, items: runChecks(s.project, profile, ctx) };
    }
    return memo.items;
  }

  /* ---------- контекст показа ---------- */
  /* ---------- цвет фото (§40) ---------- */
  // Гистограмма по уменьшенной копии всего кадра с правками (при «Скрыть» — без них). Кэш по паре «фото + значения».
  function histFor(photo, values, hidden) {
    const key = `${photo}|${hidden ? 'x' : JSON.stringify(values)}`;
    if (ui.colorHist?.key === key) return ui.colorHist.h;
    const bm = lib.previewOf(photo) ?? lib.thumbOf(photo);
    if (!bm) return null;
    let h = null;
    try {
      const k = Math.min(1, 128 / Math.max(bm.width, bm.height));
      const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(bm.width * k)); c.height = Math.max(1, Math.round(bm.height * k));
      const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(bm, 0, 0, c.width, c.height);
      const img = x.getImageData(0, 0, c.width, c.height);
      if (!hidden) applyColor(img.data, values, { w: c.width, h: c.height });
      h = histogram(img.data);
    } catch { h = null; }
    ui.colorHist = { key, h };
    return h;
  }
  /* ---------- проявка RAW (§45) ---------- */
  function devContext(s, selCell) {
    if (!selCell || selCell.state !== 'photo') return null;
    const m = metaOf(selCell.photo);
    if (!canDevelop(m)) return null;
    const failKind = lib.devFailOf(selCell.photo);
    const msg = ui.dev.msg && ui.dev.msg.photo === selCell.photo ? ui.dev.msg.text : failKind ? devMessage(failKind, m.name) : '';
    return { on: devOf(s.project, selCell.photo) === 'raw', busy: ui.dev.busy, msg };
  }
  // Включить/выключить проявку у одного фото: сначала проверка, потом запись в проект (один шаг «Отменить»).
  async function setDevOne(photo, on) {
    if (ui.dev.busy || persist.info().readOnly) return;
    ui.dev.msg = null;
    if (on) {
      ui.dev.busy = { done: 0, total: 1 };
      render();
      const r = await lib.tryDevelop(photo);
      ui.dev.busy = null;
      if (!r.ok) {
        if (r.kind !== 'cancel') ui.dev.msg = { photo, text: devMessage(r.kind, metaOf(photo)?.name) };
        return render();
      }
    } else await lib.useCamera(photo);
    lib.setDev(photo, on);
    store.commit(setPhotoDev(store.get().project, [photo], on), { keepSel: true });
    render();
  }
  async function setDevAll() {
    if (ui.dev.busy || persist.info().readOnly) return;
    const ids = ui.photos.filter((p) => canDevelop(p) && lib.has(p.id) && devOf(store.get().project, p.id) !== 'raw').map((p) => p.id);
    if (!ids.length) return say('info', 'Все NEF книги уже проявляются');
    ui.dev.msg = null;
    const ok = [], failed = [];
    let stopped = false;
    for (let i = 0; i < ids.length; i++) {
      ui.dev.busy = { done: i, total: ids.length };
      render();
      const r = await lib.tryDevelop(ids[i]);
      if (r.ok) ok.push(ids[i]); else if (r.kind === 'cancel') { stopped = true; break; } else failed.push({ id: ids[i], kind: r.kind });
    }
    ui.dev.busy = null;
    if (stopped) { for (const id of ok) await lib.useCamera(id); return render(); }
    if (ok.length) { for (const id of ok) lib.setDev(id, true); store.commit(setPhotoDev(store.get().project, ok, true), { keepSel: true }); }
    if (failed.length) say('warn', `Проявлено ${ok.length}, не вышло ${failed.length}: ${devMessage(failed[0].kind, metaOf(failed[0].id)?.name)}`);
    else say('ok', `Проявка включена у ${ok.length} ${plural(ok.length, 'фото', 'фото', 'фото')} из NEF`);
  }
  function colorContext(s, isCover, selCell, content) {
    if (!selCell || selCell.state !== 'photo' || !content || (isCover && s.project.cover.template === 'ready')) { ui.dd = false; return null; }
    const photo = selCell.photo;
    if (ui.dd && ui.ddPhoto !== photo) ui.dd = false;
    const values = colorOf(s.project, photo) ?? {};
    const hidden = ui.colorHide === photo;
    const shared = usage(s.project).get(photo) ?? 1;
    return { photo, values, hidden, err: ui.colorErr, hist: histFor(photo, values, hidden), tab: ui.colorTab, style: matchStyle(values), presets: ui.presets, preset: matchPreset(values, ui.presets, ui.settings.keepExpWb ? KEEP_KEYS : []), dd: ui.dd, perr: ui.presetErr, ro: persist.info().readOnly, shared, sharedWord: plural(shared, 'раз', 'раза', 'раз') };
  }
  // Меняет значения цвета фото. live — движение ползунка (в историю не идёт), иначе один шаг «Отменить».
  function setPhotoValues(photo, values, live) {
    const next = setPhotoColor(store.get().project, photo, values);
    ui.colorHide = null; ui.colorHist = null;
    if (live) store.preview(next); else store.commit(next, { keepSel: true });
    render();
  }

  function context() {
    const s = store.get();
    const isCover = s.cur === COVER;
    const page = layoutOf(s.cur);
    const sp = isCover ? null : s.project.spreads[s.cur];
    const selCell = page.cells.find((c) => c.id === s.sel) ?? null;
    let selText = page.texts?.find((t) => t.id === s.sel) ?? null;
    if (selText) {
      const r = selText.rect;
      const fold = !isCover && r.x < page.guides.fold + 10 && r.x + r.w > page.guides.fold - 10;
      selText = { ...selText, fontState: fonts.state(selText.block.font), foldWarn: fold, aware: !!sp?.awareFold?.includes(selText.id) };
    }
    const content = selCell?.state === 'photo'
      ? (isCover ? s.project.cover.slots?.[selCell.id] : findCell(sp.grid, selCell.id)?.content) : null;
    const foldCell = !isCover && selCell?.state === 'photo' && crossesFold(selCell.rect, page.guides.fold) ? { aware: !!sp.awareFold?.includes(selCell.id) } : null;
    let merge = { right: null, down: null };
    if (selCell && sp) {
      const gc = findCell(sp.grid, selCell.id);
      merge = {
        right: sp.grid.cells.find((c) => c.r === gc.r && c.rs === gc.rs && c.c === gc.c + gc.cs)?.id ?? null,
        down: sp.grid.cells.find((c) => c.c === gc.c && c.cs === gc.cs && c.r === gc.r + gc.rs)?.id ?? null,
      };
    }
    const color = colorContext(s, isCover, selCell, content);
    const dev = devContext(s, selCell);
    const chk = checks();
    const narrow = isNarrow();
    const formats = ui.ltab === 'book' && !narrow ? formatList(catalog).map((f) => { const av = formatAvailability(s.project, resolve(f.id)); return { ...f, current: f.id === s.project.format, na: f.id !== s.project.format && !av.ok ? av.short : null }; }) : null;
    const bk = persist.info();
    const snapsCx = { list: ui.snaps.list, ask: ui.snaps.ask, edit: ui.snaps.edit, msg: ui.snaps.msg, loaded: ui.snaps.loaded, idb: bk.idbOk, ro: bk.readOnly };
    return { s, ui, profile, narrow, formats, my: ui.my, snaps: snapsCx, project: s.project, isCover, page, sel: s.sel, selCell, selText, content, color, dev, foldCell, merge, meta: metaOf, loaded: (id) => lib.has(id), loading: (id) => homeUi.pendingPhoto(id), usage: usage(s.project), checks: chk, checkSum: summarize(chk), checksHtml: checksList(chk, 'rp', true) };
  }

  /* ---------- разметка ---------- */
  function saveStateHtml() {
    const h = homeUi.state();
    if (!h) return `<span class="savestate" role="status" tabindex="0"${tip(SAVE_TIP[persist.status().id])}>${esc(persist.status().text)}</span>`;
    const cls = h.id === 'access' || h.id === 'lost' || h.id === 'dirty' || h.id === 'conflict' || h.id === 'queued' ? ' warn' : '';
    const a = h.action ? `<button class="btn" data-act="${h.action.act}" data-fid="${h.action.act}"${tip(h.action.tip)}>${esc(h.action.label)}</button>` : '';
    return `<span class="savestate${cls}" role="status" tabindex="0"${tip(h.tip)}>${esc(h.text)}${a}</span>`;
  }

  // Подсказка быстрой кнопки называет дом (§51.5): папка, браузер, без записи в папки.
  const quickTip = () => (homeUi.kind() === 'yandex' ? 'save-quick-cloud' : homeUi.has() ? 'save-quick-folder' : persist.info().hasFile || fsSupported() ? 'save-quick-browser' : 'save-quick-download');

  // Есть несохранённое (§55.2): у проекта с домом — подпись шапки не «Сохранено» и не «Сохраняется»; без дома — правки новее файла.
  function unsaved() {
    if (persist.info().readOnly) return false;
    const h = homeUi.state();
    return h ? h.id !== 'ok' && h.id !== 'saving' : persist.info().dirtyFile;
  }
  // Значок «Сохранить» на телефоне: тот же btn, плюс кружок и добавка к имени.
  function saveIconHtml() {
    const dot = unsaved();
    const label = `${tipText(quickTip())}${dot ? ', есть несохранённые изменения' : ''}`;
    return `<button class="btn icon ghost${dot ? ' has-dot' : ''}" data-tour="save" data-fid="save-file" data-act="save-file" aria-label="${esc(label)}"${tip(quickTip())}>${ic('save')}${dot ? '<span class="udot" aria-hidden="true"></span>' : ''}</button>`;
  }

  function topbar(cx) {
    const p = cx.project;
    const sum = summarize(cx.checks);
    const chk = `<button class="btn" data-act="checks" data-fid="checks" data-tour="checks" aria-label="${esc(TP.checks[0])}"${tip('checks')}>${ic(sum.count ? 'warn' : 'check')}${sum.count ? `<span class="badge${sum.errors ? ' bad' : ''}">${sum.count}</span>` : ''}</button>`;
    return `<header class="topbar">${btn('projects', 'hub-home', { id: 'hub-show' })}<div class="title"><span class="pen" aria-hidden="true">${ic('pencil')}</span><input class="name" value="${esc(p.title)}" aria-label="Название книги" data-field="title" data-fid="title"${tip('book-title')}></div>
    ${isNarrow() ? '' : `<span class="fmt" tabindex="0"${tip('spine')}>${esc(p.format.replace('x', '×'))} · корешок ${p.cover.spineMm} мм</span>`}
    ${isNarrow() ? '' : saveStateHtml()}
    <span class="sp"></span>
    ${btn('undo', 'undo', { id: 'undo', off: !store.canUndo() })}${btn('redo', 'redo', { id: 'redo', off: !store.canRedo() })}${chk}
    ${isNarrow() ? '' : `${btn('flip', 'flip', { id: 'flip', tour: 'flip' })}${btn('settings', 'settings', { id: 'settings-open', off: settingsBusy(), tour: 'settings' })}${onlyOn ? '' : btn('expand', 'only-on', { id: 'only-on' })}`}
    ${isNarrow() ? `${saveIconHtml()}${btn('print', 'save-as', { id: 'save-open', cls: 'primary', tour: 'print' })}` : `${saveUi.saveSplitHtml(quickTip(), unsaved())}${saveUi.splitHtml()}`}</header>`;
  }

  function bannerHtml() {
    if (ui.first && !ui.banner) return '';   // на экране «Первый запуск» только сообщения о том, что произошло
    if (!ui.first && isNarrow() && !ui.narrowOk && !ui.banner) {
      return `<div class="banner info top">${ic('info')}<span class="t">Удобнее править на компьютере. Здесь доступны просмотр, обмен фото и подписи</span><button class="btn" data-act="narrow-ok">Понятно</button></div>`;
    }
    if (!ui.banner && isNarrow()) { const l = homeUi.loading(); if (l && l.st === 'run') return `<div class="banner info top" role="status">${ic('info')}<span class="t">Загружаю из Яндекс.Диска: ${l.i} из ${l.n}</span><button class="btn" data-act="home-load-stop">Остановить</button></div>`; }
    if (!ui.banner) return persistBanner();
    return `<div class="banner ${ui.banner.kind} top" role="status">${ic(ui.banner.kind === 'ok' ? 'check' : ui.banner.kind === 'warn' || ui.banner.kind === 'bad' ? 'warn' : 'info')}<span class="t">${esc(ui.banner.text)}</span>${ui.banner.undo ? `<button class="btn" data-act="undo" data-fid="banner-undo">${ui.banner.undoLabel ?? 'Отменить'}</button>` : ''}${ui.banner.action ? `<button class="btn" data-act="${ui.banner.action.act}" data-fid="banner-act">${esc(ui.banner.action.label)}</button>` : ''}${btn('close', 'close', { id: 'banner-close' })}</div>`;
  }

  // Постоянные сообщения о сохранности (ЛОГИКА §11, §10): показываются, пока нет обычного сообщения.
  function persistBanner() {
    const i = persist.info();
    const old = print.interrupted();
    const b = (kind, text, act, label, extra = '') => `<div class="banner ${kind} top" role="status">${ic(kind === 'info' ? 'info' : 'warn')}<span class="t">${esc(text)}</span>${act ? `<button class="btn" data-act="${act}" data-fid="pbanner">${label}</button>` : ''}${extra}</div>`;
    if (i.readOnly && i.why === 'tab') return b('info', 'Эта книга открыта в другой вкладке', 'pb-copy', 'Открыть как копию');
    if (i.readOnly) return b('info', 'Этот файл создан в более новой версии. Править его здесь нельзя');
    if (i.failed === 'quota') return b('warn', 'Браузеру не хватает места. Сохраните книгу в файл', 'save-as', 'Сохранить как…');
    if (i.failed) return b('warn', 'Не удалось запомнить книгу в браузере. Сохраните её в файл', 'save-as', 'Сохранить как…');
    if (!i.idbOk) return b('warn', 'В этом режиме браузер не запоминает книгу. Сохраняйте в файл', 'save-as', 'Сохранить как…');
    if (old) return b('warn', `Прошлое сохранение прервалось на ${old.name}`, 'pt-resume-old', 'Продолжить', btn('close', 'close', { id: 'pt-dismiss' }));
    return '';
  }

  // Полоса загрузки фото из облака над списком (§51.16.1, п. 7): ход, «Остановить» / «Продолжить» / «Подключить в настройках».
  function loadbarHtml(l) {
    const T = { run: `Загружаю из Яндекс.Диска: ${l.i} из ${l.n}`, stop: `Загрузка остановлена: ${l.i} из ${l.n}`, net: `Нет сети: загружено ${l.i} из ${l.n}`, auth: `Вход истёк: загружено ${l.i} из ${l.n}`, server: `Яндекс.Диск не отвечает: загружено ${l.i} из ${l.n}`, dl: `Яндекс.Диск не отдал фото. Загружено ${l.i} из ${l.n}` };
    const B = l.st === 'run' ? ['Остановить', 'home-load-stop', 'load-stop'] : l.st === 'auth' ? ['Подключить в настройках', 'home-connect', 'storage-connect'] : ['Продолжить', 'home-load-go', 'load-go'];
    return `<div class="loadbar" role="status"><div class="lb-row"><span>${T[l.st] ?? T.run}</span><button class="btn" data-act="${B[1]}" data-fid="${B[1]}"${tip(B[2])}>${B[0]}</button></div><div class="bar"><i style="width:${Math.round((l.i / Math.max(1, l.n)) * 100)}%"></i></div></div>`;
  }

  /* ---------- левая панель: сворачивается в рейку 72, на планшете альбомно показывает те же четыре раздела, что шторка (ЛОГИКА §60.13) ---------- */
  const lminOn = () => uiPref.leftMin && screen.canFoldLeft(sc());
  const foldBtn = () => (screen.canFoldLeft(sc()) ? btn('panel', 'hide-left', { id: 'hide-left' }) : '');
  const foldInto = (h) => h.replace('</h2></div>', `</h2>${foldBtn()}</div>`);
  const SPLIT_TABS = [['photo', 'image', 'Фото', 'tab-photo'], ['spread', 'layout', 'Разворот', 'tab-spread'], ['text', 'text', 'Текст', 'tab-text'], ['book', 'book', 'Книга', 'tab-book']];
  const splitTabsHtml = (cur) => `<div class="ltabs" role="tablist" aria-label="Разделы">${SPLIT_TABS.map(([k, i, l, tk]) => `<button class="ltab" role="tab" data-act="ltab" data-v="${k}" data-fid="ltab-${k}" aria-selected="${k === cur}" aria-label="${l}"${tip(tk, lminOn() ? 'right' : 'bottom')}>${ic(i)}</button>`).join('')}</div>`;
  function splitRailHtml(cx) {
    if (lminOn()) return railMiniHtml();
    const k = ui.ltab;
    const title = drawerTitle(k, cx);
    const body = { photo: drawerPhoto, spread: drawerSpread, text: drawerText, book: drawerBook }[k](cx);
    return `<aside class="rail" aria-label="${title}">${splitTabsHtml(k)}<div class="head"><h2>${title}</h2>${foldBtn()}</div><div class="pbody">${body}</div></aside>`;
  }
  function railMiniHtml() {
    const split = screen.splitLayout(sc());
    const tabs = split ? splitTabsHtml(ui.ltab) : ltabsHtml(ui.ltab).replace(/data-tip-pos="bottom"/g, 'data-tip-pos="right"');
    return `<aside class="rail rail-mini" aria-label="Инструменты, левая панель свёрнута"><div class="head">${btn('panel', 'show-left', { id: 'show-left' })}</div>${tabs}</aside>`;
  }
  // Справа выезжает «Ячейка» (то же, что шторка «Разворот»): на планшете альбомно, когда выбрана ячейка (ЛОГИКА §60.5).
  function propsSideHtml(cx) {
    if (!screen.splitLayout(sc()) || !cx.selCell) return '';
    return `<div class="drawer side" role="complementary" aria-label="Ячейка"><div class="dhead"><h2>Ячейка</h2>${btn('close', 'close', { id: 'props-close' })}</div><div class="pbody">${drawerSpread(cx)}</div></div>`;
  }

  function railHtml(cx) {
    const used = cx.usage;
    if (screen.splitLayout(sc())) return splitRailHtml(cx);
    if (lminOn()) return railMiniHtml();
    if (ui.ltab !== 'photo') return foldInto(leftPanelHtml(cx));
    const head = `${ltabsHtml('photo')}<div class="head"><h2>Фото</h2>${homeUi.active() ? btn('cycle', 'photos-check', { id: 'home-check' }) + btn('trash', 'clean-removed', { id: 'home-clean' }) : ''}${btn('folder', 'add-photos', { id: 'add-photos' })}${foldBtn()}</div>`;
    const ld = homeUi.loading();
    if (!ui.photos.length && ld) {
      return `<aside class="rail" aria-label="Фото">${head}${loadbarHtml(ld)}<div class="empty-state" style="flex:1">${ic('cloud')}<b>Фото загружаются</b><span>Они появятся здесь по одному</span></div></aside>`;
    }
    if (!ui.photos.length) {
      return `<aside class="rail" aria-label="Фото">${head}<div class="empty-state" style="flex:1">${ic('image')}<b>Здесь будут ваши фото</b><span>Перетащите их или выберите папку</span><button class="btn primary" data-act="add-photos" data-fid="empty-add">${ic('folder')}Выбрать папку</button><span class="hint">JPG, PNG, WebP, NEF. HEIC в этом браузере не открывается</span></div></aside>`;
    }
    const g = photoGrid(used);
    const ro = persist.info().readOnly;
    const auto = isNarrow() ? '' : `<div style="padding:0 var(--s3) var(--s2)"><button class="btn${ld ? ' disabled' : ''}" style="width:100%" data-act="ab-open" data-fid="ab-open" data-tour="auto"${ro ? ' aria-disabled="true" data-tip="Книга открыта только для чтения" data-tip-pos="top"' : ld ? ` aria-disabled="true" data-tip="${esc(waitText())}" data-tip-pos="top"` : tip('auto-build', 'top')}>${ic('layout')}Собрать автоматически</button></div>`;
    return `<aside class="rail" aria-label="Фото">${head}<div class="hint" style="padding:0 var(--s3) var(--s2)">${ld ? `${ld.i} из ${ld.n} фото загружено` : `${ui.photos.length - g.free} из ${ui.photos.length} использовано`}${g.note ? `<br>${g.note}` : ''}</div>${ld ? loadbarHtml(ld) : ''}${auto}
    ${g.chips}<div class="photos">${g.items}</div></aside>`;
  }

  // Фильтры и сетка фото: одинаковы в левой ленте и в шторке «Фото».
  // Порядок ленты (§29): «Похожие рядом» — по дате, серии подряд; groups — серии (id), пустые в других режимах.
  function feed() {
    if (ui.sort !== 'similar') return { list: sortPhotos(ui.photos, ui.sort), groups: [] };
    const byDate = sortPhotos(ui.photos, 'date');
    const groups = seriesOf(byDate, lib.prints);
    return { list: similarOrder(byDate, groups), groups };
  }
  const SORT_NAME = { date: 'По дате съёмки', name: 'По имени', similar: 'Похожие рядом' };
  const SORT_NEXT = { date: 'name', name: 'similar', similar: 'date' };

  function photoGrid(used) {
    const { list: all, groups } = feed();
    let list = all;
    if (ui.free) list = list.filter((p) => !used.has(p.id));
    const serOf = new Map();
    groups.forEach((g) => g.forEach((id) => serOf.set(id, g)));
    const tagged = new Set();
    const free = ui.photos.length - ui.photos.filter((p) => used.has(p.id)).length;
    const items = list.map((p) => {
      const n = used.get(p.id);
      const g = serOf.get(p.id);
      const tag = g && !tagged.has(g) ? (tagged.add(g), `<span class="ser-tag"${tip('ph-series')}>Серия: ${g.length}</span>`) : '';
      return `<button class="ph${n ? ' used' : ''}${g ? ' ser' : ''}" draggable="true" data-photo="${esc(p.id)}" data-fid="ph-${esc(p.id)}"${p.name.length > 18 ? ` data-tip="${esc(p.name)}"` : ''}><span class="img" style="background-image:url(${thumbUrl(p.id)})">${tag}${n ? `<span class="mark"${tip('ph-used')}>${ic('check')}${n}</span>` : ''}</span>${n ? `<span class="find" role="button" tabindex="0" data-act="find-photo" data-pid="${esc(p.id)}" aria-label="${esc(TP['ph-find'][0])}"${tip('ph-find')}>${ic('search')}</span>` : homeUi.has() ? `<span class="find" role="button" tabindex="0" data-act="home-rm" data-pid="${esc(p.id)}" aria-label="${esc(TP['photos-remove'][0])}"${tip('photos-remove')}>${ic('trash')}</span>` : ''}<span class="nm">${esc(p.name)}</span></button>`;
    }).join('');
    const chips = `<div class="chips"><button class="chip" data-act="free-off" aria-pressed="${!ui.free}">Все</button><button class="chip" data-act="free-on" aria-pressed="${ui.free}"${tip('chip-free')}>Не использованы ${free}</button><button class="chip" data-act="sort" data-fid="sort"${tip('chip-sort')}>${ic('sort').replace('class="ic"', 'class="ic" style="width:16px;height:16px;margin-right:4px"')}${SORT_NAME[ui.sort]}</button></div>`;
    return { free, items, chips, note: ui.sort === 'similar' && ui.photos.length ? similarNote(groups) : '' };
  }

  /* ---------- узкий экран: нижние вкладки и шторка (ЛОГИКА §2.1) ---------- */
  const LAYER_NAME = { none: 'Без', '1mm': '1 мм', '2mm': '2 мм' };
  const drawerTitle = (k, cx) => ({ photo: 'Фото', spread: cx.isCover ? 'Обложка' : 'Разворот', text: 'Текст', book: 'Книга' })[k];

  function miniTabsHtml(cx) {
    const tabs = [['photo', 'image', 'Фото'], ['spread', 'layout', 'Разворот'], ['text', 'text', 'Текст'], ['book', 'book', 'Книга']];
    return `<nav class="mini-tabs" role="tablist" aria-label="Разделы">${tabs.map(([k, i, l]) => `<button class="tab" role="tab" data-act="tab" data-v="${k}" data-fid="tab-${k}" aria-selected="${ui.drawer === k}" aria-label="${l}">${ic(i)}<span>${l}</span></button>`).join('')}</nav>`;
  }

  const drawerBox = (body) => `<div style="display:flex;flex-direction:column;gap:var(--s3);padding:0 var(--s4) var(--s3)">${body}</div>`;

  function drawerPhoto(cx) {
    const hasSel = !!cx.selCell;
    const hint = `<div class="banner info" style="margin:0 var(--s4) var(--s2)">${ic('info')}<span class="t">${hasSel ? 'Нажмите фото: оно встанет в выбранную ячейку' : 'Сначала нажмите ячейку на развороте'}</span></div>`;
    // У проекта с домом (папка или Яндекс.Диск) в шторке те же две кнопки, что значками в шапке списка на компьютере, но словами: на телефоне подсказок при наведении нет
    const home = homeUi.active() ? `<div class="row" style="padding:0 var(--s4) var(--s2);gap:var(--s2)"><button class="btn" style="flex:1" data-act="home-check" data-fid="drawer-check">${ic('cycle')}Проверить папку</button><button class="btn" style="flex:1" data-act="home-clean" data-fid="drawer-clean">${ic('trash')}Освободить место</button></div>` : '';
    const add = `${home}<div style="padding:0 var(--s4) var(--s3)"><button class="btn" style="width:100%" data-act="add-photos" data-fid="drawer-add">${ic('folder')}Выбрать файлы</button></div>`;
    if (!ui.photos.length) return `${hint}<div class="empty-state">${ic('image')}<b>Здесь будут ваши фото</b><span class="hint">JPG, PNG, WebP, NEF. HEIC в этом браузере не открывается</span></div>${add}`;
    const g = photoGrid(cx.usage);
    return `${hint}${g.chips}${g.note ? `<div class="hint" style="padding:0 var(--s4) var(--s2)">${g.note}</div>` : ''}<div class="photos">${g.items}</div>${add}`;
  }

  function drawerSpread(cx) {
    const c = cx.selCell;
    const on = (v) => (v ? '' : ' aria-disabled="true"');
    const acts = c
      ? `<button class="btn" data-act="drawer-replace" data-fid="dr-replace">${ic('image')}Заменить фото</button>${cx.isCover ? '' : `<button class="btn" data-act="swap-cells" data-fid="dr-swap"${on(cx.page.cells.length > 1)}>${ic('swap')}Поменять местами</button>`}<button class="btn danger" data-act="clear" data-fid="dr-clear"${on(c.state !== 'empty')}${tip('clear')}>${ic('trash')}Очистить ячейку</button>`
      : '<span class="hint">Нажмите ячейку на развороте</span>';
    return drawerBox(`${acts}<span class="hint">Раскладку и оформление удобнее менять на компьютере</span>`);
  }

  function drawerText(cx) {
    const rows = cx.isCover
      ? cx.page.texts.filter((x) => !x.disabled).map((x) => ({ id: x.id, name: x.role === 'text' ? 'Текст' : roleName(x.role), text: x.block.text }))
      : (cx.project.spreads[cx.s.cur].texts ?? []).map((b, i) => ({ id: b.id, name: `Текст ${i + 1}`, text: b.text }));
    const list = rows.length
      ? rows.map((x) => `<div class="field"><label for="dt-${esc(x.id)}">${esc(x.name)}</label><input class="inp" id="dt-${esc(x.id)}" value="${esc(x.text)}" maxlength="200" data-dtext="${esc(x.id)}" data-fid="dt-${esc(x.id)}"></div>`).join('')
      : `<div class="empty-state">${ic('text')}<b>Здесь нет текстов</b></div>`;
    return drawerBox(`${list}<span class="hint">Шрифт, размер, цвет и новые надписи — на компьютере</span>`);
  }

  function drawerBook(cx) {
    const p = cx.project;
    return drawerBox(`<div class="field"><label>Название</label><input class="inp" value="${esc(p.title)}" data-field="title" data-fid="book-title" maxlength="80" aria-label="Название книги"></div>
      <div class="field"><label>Формат</label><div class="tipwrap"${tip('format-mobile')}><input class="inp" value="${esc(p.format.replace('x', '×'))}" disabled></div></div>
      <div class="field"><label>Прослойка · разворотов</label><input class="inp" value="${LAYER_NAME[p.layer] ?? p.layer} · ${p.spreads.length}" disabled></div>
      <span class="hint">Прослойку и число разворотов меняют корешок и обложку: это на компьютере</span>
      ${snapsAcc(cx)}
      <button class="btn" data-act="flip" data-fid="flip-book"${tip('flip')}>${ic('flip')}Листать книгу</button>
      <button class="btn" data-act="settings-open" data-fid="settings-m"${settingsBusy() ? ' aria-disabled="true"' : ''}>${ic('settings')}Настройки</button>
      <button class="btn" data-act="tour-start" data-fid="tour-start-m"${tourBusy() ? ' aria-disabled="true"' : ''}>${ic('q')}Показать обучение</button>`);
  }

  function drawerHtmlRaw(cx) {
    const k = ui.drawer;
    if (!k) return '';
    const title = drawerTitle(k, cx);
    const body = { photo: drawerPhoto, spread: drawerSpread, text: drawerText, book: drawerBook }[k](cx);
    return `<div class="dscrim" data-act="drawer-close" data-fid="drawer-scrim"></div><div class="drawer" role="dialog" aria-label="${title}"><span class="grab"></span><div class="dhead"><h2 tabindex="-1" data-fid="drawer-title">${title}</h2>${btn('close', 'close', { id: 'drawer-close' })}</div><div class="pbody">${body}</div></div>`;
  }

  function openDrawer(k) {
    if (screen.splitLayout(sc())) { ui.ltab = k; ui.crop = false; ui.focusFid = `ltab-${k}`; return render(); }   // планшет альбомно: раздел открывается в левой панели
    ui.drawer = k; ui.crop = false; ui.focusFid = 'drawer-title'; render();
  }
  function closeDrawer() { const k = ui.drawer; ui.drawer = null; ui.focusFid = k ? `tab-${k}` : null; render(); }

  const urls = new Map();
  function thumbUrl(id) {
    if (!urls.has(id)) {
      const bm = lib.thumbOf(id);
      const c = document.createElement('canvas');
      c.width = bm.width; c.height = bm.height;
      c.getContext('2d').drawImage(bm, 0, 0);
      urls.set(id, c.toDataURL('image/jpeg', 0.8));
    }
    return urls.get(id);
  }

  // Ориентиры обложки: загибы, безопасная зона, линии корешка, зона штрихкода (дизайн: холст, доска B1).
  function coverGuides(L) {
    const z = L.zones;
    const { w: W, h: H } = L.size;
    const p = (x, y, w, h) => pct(W, H, { x, y, w, h });
    const [s0, s1] = z.spine;
    const flap = z.flapLeft[1];
    const [bx0, bx1] = z.barcode.x;
    const [by0, by1] = z.barcode.y;
    const thin = !z.spineTextAllowed;
    return `<div class="g flap" style="${p(0, 0, flap, H)}"></div><div class="g flap" style="${p(W - flap, 0, flap, H)}"></div><div class="g flap" style="${p(flap, 0, W - 2 * flap, z.flapTopBottomMm)}"></div><div class="g flap" style="${p(flap, H - z.flapTopBottomMm, W - 2 * flap, z.flapTopBottomMm)}"></div>
    <div class="g safe" style="${p(z.safe.x[0], z.safe.y[0], z.safe.x[1] - z.safe.x[0], z.safe.y[1] - z.safe.y[0])}"></div>
    <div class="g page" style="${p(flap, z.flapTopBottomMm, s0 - flap, H - 2 * z.flapTopBottomMm)}"></div><div class="g page" style="${p(s1, z.flapTopBottomMm, W - flap - s1, H - 2 * z.flapTopBottomMm)}"></div><div class="g spine" style="${p(s0, 0, s1 - s0, H)}"></div>
    <div class="tag i z" style="left:${((flap + s0) / 2 / W) * 100}%;top:${((z.flapTopBottomMm + 1) / H) * 100}%;transform:translateX(-50%)">Задняя сторона</div><div class="tag i z" style="left:${((s1 + W - flap) / 2 / W) * 100}%;top:${((z.flapTopBottomMm + 1) / H) * 100}%;transform:translateX(-50%)">Передняя сторона</div>
    <div class="g vline" style="left:${(s0 / W) * 100}%"></div><div class="g vline" style="left:${(s1 / W) * 100}%"></div><div class="g vsafe" style="left:${((s0 + 2) / W) * 100}%"></div><div class="g vsafe" style="left:${((s1 - 2) / W) * 100}%"></div>
    <div class="g barcode" style="${p(bx0, by0, bx1 - bx0, by1 - by0)}"></div><div class="tag w" style="left:${(bx0 / W) * 100}%;top:${((by0 - 9) / H) * 100}%"${tip('barcode', 'top')}>Штрихкод Фабрики</div>
    <div class="tag i" style="left:${((s0 + s1) / 2 / W) * 100}%;top:${(0.8 / H) * 100}%;transform:translateX(-50%)">корешок ${z.spine[1] - z.spine[0]} мм</div>${thin ? `<div class="tag" style="left:${((s0 + s1) / 2 / W) * 100}%;top:45%;transform:translateX(-50%)">Текст на корешке не поместится</div>` : ''}`;
  }

  const floatPill = (r, W, H, inner, label) => {
    const left = ((r.x + r.w / 2) / W) * 100;
    const below = r.y / H < 0.2;
    const top = (below ? (r.y + r.h) / H : r.y / H) * 100;
    // Начальное положение в процентах (до первого замера); точное, с удержанием в границах, ставит placePill().
    return `<div class="pillbar" data-fid="pill" data-ax="${left / 100}" data-ay0="${r.y / H}" data-ay1="${(r.y + r.h) / H}" style="left:${left}%;top:${top}%;transform:translate(-50%,${below ? '12px' : 'calc(-100% - 8px)'})" role="toolbar" aria-label="${label}">${inner}</div>`;
  };

  // Окошко быстрых действий всегда целиком внутри разворота, с отступом PILL_GAP от краёв (ЛОГИКА §44).
  const PILL_GAP = 6;
  function placePill() {
    const el = root.querySelector('.pillbar');
    const box = el?.offsetParent;
    if (!el || !box || el.dataset.ax === undefined) return;
    const W = box.clientWidth; const H = box.clientHeight;
    const w = el.offsetWidth; const h = el.offsetHeight;
    if (!W || !H) return;
    const ay0 = parseFloat(el.dataset.ay0) * H; const ay1 = parseFloat(el.dataset.ay1) * H;
    const up = ay0 - h - 8; const down = ay1 + 12;
    let top;
    if (up >= PILL_GAP) top = up;                       // над ячейкой
    else if (down + h <= H - PILL_GAP) top = down;      // не поместилось сверху — под ячейкой
    else top = Math.min(Math.max(PILL_GAP, up), H - h - PILL_GAP);   // ни там ни там — поверх ячейки, но внутри разворота
    top = Math.max(PILL_GAP, Math.min(top, H - h - PILL_GAP));
    const left = Math.max(PILL_GAP, Math.min(parseFloat(el.dataset.ax) * W - w / 2, W - w - PILL_GAP));
    el.style.transform = 'none';
    el.style.left = `${Math.round(left)}px`;
    el.style.top = `${Math.round(top)}px`;
  }

  function pillHtml(cx, W, H) {
    const c = cx.selCell;
    if (!c || (c.state !== 'photo' && c.state !== 'empty')) return '';
    const b = (n, k, id) => btn(n, k, { cls: 'pill', pos: 'top', id });
    const done = `<button class="btn ok pill icon" data-act="deselect" data-fid="deselect" aria-label="${esc(TP.deselect[0])}"${tip('deselect', 'top')}>${ic('check')}</button>`;
    const split = cx.isCover || isNarrow() ? '' : `${b('split-v', 'split-v', 'split-v')}${b('split-h', 'split-h', 'split-h')}${b('grid', 'split-grid', 'split-grid')}`;
    let inner;
    if (c.state === 'empty') inner = `${split ? `${split}<span class="sepv"></span>` : ''}${done}`;
    else if (ui.crop) inner = `<button class="btn ok pill icon" data-act="crop-done" data-fid="crop-done" aria-label="${esc(TP['crop-done']?.[0] ?? TP.deselect[0])}"${tip('crop-done', 'top')}>${ic('check')}</button>`;
    else inner = `${isNarrow() ? '' : b('crop', 'crop', 'crop')}${b('rotate', 'rotate', 'rotate')}${b('swap', 'swap', 'swap')}${cx.isCover || isNarrow() ? '' : b('text', 'caption', 'caption')}${split ? `<span class="sepv"></span>${split}` : ''}<span class="sepv"></span>${btn('trash', 'clear', { cls: 'pill danger', pos: 'top', id: 'clear' })}${done}`;
    return floatPill(c.rect, W, H, inner, 'Действия с ячейкой');
  }

  // Панель над выбранным текстом: шрифт, размер, выравнивание, цвет, удалить. Всё правится здесь, на холсте.
  function textToolHtml(cx, W, H) {
    const t = cx.selText;
    if (!t || ui.editText === t.id || isNarrow()) return '';   // на узком экране текст не правится
    const b = t.block;
    const tb = (n, k, id, extra = '') => btn(n, k, { cls: 'pill', pos: 'top', id }).replace('<button ', `<button ${extra} `);
    const al = (v, k) => tb(`align-${v}`, k, `text-align`, `data-v="${v}" aria-pressed="${b.align === v}"`).replace('data-fid="text-align"', `data-fid="align-${v}"`);
    const font = `<select class="inp" data-tfont data-fid="tfont" aria-label="${esc(TP['text-font'][0])}"${tip('text-font', 'top')}>${FONTS.map((f) => `<option value="${f.id}"${f.id === b.font ? ' selected' : ''}>${f.id}</option>`).join('')}</select>`;
    const del = t.role === 'text' ? `${btn('trash', 'text-del', { cls: 'pill danger', pos: 'top', id: 'del-text' })}` : '';
    const inner = `${font}<span class="sepv"></span>${tb('minus', 'text-smaller', 'text-smaller')}<span class="tsize">${Math.round(b.sizePt)}</span>${tb('plus', 'text-larger', 'text-larger')}<span class="sepv"></span>${al('left', 'text-left')}${al('center', 'text-center')}${al('right', 'text-right')}<span class="sepv"></span><input class="inp color" type="color" value="${b.color}" data-color="text" data-fid="tcolor" aria-label="${esc(TP['text-color'][0])}"${tip('text-color', 'top')}>${del}<button class="btn ok pill icon" data-act="deselect" data-fid="deselect" aria-label="${esc(TP.deselect[0])}"${tip('deselect', 'top')}>${ic('check')}</button>`;
    return floatPill(t.rect, W, H, inner, 'Действия с текстом');
  }

  // Границы ячеек: полосы для перетаскивания там, где у какой-то ячейки есть край.
  function borderHandles(cx, W, H) {
    if (isNarrow() || cx.isCover || ui.crop) return '';
    const sp = cx.project.spreads[cx.s.cur];
    const g = sp.grid;
    if (!g.cells.length) return '';
    const a = workArea(profile, sp.marginMm);
    const cum = (arr) => arr.reduce((o, x) => (o.push(o[o.length - 1] + x), o), [0]);
    const px = cum(g.cols); const py = cum(g.rows);
    const out = [];
    const segs = (axis, b) => {
      const pos = axis === 'v' ? 'c' : 'r'; const span = axis === 'v' ? 'cs' : 'rs'; const o = axis === 'v' ? 'r' : 'c'; const os = axis === 'v' ? 'rs' : 'cs';
      const iv = g.cells.filter((c) => c[pos] === b || c[pos] + c[span] === b).map((c) => [c[o], c[o] + c[os]]).sort((x, y) => x[0] - y[0]);
      const merged = [];
      for (const v of iv) { const last = merged[merged.length - 1]; if (last && v[0] <= last[1]) last[1] = Math.max(last[1], v[1]); else merged.push([...v]); }
      return merged;
    };
    for (let b = 1; b < g.cols.length; b++) {
      if (sp.gridMode === 'pages' && Math.abs(px[b] - 0.5) < 1e-6) continue;
      segs('v', b).forEach(([r0, r1], i) => {
        const x = a.x + px[b] * a.w; const y0 = a.y + py[r0] * a.h; const y1 = a.y + py[r1] * a.h;
        out.push(`<div class="bh v" data-axis="v" data-b="${b}" data-fid="bh-v${b}-${i}" style="left:${(x / W) * 100}%;top:${(y0 / H) * 100}%;height:${((y1 - y0) / H) * 100}%"${tip('border', 'top')}></div>`);
      });
    }
    for (let b = 1; b < g.rows.length; b++) {
      segs('h', b).forEach(([c0, c1], i) => {
        const y = a.y + py[b] * a.h; const x0 = a.x + px[c0] * a.w; const x1 = a.x + px[c1] * a.w;
        out.push(`<div class="bh h" data-axis="h" data-b="${b}" data-fid="bh-h${b}-${i}" style="top:${(y / H) * 100}%;left:${(x0 / W) * 100}%;width:${((x1 - x0) / W) * 100}%"${tip('border', 'top')}></div>`);
      });
    }
    return out.join('');
  }

  // Ручки размера у выбранного текста и поле правки (двойной щелчок или Enter).
  function textEditHtml(cx, W, H) {
    const t = cx.selText;
    if (!t) return '';
    const r = t.rect;
    const handles = t.vertical || ui.editText === t.id ? '' : [['nw', 0, 0], ['n', 0.5, 0], ['ne', 1, 0], ['e', 1, 0.5], ['se', 1, 1], ['s', 0.5, 1], ['sw', 0, 1], ['w', 0, 0.5]]
      .map(([h, fx, fy]) => `<div class="thandle" data-h="${h}" data-fid="th-${h}" style="left:${((r.x + r.w * fx) / W) * 100}%;top:${((r.y + r.h * fy) / H) * 100}%"></div>`).join('');
    let edit = '';
    if (ui.editText === t.id) {
      const b = t.block;
      const ok = t.fontState === 'ok';
      const fit = ok ? fitBlock(b, { w: r.w, h: r.h }) : { sizePt: b.sizePt, lines: [b.text] };
      const sizeMm = fit.sizePt * PT_MM;
      const pad = Math.max(0, (r.h - fit.lines.length * sizeMm * b.line) / 2);
      edit = `<textarea class="tedit" data-field="inline" data-fid="tedit" aria-label="Текст" style="${pct(W, H, r)};font-family:'${esc(b.font)}',serif;font-size:${(sizeMm / W) * 100}cqw;line-height:${b.line};color:${b.color};text-align:${b.align};letter-spacing:${b.tracking / 1000}em;padding-top:${(pad / W) * 100}cqw">${esc(b.text)}</textarea>`;
    }
    return handles + edit;
  }

  function spreadHtml(cx) {
    const { s, page: L } = cx;
    const { w: W, h: H } = L.size;
    const cells = L.cells.map((c, i) => {
      const sel = s.sel === c.id ? ' sel' : '';
      const crop = sel && ui.crop && c.state === 'photo' ? ' cropping' : '';
      const st = pct(W, H, c.rect);
      const wait = c.state === 'missing' && homeUi.pendingPhoto(c.photo);
      const label = `Ячейка ${i + 1}, ${c.state === 'empty' ? 'пустая' : wait ? 'фото загружается' : c.state === 'missing' ? 'фото не найдено' : 'с фото'}`;
      const common = `data-cell="${esc(c.id)}" role="button" tabindex="0" aria-label="${label}" style="${st}"`;
      if (c.state === 'empty') return `<div class="cell empty${sel}" ${common}><span>${ic('plus')}Перетащите фото или нажмите</span></div>`;
      if (wait) return `<div class="cell loading${sel}" ${common}${tip('cell-loading')}>${ic('cloud')}<span>Загружается…</span></div>`;
      if (c.state === 'missing') return `<div class="cell missing${sel}" ${common}><div>${ic('q')}<br>Фото не найдено<br>${esc(metaOf(c.photo)?.name ?? '')}</div></div>`;
      const q = c.quality !== 'good' ? `<span class="q ${QCLS[c.quality]}"${tip(QTIP[c.quality], 'top')}>${Math.round(c.dpi)} dpi${c.quality === 'blurry' ? ' · размыто' : ''}</span>` : '';
      const rotH = sel && !isNarrow() && !persist.info().readOnly && cx.content?.fit !== 'contain' ? `<button class="rothandle" data-rot-handle data-fid="rot-handle" draggable="false" aria-label="${esc(TP['tilt-handle'][0])}"${tip('tilt-handle', 'top')}>${ic('rotate')}</button>` : '';
      const grid3 = sel && ui.tilting ? '<i class="tgrid" aria-hidden="true"></i>' : '';
      return `<div class="cell${sel}${crop}" draggable="${crop ? 'false' : 'true'}" ${common}>${q}${grid3}${rotH}</div>`;
    }).join('');
    const texts = (L.texts ?? []).filter((t) => !t.disabled).map((t) => `<div class="tbox${s.sel === t.id ? ' sel' : ''}${t.vertical ? ' vertical' : ''}" data-text="${esc(t.id)}" role="button" tabindex="0" aria-label="${t.role === 'text' ? 'Текст' : esc(t.role)}" style="${pct(W, H, t.rect)}"></div>`).join('');
    let g = '';
    if (ui.guides) {
      g = cx.isCover ? coverGuides(L)
        : `<div class="g fold"></div><div class="g trim" style="${pct(W, H, L.guides.trim)}"></div><div class="g safe" style="${pct(W, H, L.guides.safe)}"></div>`;
    }
    if (!cx.isCover && !L.cells.length) {
      const pick = isNarrow() ? '' : `<div style="width:min(100%,640px)">${panelLayoutCards(s)}</div>`;
      return `<div class="spreadwrap"><div class="spread" style="display:grid;place-items:center;background:var(--surface)">${isNarrow() ? '' : `<div class="empty-state"><b>Выберите раскладку</b>${pick}</div>`}</div></div>`;
    }
    const over = cx.selText ? textToolHtml(cx, W, H) : pillHtml(cx, W, H);
    return `<div class="spreadwrap"><div class="spread" style="--spread-bg:${esc(L.bg)};aspect-ratio:${W}/${H}"><canvas aria-hidden="true"></canvas>${cells}${texts}${g}${borderHandles(cx, W, H)}${textEditHtml(cx, W, H)}</div>${over}</div>`;
  }
  const panelLayoutCards = (s) => layoutCards(s.project.spreads[s.cur]).html;

  // «Другая раскладка» (§50.1): состояние считается один раз на правку, разворот и набор фото.
  let rlMemo = { key: '', v: null };
  function relayoutInfo(project, cur) {
    const key = `${project.revision}|${cur}|${ui.photos.length}|${ui.my.length}`;
    if (rlMemo.key !== key) rlMemo = { key, v: relayoutState(project, profile, cur, metaOf, ui.my) };
    return rlMemo.v;
  }
  function relayoutBtn(cx) {
    if (cx.isCover || isNarrow()) return '';
    if (persist.info().readOnly) return `<button class="btn icon ghost" data-fid="relayout" aria-disabled="true" aria-label="${esc(TP.relayout[0])}" data-tip="Книга открыта только для чтения">${ic('cycle')}</button>`;
    const st = relayoutInfo(cx.project, cx.s.cur);
    if (st.state === 'no-photos') return btn('cycle', 'relayout-empty', { id: 'relayout', off: true });
    if (st.state === 'none') return btn('cycle', 'relayout-one', { id: 'relayout', off: true });
    return btn('cycle', 'relayout', { id: 'relayout' });
  }
  function doRelayout() {
    const s = store.get();
    if (s.cur === COVER || persist.info().readOnly) return;
    if (waitText()) return say('info', waitText());
    const r = nextLayout(s.project, profile, s.cur, metaOf, ui.my);
    if (!r.ok) return say('info', r.message);
    store.commit(r.project);
    ui.crop = false;
    ui.banner = { kind: 'info', text: `Раскладка ${r.i} из ${r.k}`, undo: true };
    render();
  }

  // «Заполнить пустые ячейки» (§50.2): строка над списком проверки.
  const fillQueue = () => { const used = usage(store.get().project); return feed().list.filter((p) => !used.has(p.id) && Number.isFinite(p.w) && Number.isFinite(p.h) && p.w > 0 && p.h > 0); };
  function fillRowHtml(project) {
    if (isNarrow() || persist.info().readOnly) return '';
    const n = emptyCells(project).length;
    if (!n || !fillQueue().length) return '';
    return `<div class="fillrow"><b>Пустых ячеек: ${n}</b><button class="btn" data-act="fill-empty" data-fid="fill-empty"${tip('fill-empty')}>Заполнить</button></div>`;
  }
  function doFill() {
    const s = store.get();
    if (persist.info().readOnly) return;
    if (waitText()) return say('info', waitText());
    const r = fillEmpty(s.project, profile, fillQueue(), undefined);
    if (!r.ok) { ui.banner = { kind: 'info', text: r.message }; return render(); }
    store.commit(r.project);
    ui.banner = { kind: 'info', text: `Заполнено ячеек: ${r.filled} из ${r.total}${r.missed ? ` · не подошли по форме: ${r.missed}` : ''}`, undo: true };
    render();
  }

  // Лупа (§50.3): следующее место фото в книге по кругу.
  function findPhoto(id) {
    const s = store.get();
    const places = placesOf(s.project, id);
    if (!places.length) return say('info', 'Этого фото нет в книге');
    const nx = nextPlace(places, { at: s.cur === COVER ? 'cover' : s.cur, sel: s.sel });
    const to = nx.at === 'cover' ? COVER : nx.at;
    ui.crop = false; ui.dialog = null;
    store.patch({ cur: to, sel: nx.cellId });
    const where = nx.at === 'cover' ? 'Обложка' : `Разворот ${nx.at + 1}`;
    ui.banner = { kind: 'info', text: places.length > 1 ? `${where}, место ${nx.i + 1} из ${places.length}` : where };
    if (ui.drawer === 'photo') { ui.drawer = null; ui.focusFid = 'tab-photo'; }
    render();
    fadeSpread();
  }

  function mainHtml(cx) {
    const { s } = cx;
    const n = s.project.spreads.length;
    const min = spreadRange(profile, s.project.layer).min;
    const cantDel = n - 1 < min;
    const label = cx.isCover ? 'Обложка' : `Разворот ${s.cur + 1} из ${n}`;
    const prog = cx.isCover ? 0 : ((s.cur + 1) / n) * 100;
    const gk = (ui.guides ? 'guides-hide' : 'guides-show') + (cx.isCover ? '-cover' : '');
    const del = `<button class="btn icon ghost" data-act="guides-toggle" data-fid="guides" aria-pressed="${ui.guides}" aria-label="${esc(TP[gk][0])}"${tip(gk)}>${ic(ui.guides ? 'grid' : 'gridoff')}</button>` + relayoutBtn(cx) + btn('eye', 'preview', { id: 'preview' }) + (cx.isCover ? '' : btn('copy', 'dup', { id: 'dup', tour: 'dup' }) + btn('trash', cantDel ? 'del-min' : 'del-spread', { cls: 'danger', id: 'del-spread', off: cantDel }));
    const c1 = s.cur + 1;
    const head = cx.isCover ? `<div class="sheadbar"><b>Обложка</b><small>корешок ${cx.project.cover.spineMm} мм</small></div>` : `<div class="sheadbar"><b>Разворот ${c1}</b><small>из ${n} · страницы ${c1 * 2 - 1}–${c1 * 2}</small></div>`;
    const arrows = `<button class="arrow l" data-act="prev" data-fid="prev" aria-label="${esc(TP.prev[0])}"${s.cur === COVER ? ' aria-disabled="true"' : ''}${tip('prev', 'right')}>${ic('back')}</button><button class="arrow r" data-act="next" data-fid="next" aria-label="${esc(TP.next[0])}"${s.cur === n - 1 ? ' aria-disabled="true"' : ''}${tip('next', 'left')}>${ic('forward')}</button>`;
    const top = isNarrow()
      ? `<div class="float top" role="toolbar" aria-label="Разворот">${btn('back', 'prev', { id: 'prev', off: s.cur === COVER })}<span class="cnt">${label}</span><span class="prog"><i style="width:${prog}%"></i></span>${btn('forward', 'next', { id: 'next', off: s.cur === n - 1 })}${del}</div>`
      : `${head}${arrows}<div class="float top" role="toolbar" aria-label="Разворот">${del}</div>`;
    return `<section class="main" aria-label="${cx.isCover ? 'Обложка' : 'Разворот'}">${top}${spreadHtml(cx)}</section>`;
  }

  // Предпросмотр (§2, §22.10): только чтение, без линий, рамок и подсказок; пустые ячейки не рисуются (как на печати).
  function previewHtml(cx) {
    const { s, page: L } = cx;
    const n = s.project.spreads.length;
    const { w: W, h: H } = L.size;
    const title = cx.isCover ? 'Обложка' : `Разворот ${s.cur + 1} из ${n}`;
    const texts = (L.texts ?? []).filter((t) => !t.disabled).map((t) => `<div class="tbox${t.vertical ? ' vertical' : ''}" aria-hidden="true" style="${pct(W, H, t.rect)}"></div>`).join('');
    const arrows = `<button class="arrow l" data-act="prev" data-fid="prev" aria-label="${esc(TP.prev[0])}"${s.cur === COVER ? ' aria-disabled="true"' : ''}${tip('prev', 'right')}>${ic('back')}</button><button class="arrow r" data-act="next" data-fid="next" aria-label="${esc(TP.next[0])}"${s.cur === n - 1 ? ' aria-disabled="true"' : ''}${tip('next', 'left')}>${ic('forward')}</button>`;
    return `<section class="pvw" aria-label="Предпросмотр"><div class="pvhead"><span class="pvt">${ic('eye')}<b>Предпросмотр · ${title}</b></span>${isNarrow() ? '' : '<span class="pvk"><kbd>Esc</kbd> вернуться к правке</span>'}${btn('close', 'close', { id: 'preview-close' })}</div>
      <div class="pvbody"><div class="spreadwrap" style="--pv-k:${W / H}"><div class="spread" style="--spread-bg:${esc(L.bg)};aspect-ratio:${W}/${H}"><canvas aria-hidden="true"></canvas>${texts}</div></div>${arrows}</div>
      <p class="hint pvhint">Направляющие и подсказки скрыты, правок нет. Стрелки ← → листают развороты</p></section>`;
  }

  function filmHtml(cx) {
    const { s } = cx;
    const byAt = new Map();
    for (const it of cx.checks) {
      if (it.level === 'tip') continue;
      const cur = byAt.get(it.where.at);
      if (it.level === 'error' || !cur) byAt.set(it.where.at, it.level);
    }
    const dot = (at) => (byAt.has(at) ? `<i class="dot ${byAt.get(at) === 'error' ? 'bad' : ''}"${tip(byAt.get(at) === 'error' ? 'dot-bad' : 'dot-warn', 'top')}></i>` : '');
    const cover = `<button class="thumb cover" data-go="${COVER}" data-fid="go-cover"${s.cur === COVER ? ' aria-current="true"' : ''} aria-label="Обложка"><span class="box"><canvas data-film="${COVER}"></canvas>${dot('cover')}</span><span class="n">Обложка</span></button>`;
    const movable = s.project.spreads.length > 1;
    const thumbs = s.project.spreads.map((_, i) => `<button class="thumb" data-go="${i}" data-fid="go-${i}"${movable ? ` data-sort${tip('spread-move', 'top')}` : ''}${s.cur === i ? ' aria-current="true"' : ''} aria-label="Разворот ${i + 1}"><span class="box"><canvas data-film="${i}"></canvas>${dot(i)}</span><span class="n">${i + 1}</span></button>`).join('');
    return `<nav class="film" aria-label="Развороты">${cover}${thumbs}<button class="thumb add" data-act="add-spread" data-fid="add-spread" aria-label="${esc(TP['add-spread'][0])}"${tip('add-spread', 'top')}><span class="box">${ic('plus')}</span><span class="n">&nbsp;</span></button></nav>`;
  }

  /* ---------- диалоги ---------- */
  function dialogHtmlRaw(cx) {
    const d = ui.dialog;
    if (!d) return '';
    if (d.kind === 'spine') {
      const { plan } = d;
      const delta = plan.deltaPx == null ? 'Зоны' : `Обложка станет ${plan.deltaPx > 0 ? 'шире' : 'уже'} на ${Math.abs(plan.deltaPx)} px; зоны`;
      return `<div class="scrim" data-act="dlg-cancel-bg"><div class="dialog" role="dialog" aria-modal="true" aria-label="Изменить корешок"><div class="dh"><h3>Изменить корешок?</h3>${btn('close', 'close', { id: 'dlg-cancel' })}</div>
        <div class="db"><p style="margin:0">Корешок станет ${plan.spineTo} мм (был ${plan.spineFrom}). ${delta} и корешок пересчитаются.</p>${cx.project.cover.template === 'ready' ? `<p style="margin:var(--s2) 0 0">Готовая обложка рассчитана на корешок ${plan.spineFrom} мм; нужен новый файл или подгонка в рамке.</p>` : ''}${d.snapNote ? `<p style="margin:var(--s2) 0 0">${esc(d.snapNote)}</p>` : ''}</div>
        <div class="df"><button class="btn" data-act="dlg-cancel" data-fid="dlg-cancel2">Отмена</button><button class="btn primary" data-act="dlg-ok" data-fid="dlg-ok" data-primary>Изменить</button></div></div></div>`;
    }
    if (d.kind === 'tour-ask') {
      return `<div class="scrim"><div class="dialog" role="dialog" aria-modal="true" aria-label="Хотите пройти обучение?"><div class="dh"><h3>Хотите пройти обучение?</h3>${btn('close', 'close', { id: 'dlg-cancel' })}</div>
        <div class="db"><span style="font-size:var(--fs-sm)">Покажем за минуту, где что лежит. Книга при этом не меняется</span><div class="tour-ask-steps"><span>Фото</span><span>Разворот</span><span>Инструменты</span><span>Лента</span><span>Проверка и печать</span></div><span class="hint">Позже обучение можно запустить ${isNarrow() ? 'в «Книга» → «Показать обучение»' : 'кнопкой «?» в шапке'}</span></div>
        <div class="df"><button class="btn" data-act="tour-no" data-fid="dlg-cancel2">Не сейчас</button><button class="btn primary" data-act="tour-yes" data-fid="dlg-ok" data-primary>Пройти обучение</button></div></div></div>`;
    }
    if (d.kind === 'news') return newsHtml(d, isNarrow());
    if (d.kind === 'confirm') return confirmHtml(d);
    if (d.kind === 'format') return formatHtml(d);
    if (d.kind === 'autobuild') return autobuildHtml(d);
    if (d.kind === 'delspread') return delSpreadHtml(d);
    if (d.kind === 'restore') return restoreHtml(d);
    if (d.kind === 'share') return shareHtml(d);
    if (d.kind === 'home') return homeUi.html(d);
    if (d.kind === 'save' || d.kind === 'copy') return saveUi.html(d);
    if (d.kind === 'print') return print.html();
    if (d.kind === 'export') return exp.html();
    if (d.kind === 'trial') return trial.active() ? trial.html(dlgShell) : '';
    if (d.kind === 'version') return versionHtml(d);
    if (d.kind === 'hub') return projects.html(d);
    if (d.kind === 'yd') return ydb.html(d);
    if (d.kind === 'new') return newBookHtml(d);
    if (d.kind === 'mylayout') return myLayoutHtml(d);
    if (d.kind === 'preset') return presetHtml(d);
    if (d.kind === 'settings') return settings.html();
    if (d.kind === 'ydlink') return ydLinkHtml(d);
    if (d.kind === 'openerr') {
      return `<div class="scrim" data-act="dlg-cancel-bg"><div class="dialog" role="dialog" aria-modal="true" aria-label="Книга не открылась"><div class="dh"><h3>Книга не открылась</h3>${btn('close', 'close', { id: 'dlg-cancel' })}</div>
        <div class="db"><div class="banner bad">${ic('warn')}<span class="t">${esc(d.text)}</span></div>${d.name ? `<span class="hint">${esc(d.name)}</span>` : ''}</div>
        <div class="df"><button class="btn" data-act="dlg-cancel" data-fid="dlg-cancel2">Закрыть</button><button class="btn primary" data-act="open-file" data-fid="dlg-ok" data-primary>Открыть другой файл</button></div></div></div>`;
    }
    return `<div class="scrim" data-act="dlg-cancel-bg"><div class="dialog wide" role="dialog" aria-modal="true" aria-label="Проверка перед печатью"><div class="dh"><h3>Проверка перед печатью</h3>${btn('close', 'close', { id: 'dlg-cancel' })}</div><div class="db">${checksList(cx.checks, 'chk', true)}</div></div></div>`;
  }

  // Окно «Сменить формат?» (ЛОГИКА §23.3, доска N1).
  function formatHtml(d) {
    const { plan: pl } = d;
    const kv = (a, b) => `<dt>${a}</dt><dd>${b}</dd>`;
    const LAY = { none: 'без', '1mm': '1 мм', '2mm': '2 мм' };
    const rows = kv('Формат', `${pl.from.label} → ${pl.to.label}`)
      + kv('Разворот', `${pl.from.spreadMm.join('×')} → ${pl.to.spreadMm.join('×')} мм`)
      + kv('Обложка', `${pl.from.coverPx ? pl.from.coverPx.join('×') : '—'} → ${pl.to.coverPx.join('×')} px`)
      + kv('Корешок', `${pl.from.spine} → ${pl.to.spine} мм`)
      + (pl.layerReset ? kv('Прослойка', `${LAY[pl.from.layer]} → ${LAY[pl.to.layer]}`) : '');
    const notes = [
      pl.photos ? `Фото подгонятся под новые пропорции: ${pl.photos}. Исходные файлы не меняются, кадр можно поправить вручную` : '',
      pl.layerReset ? `Прослойка ${LAY[pl.from.layer]} будет сброшена: в ${pl.to.label} её нет` : '',
      pl.rebuilt ? `Раскладка перестроится на ${pl.rebuilt} ${plural(pl.rebuilt, 'развороте', 'разворотах', 'разворотах')}: ячейки получались меньше 20 мм` : '',
      pl.moved ? `Тексты сдвинутся вместе с книгой: ${pl.moved}` : '',
      pl.ready ? 'Готовая обложка: нужен файл другого размера, предупреждение W11 покажет, как вписать' : '',
      snapLine(`До смены формата на ${pl.to.label}`, 'сменой', true),
    ].filter(Boolean);
    const err = d.error ? `<div class="banner bad">${ic('warn')}<span class="t">${esc(d.error)}</span></div>` : '';
    const body = `${err}<dl class="kv">${rows}</dl>${notes.length ? `<ul style="margin:0;padding-left:var(--s4);display:flex;flex-direction:column;gap:var(--s1);font-size:var(--fs-sm)">${notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}<p class="hint" style="margin:0">Отменить смену можно одним шагом</p>`;
    const foot = `<button class="btn" data-act="dlg-cancel" data-fid="dlg-cancel2">Отмена</button><button class="btn primary" data-act="${d.error ? 'dlg-cancel' : 'dlg-ok'}" data-fid="dlg-ok" data-primary${d.error ? ' aria-disabled="true"' : ''}>Сменить формат</button>`;
    return dlgShell(`Сменить формат на ${pl.to.label}?`, body, foot);
  }

  // Смена формата одной записью истории; автофокус считается по миниатюрам (ЛОГИКА §23.4–23.8).
  async function changeFormat(id) {
    if (waitText()) return say('info', waitText());
    const s = store.get();
    const to = resolve(id);
    if (!to) return say('warn', 'Формат не найден');
    const r = applyFormatChange(s.project, profile, to, { focusOf: (pid) => lib.focusOf(pid), photos: (pid) => metaOf(pid) });
    if (!r.ok) {
      ui.dialog = { kind: 'format', plan: planFormatChange(s.project, profile, to), run: () => changeFormat(id), error: r.message };
      return render();
    }
    const st = r.stats;
    const snapRes = await autoSnap({ kind: 'format', label: r.project.format.replace('x', '×') });   // снимок до записи изменений (§25.2)
    if (store.get().project !== s.project) return say('warn', 'Книга изменилась. Повторите смену формата');
    store.commit(r.project); store.patch({ sel: null });
    ui.crop = false;
    const parts = [`Формат теперь ${r.project.format.replace('x', '×')}`, `фото подогнаны: ${st.photos}`];
    if (st.rebuilt.length) parts.push(`Раскладка перестроена: ${st.rebuilt.length} ${plural(st.rebuilt.length, 'разворот', 'разворота', 'разворотов')}`);
    if (st.freed.length) parts.push(returned(st.freed.length));
    if (st.lowQuality) parts.push(`У ${st.lowQuality} фото разрешение ниже нормы`);
    if (st.noFocus) parts.push(`Главное в кадре не найдено у ${st.noFocus} фото: взят центр`);
    if (!snapRes.ok) parts.push(autoFailText(snapRes.code));
    ui.banner = { kind: snapRes.ok ? 'ok' : 'warn', text: parts.join(' · '), undo: true, undoLabel: 'Вернуть' };
    ui.focusFid = null;
    render();
  }

  // Список замечаний: общий для окна проверки и шага «Проблемы» при сохранении.
  function checksList(items, pfx = 'chk', fill = false) {
    const where = (it) => `data-act="goto" data-at="${it.where.at}"${it.where.cell ? ` data-cell-id="${esc(it.where.cell)}"` : ''}${it.where.text ? ` data-text-id="${esc(it.where.text)}"` : ''}`;
    const LV = { error: ['p', 'lv-error'], warn: ['w', 'lv-warn'], tip: ['i', 'lv-tip'] };
    const row = fill ? fillRowHtml(store.get().project) : '';
    return row + (items.length
      ? `<ul class="list">${items.map((it, k) => `<li><span class="lv ${LV[it.level][0]}" tabindex="0"${tip(LV[it.level][1])}>${LEVELS[it.level]}</span><button class="btn ghost tx" ${where(it)} data-fid="${pfx}-${k}" style="justify-content:flex-start;white-space:normal;text-align:left;flex:1">${esc(it.text)}</button></li>`).join('')}</ul>`
      : `<div class="empty-state">${ic('check')}<b>Замечаний нет</b></div>`);
  }

  const dlgShell = (title, body, foot, wide = false, close = true) => `<div class="scrim"${close ? ' data-act="dlg-cancel-bg"' : ''}><div class="dialog${wide ? ' wide' : ''}" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="dh"><h3>${esc(title)}</h3>${close ? btn('close', 'close', { id: 'dlg-cancel' }) : ''}</div><div class="db">${body}</div><div class="df">${foot}</div></div></div>`;

  // Общее окно «Да / Нет» (§36): title, text, hint (необязательно), yes, no; run — что сделать по «yes». Esc, ✕ и «no» ничего не меняют.
  function confirmHtml(d) {
    return dlgShell(d.title,
      `<p style="margin:0">${esc(d.text)}</p>${d.hint ? `<p class="hint" style="margin:0">${esc(d.hint)}</p>` : ''}`,
      `<button class="btn" data-act="dlg-cancel" data-fid="dlg-cancel2">${esc(d.no)}</button><button class="btn primary" data-act="dlg-ok" data-fid="dlg-ok" data-primary>${esc(d.yes)}</button>`);
  }

  // Какую версию открыть (ЛОГИКА §11): автосохранение новее файла.
  function versionHtml(d) {
    const { file, browser, diverged } = d.offer;
    const n = (pr) => `${pr.spreads.length} ${plural(pr.spreads.length, 'разворот', 'разворота', 'разворотов')}`;
    const lead = diverged ? 'Правки есть и в браузере, и в файле. Какую версию открыть?' : `В браузере есть более новая версия книги (${whenText(browser.savedAt)}). Открыть её или файл?`;
    return dlgShell('Какую версию открыть?',
      `<p style="margin:0">${lead}</p><div class="cards"><div class="card" aria-pressed="true" style="padding:var(--s3)"><span class="t">Новая из браузера</span><small class="hint">${whenText(browser.savedAt)} · ${n(browser.project)}</small></div><div class="card" style="padding:var(--s3)"><span class="t">Файл</span><small class="hint">${whenText(file.savedAt)} · ${n(file.project)}</small></div></div><p class="hint" style="margin:0">Другая версия сохранится как «Копия до восстановления» в недавних.</p>`,
      `<button class="btn" data-act="ver-pick" data-v="file" data-fid="ver-file">Файл</button><button class="btn primary" data-act="ver-pick" data-v="browser" data-fid="ver-browser" data-primary>Новую из браузера</button>`);
  }

  // Новая книга (ЛОГИКА §4, доска C1): название, формат, прослойка, число разворотов; корешок считается сразу.
  function newBookHtml(d) {
    const np = resolve(d.format) ?? profile;
    const c = checkNewBook(np, d);
    const unsaved = !persist.info().idbOk && persist.info().dirtyFile;
    const layerBtn = ([v, text]) => (np.spineMmByPages.maxSpreads[v] === undefined
      ? `<button data-act="nb-layer" data-v="${v}" data-fid="nb-layer-${v}" aria-pressed="false" aria-disabled="true"${tip('layer-na', 'top')}>${text}</button>`
      : `<button data-act="nb-layer" data-v="${v}" data-fid="nb-layer-${v}" aria-pressed="${d.layer === v}">${text}</button>`);
    const layerSeg = `<div class="seg" role="group" aria-label="Прослойка" style="align-self:flex-start">${[['none', 'Без'], ['1mm', '1 мм'], ['2mm', '2 мм']].map(layerBtn).join('')}</div>`;
    const formats = `<div class="fmtpick" role="radiogroup" aria-label="Формат">${formatList(catalog).map((f) => `<button role="radio" aria-checked="${f.id === d.format}" tabindex="${f.id === d.format ? 0 : -1}" data-act="nb-format" data-v="${f.id}" data-fid="nb-format-${f.id}"><i style="width:${f.trimMm[0] * 0.16}px;height:${f.trimMm[1] * 0.16}px"></i>${f.label.replace('x', '×')}</button>`).join('')}</div>`;
    const count = `<input class="inp${c.ok ? '' : ' err'}" value="${esc(d.count)}" inputmode="numeric" maxlength="3" autocomplete="off" aria-label="Число разворотов" data-nb="count" data-fid="nb-count"${c.ok ? '' : ' aria-invalid="true"'} aria-describedby="nb-hint">`;
    const body = `<div class="field"><label for="nb-title">Название</label><input class="inp" id="nb-title" value="${esc(d.title)}" maxlength="80" autocomplete="off" data-nb="title" data-fid="nb-title" data-autofocus></div>
      <div class="field">${lblh('Формат', 'format')}${formats}</div>
      <div class="field">${lblh('Прослойка', 'layer')}${layerSeg}</div>
      <div class="field">${lblh('Число разворотов', 'spreads')}${count}<span class="hint${c.ok ? '' : ' err'}" id="nb-hint" role="${c.ok ? 'status' : 'alert'}">${esc(c.ok ? c.hint : c.error)}</span>${c.ok ? `<span class="hint">${esc(c.spreadHint)}</span>` : ''}</div>
      ${unsaved ? `<div class="banner warn">${ic('warn')}<span class="t">Текущая книга не записана в файл и в браузере не хранится. Сохраните её, иначе правки пропадут</span></div>` : ''}`;
    const create = c.ok
      ? '<button class="btn primary" data-act="nb-create" data-fid="nb-create">Создать</button>'
      : `<button class="btn primary disabled" aria-disabled="true" data-fid="nb-create"${tip('create-off', 'top')}>Создать</button>`;
    return dlgShell('Новая книга', body, `<button class="btn" data-act="dlg-cancel" data-fid="dlg-cancel2">Отмена</button>${create}`);
  }

  // Сохранить раскладку (§32.2): поле «Название», «Название занято» и прочие отказы показываются под полем, окно не закрывается.
  function myLayoutHtml(d) {
    const body = `<div class="field"><label for="my-name">Название</label><input class="inp${d.err ? ' err' : ''}" id="my-name" value="${esc(d.name)}" maxlength="${NAME_MAX}" autocomplete="off" data-myname data-fid="my-name" data-autofocus${d.err ? ' aria-invalid="true"' : ''} aria-describedby="my-hint"><span class="hint${d.err ? ' err' : ''}" id="my-hint" role="${d.err ? 'alert' : 'status'}">${esc(d.err ?? 'Сохранится форма сетки, без фото. До 24 знаков')}</span></div>`;
    return dlgShell('Сохранить раскладку', body, '<button class="btn" data-act="dlg-cancel" data-fid="dlg-cancel2">Отмена</button><button class="btn primary" data-act="my-ok" data-fid="my-ok">Сохранить</button>');
  }

  // Запись коллекции: нет доступа к хранилищу — раскладки остаются в памяти страницы, человек об этом знает (§32.4).
  function myCommit(list, okText, extra = {}) {
    ui.my = list;
    const wrote = writeLayouts(tourStorage, list);
    ui.banner = wrote ? { kind: 'ok', text: okText, ...extra } : { kind: 'warn', text: 'Браузер не даёт сохранить раскладку. Она пока живёт только в этом окне', ...extra };
  }
  function mySave() {
    const d = ui.dialog;
    if (d?.kind !== 'mylayout') return;
    const s = store.get();
    const r = addLayout(ui.my, s.project.spreads[s.cur].grid, d.name, newLayoutId());
    if (!r.ok) { d.err = r.message; ui.focusFid = 'my-name'; return render(); }
    ui.dialog = null;
    myCommit(r.list, `Раскладка «${r.item.name}» сохранена`);
    render();
  }
  function myDelete(id) {
    const r = removeLayout(ui.my, id);
    if (!r.ok) return;
    ui.myUndo = { item: r.item, index: r.index };
    myCommit(r.list, `Раскладка «${r.item.name}» удалена`, { action: { act: 'my-restore', label: 'Вернуть' } });
    render();
  }
  function myRestore() {
    const u = ui.myUndo;
    ui.myUndo = null;
    if (!u) return;
    const r = restoreLayout(ui.my, u.item, u.index);
    if (!r.ok) return say('warn', r.message);
    myCommit(r.list, `Раскладка «${u.item.name}» возвращена`);
    render();
  }

  /* ---------- свои пресеты цвета (§46) ---------- */
  const COLOR_LABEL = { ...Object.fromEntries(COLOR_TOOLS.flatMap(([, rows]) => rows.map(([k, l]) => [k, l]))), bw: 'Чёрно-белое' };
  function presetHtml(d) {
    const sm = presetSummary(d.values, COLOR_LABEL, colorFmt);
    const body = `<div class="field"><label for="pr-name">Название</label><input class="inp${d.err ? ' err' : ''}" id="pr-name" value="${esc(d.name)}" maxlength="${NAME_MAX}" autocomplete="off" data-prname data-fid="pr-name" data-autofocus${d.err ? ' aria-invalid="true"' : ''} aria-describedby="pr-hint"><span class="hint${d.err ? ' err' : ''}" id="pr-hint" role="${d.err ? 'alert' : 'status'}">${esc(d.err ?? 'До 24 знаков. Сохранятся только значения цвета, не фото и не кадр')}</span></div><div class="banner info">${ic('info')}<span class="t">Сохранится: ${sm.count} из ${sm.total} значений. ${esc(sm.text)}</span></div><span class="hint">Пресеты живут в этом браузере. Если очистить данные браузера, они пропадут; в готовых книгах цвет остаётся</span>`;
    return dlgShell('Сохранить пресет цвета', body, '<button class="btn" data-act="dlg-cancel" data-fid="dlg-cancel2">Отмена</button><button class="btn primary" data-act="preset-ok" data-fid="preset-ok">Сохранить</button>');
  }
  // Запись коллекции: нет доступа к хранилищу — пресеты остаются в памяти страницы, человек об этом знает (§46.5).
  function presetCommit(list, okText, extra = {}) {
    ui.presets = list;
    const wrote = writePresets(tourStorage, list);
    ui.presetErr = wrote ? null : 'Браузер не даёт сохранить пресет. Он пока живёт только в этом окне';
    ui.banner = { kind: 'ok', text: okText, ...extra };
  }
  function presetOpen() {
    const c = selectedCell();
    if (!c || c.state !== 'photo' || persist.info().readOnly) return;
    const values = colorOf(store.get().project, c.photo) ?? {};
    ui.dd = false;
    ui.dialog = { kind: 'preset', name: nextPresetName(ui.presets), err: null, values: { ...values } };
    ui.focusFid = 'pr-name';
    render();
  }
  function presetSave() {
    const d = ui.dialog;
    if (d?.kind !== 'preset') return;
    const r = addPreset(ui.presets, d.values, d.name, newPresetId());
    if (!r.ok) { d.err = r.message; ui.focusFid = 'pr-name'; return render(); }
    ui.dialog = null;
    presetCommit(r.list, `Пресет «${r.item.name}» сохранён`);
    ui.focusFid = 'dd-t-style';
    render();
  }
  function presetApply(id) {
    const c = selectedCell(); const p = ui.presets.find((x) => x.id === id);
    if (!c || c.state !== 'photo' || !p || persist.info().readOnly) return;
    ui.dd = false; ui.focusFid = 'dd-t-style';
    const cur = colorOf(store.get().project, c.photo) ?? {};
    const keep = ui.settings.keepExpWb;   // §48.2: экспозиция и баланс белого остаются у фото
    if (matchPreset(cur, [p], keep ? KEEP_KEYS : [])) return render();   // уже равно пресету: шага истории нет (§46.4)
    return setPhotoValues(c.photo, presetValues(p.v, cur, keep), false);
  }
  function presetDelete(id) {
    if (persist.info().readOnly) return;
    const r = removePreset(ui.presets, id);
    if (!r.ok) return;
    ui.presetUndo = { item: r.item, index: r.index };
    presetCommit(r.list, `Пресет «${r.item.name}» удалён`, { action: { act: 'preset-restore', label: 'Вернуть' } });
    ui.focusFid = ui.presets.length ? 'dd-first' : 'dd-t-style';
    render();
  }
  function presetRestore() {
    const u = ui.presetUndo;
    ui.presetUndo = null;
    if (!u) return;
    const r = restorePreset(ui.presets, u.item, u.index);
    if (!r.ok) return say('warn', r.message);
    presetCommit(r.list, `Пресет «${u.item.name}» возвращён`);
    render();
  }
  // Выпадающий список «Стиль» (§47): открыть/закрыть; при открытии фокус на выбранную строку, иначе на первую.
  function ddToggle() {
    const c = selectedCell();
    if (!c || c.state !== 'photo') return;
    ui.dd = !ui.dd; ui.ddPhoto = c.photo;
    ui.focusFid = ui.dd ? 'dd-cur' : 'dd-t-style';
    render();
    if (ui.dd && !root.querySelector('[data-fid="dd-cur"]')) root.querySelector('[data-fid="dd-first"]')?.focus();
  }

  // Листалка (§19): снимок книги на момент открытия; книга закрыта, если на экране обложка, иначе раскрыта на текущем развороте.
  function openFlip() {
    if (ui.viewer?.open || ui.first) return;
    const s = store.get();
    ui.viewer = openViewer({
      profile, project: s.project, startPos: s.cur === COVER ? 0 : s.cur + 1,
      layoutOf, lib, fonts, metaOf,
      onClose: () => { ui.viewer = null; render(); },
      onPickFolder: () => pickFolder(),
    });
  }

  async function createBook() {
    const d = ui.dialog;
    if (d?.kind !== 'new') return;
    const r = buildNewBook(resolve(d.format) ?? profile, d);
    if (!r.ok) return render();
    await persist.openNew(r.project);
    ui.dialog = null; ui.crop = false; ui.ltab = 'book'; ui.first = false;
    ui.banner = { kind: 'ok', text: `Создана книга «${r.project.title}»` };
    render();
  }

  /* ---------- отрисовка ---------- */
  function render() {
    // Первый вход (§24.1): вопрос один раз, когда нет другого окна, экран «Первый запуск» уже позади и нет записи в хранилище.
    if (ui.booted && shouldAsk({ storage: tourStorage, first: ui.first, busy: tourBusy(), tourOn: tour.active(), asked: ui.tourAsked })) { ui.tourAsked = true; ui.dialog = { kind: 'tour-ask' }; }
    if (ui.booted) whatsNew.check();   // «Что нового» после обновления (§53.4): один раз, когда экран свободен
    const hideAt = `${store.get().cur}|${store.get().sel}`;
    if (ui.colorHideAt !== hideAt) { ui.colorHideAt = hideAt; ui.colorHide = null; }   // «Скрыть» действует, пока выбрано то же фото на том же развороте
    homeUi.sync();
    if (ui.booted && !ui.first && location.hash === '#/projects') projects.setHash(false);
    const bk = persist.info();
    if (!ui.first && bk.idbOk && ui.snaps.for !== bk.id) { Object.assign(ui.snaps, { for: bk.id, list: [], loaded: false, ask: null, edit: null, msg: null }); refreshSnaps(); }
    lib.syncDevs(Object.keys(store.get().project.devs ?? {}));
    const cx = context();
    const keep = { rail: root.querySelector('.photos')?.scrollTop ?? 0, lbody: root.querySelector('.rail .pbody')?.scrollTop ?? 0, panel: root.querySelector('.panel .pbody')?.scrollTop ?? 0, film: root.querySelector('.film')?.scrollLeft ?? 0 };
    const focus = document.activeElement?.dataset?.fid;
    const x = sc();
    const narrow = x.narrow;
    const editing = !ui.first && !ui.preview;   // раскладки редактора (low, split, lmin, dr) не касаются списка книг и предпросмотра
    const split = editing && screen.splitLayout(x);
    if (!narrow || split) ui.drawer = null;
    // Раздел левой панели: на планшете альбомно — четыре раздела шторки, иначе пять разделов компьютера
    if (split && !SPLIT_TABS.some((t) => t[0] === ui.ltab)) ui.ltab = ui.ltab === 'layout' || ui.ltab === 'bg' ? 'spread' : 'photo';
    if (!split && ui.ltab === 'spread') ui.ltab = 'layout';
    applyScale();
    if (narrow) ui.only = false;
    onlyOn = editing && !!ui.only;
    noProps = editing && !narrow && (onlyOn || (x.tv && !cx.selCell) || pmin());   // «ТВ»: правая панель выезжает при выборе ячейки (§60.13, п.5); «Только холст» и свёрнутая панель её прячут
    const sideOpen = split ? !!cx.selCell : x.cls === 'low' && !!ui.drawer;
    root.className = `app${narrow ? ' narrow' : ''} sz-${editing || x.cls !== 'low' ? x.cls : 'm'}${x.land ? ' sz-land' : ''}${split ? ' sz-split' : ''}${x.tv ? ' sz-tv' : ''}${editing && lminOn() ? ' lmin' : ''}${editing && sideOpen ? ' sz-dr' : ''}${noProps ? ' no-panel' : ''}${onlyOn ? ' only' : ''}`;
    paneApply();
    root.style.setProperty('--spread-ar', `${profile.spread.mm[0]}/${profile.spread.mm[1]}`);
    root.style.setProperty('--spread-k', String(spreadAspect(profile)));
    root.classList.toggle('first', ui.first);
    root.classList.toggle('previewing', !!ui.preview && !ui.first);
    if (ui.preview && !ui.first) morph(root, previewHtml(cx) + dialogHtml(cx)); else morph(root, ui.first ? projects.topHtml() + bannerHtml() + projects.pageHtml() + dialogHtml(cx) : topbar(cx) + bannerHtml() + (narrow && !split || onlyOn ? '' : railHtml(cx) + (narrow ? '' : paneEdgesHtml())) + mainHtml(cx) + (onlyOn ? '' : filmHtml(cx)) + (split ? propsSideHtml(cx) : narrow ? miniTabsHtml(cx) + drawerHtml(cx) : noProps ? '' : rightPanelHtml(cx).replace('</h2></div>', `</h2>${foldPropsBtn()}</div>`)) + (narrow ? '' : floatsHtml()) + dialogHtml(cx));
    const q = (sel) => root.querySelector(sel);
    if (q('.photos')) q('.photos').scrollTop = keep.rail;
    if (q('.rail .pbody')) q('.rail .pbody').scrollTop = keep.lbody;
    if (q('.panel .pbody')) q('.panel .pbody').scrollTop = keep.panel;
    if (q('.film')) q('.film').scrollLeft = keep.film;
    if (focus && document.activeElement?.dataset?.fid !== focus) root.querySelector(`[data-fid="${CSS.escape(focus)}"]`)?.focus();
    if (ui.focusFid) { root.querySelector(`[data-fid="${CSS.escape(ui.focusFid)}"]`)?.focus(); ui.focusFid = null; }
    if (ui.dialog && !ui.dialog.focused) {
      ui.dialog.focused = true;
      if (!document.activeElement?.matches?.('.dialog input.inp')) (q('.dialog [data-autofocus]') ?? q('.dialog [data-primary]') ?? q('.dialog .btn'))?.focus();   // пока вводят в поле, фокус у него
    }
    root.classList.toggle('has-dialog', !!ui.dialog);
    revealCurrent();
    paint();
    placePill();
    panePlace();
    fitTop();
    loadPreviews();
    tour.place();
  }

  // Шапка (ЛОГИКА §60.13, п.4): плашка с размерами остаётся, обычное «Сохранено…» скрывается, когда не помещается целиком. Тревожные состояния не скрываются.
  function fitTop() {
    const st = root.querySelector('.topbar .savestate');
    if (!st || st.classList.contains('warn') || st.classList.contains('bad') || st.querySelector('.btn')) return;
    st.classList.remove('cut');
    if (screen.savestateCut(st.scrollWidth, st.clientWidth)) st.classList.add('cut');
  }

  // Лента разворотов подкручивается, только если текущий разворот вышел за её край (лишняя прокрутка прячет подсказки).
  function revealCurrent() {
    const film = root.querySelector('.film');
    const cur = film?.querySelector('[aria-current]');
    if (!cur) return;
    const f = film.getBoundingClientRect(); const c = cur.getBoundingClientRect();
    if (c.left < f.left || c.right > f.right) cur.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: reducedMotion() ? 'auto' : 'smooth' });
  }
  const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Смена разворота: холст мягко проявляется (расчёт и рисование те же, меняется только появление).
  function fadeSpread() {
    const sp = root.querySelector('.spread');
    const ms = parseFloat(getComputedStyle(root).getPropertyValue('--dur-2'));
    if (sp && ms > 0) sp.animate([{ opacity: 0.2 }, { opacity: 1 }], { duration: ms, easing: getComputedStyle(root).getPropertyValue('--ease').trim() || 'ease-out' });
  }

  function paint() {
    const s = store.get();
    const o = { ...colors(), fonts };
    const c = root.querySelector('.spread canvas');
    if (c) {
      const L = layoutOf(s.cur);
      sizeCanvas(c, c.parentElement.clientWidth, L, window.devicePixelRatio);
      let failed = null;
      drawSpread(c.getContext('2d'), L, bitmapOf, metaOf, { ...o, skipText: ui.editText, noColor: ui.colorHide, onColorFail: () => { failed = 'Не удалось обработать фото: не хватило памяти. Правки сохранены, но на экране фото без цвета. Закройте лишние вкладки и выберите фото заново'; } });
      if (failed !== ui.colorErr) { ui.colorErr = failed; queueMicrotask(render); }
    }
    root.querySelectorAll('canvas[data-film]').forEach((f) => {
      const i = Number(f.dataset.film);
      const L = layoutOf(i);
      sizeCanvas(f, i === COVER ? 104 : 132, L, 2);
      drawSpread(f.getContext('2d'), L, (id) => lib.thumbOf(id), metaOf, { ...o, onColorFail: () => {} });
    });
  }

  async function loadPreviews() {
    const s = store.get();
    const ids = new Set(layoutOf(s.cur).cells.filter((c) => c.state === 'photo').map((c) => c.photo));
    const todo = [...ids].filter((id) => !lib.previewOf(id) && lib.has(id));
    if (!todo.length) return;
    const at = s.cur;
    await Promise.all(todo.map((id) => lib.ensurePreview(id, ids)));
    if (store.get().cur === at) { paint(); if (todo.some((id) => lib.devFailOf(id))) render(); }
  }

  /* ---------- действия ---------- */
  async function importList(list) {
    if (!list.length) return;
    say('info', `Читаю фото: ${list.length}`);
    const known = new Set(ui.photos.map((p) => p.id));
    const r = await lib.add(list, known, (i, n) => { if (i % 5 === 0 || i === n) { ui.banner = { kind: 'info', text: `Читаю фото: ${i} из ${n}` }; render(); } });
    ui.photos.push(...r.added);
    say(r.counts.added ? 'ok' : 'warn', r.text);
  }

  // Имя проекта (для файлов на диске, §10.1) по умолчанию — название первой выбранной папки с фото; позже папки его не меняют.
  function nameFromFolder(folder) {
    const p = store.get().project;
    if (p.name !== undefined || !folder) return;
    const r = setName(p, folder);
    if (r.project !== p) store.commit(r.project);
  }

  async function pickFolder() {
    if (homeUi.active() && window.showDirectoryPicker) return void homeUi.addFromFolder();
    try {
      if (window.showDirectoryPicker) {
        const dir = await window.showDirectoryPicker({ mode: 'read' });
        nameFromFolder(dir.name);
        await importList(await filesFromDirectory(dir));
        return;
      }
    } catch (e) {
      if (e.name === 'AbortError') return;
      say('bad', 'Не удалось открыть папку. Перетащите фото на экран');
      return;
    }
    const inp = Object.assign(document.createElement('input'), { type: 'file', multiple: true, accept: 'image/jpeg,image/png,image/webp,.nef,.heic,.heif' });
    inp.onchange = () => importList([...inp.files].map((file) => ({ file, path: file.name })));
    inp.click();
  }

  // Готовая обложка из файла (ЛОГИКА §7.5): файл читается как фото, встаёт в слот «full» с шаблоном «Готовый файл» одним шагом.
  async function pickCoverFile() {
    const inp = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/jpeg,image/png,image/webp,.pdf,.tif,.tiff' });
    inp.onchange = async () => {
      const file = inp.files?.[0];
      if (!file) return;
      const r = await lib.addCover(file, new Set());
      if (!r.ok) return say('bad', r.message.startsWith('Этот формат') || r.message.startsWith('HEIC') ? r.message : `Не удалось прочитать файл обложки: ${r.message}`);
      if (r.meta && !ui.photos.some((p) => p.id === r.id)) ui.photos.push(r.meta);
      const s = store.get();
      ui.crop = false;
      if (apply(setReadyCover(s.project, r.id), 'Готовая обложка поставлена, ')) store.patch({ sel: 'full' });
    };
    inp.click();
  }

  /* ---------- файл, ссылка, недавние ---------- */
  const missingPhotos = () => [...usage(store.get().project).keys()].filter((id) => !metaOf(id)).length;

  // Книга открыта (файл, ссылка, браузер): диалоги закрыты, о ненайденных фото сказано сразу (ЛОГИКА §5.3).
  function afterOpen(r, lead = 'Книга открыта') {
    ui.dialog = null; ui.crop = false; ui.first = false;
    const miss = missingPhotos();
    const note = r.note ?? (r.migrated ? 'Файл обновлён до текущей версии' : lead);
    ui.banner = miss
      ? { kind: 'warn', text: `${note}. Не найдено ${miss} фото`, action: { act: 'add-photos', label: 'Указать папку' } }
      : { kind: r.readOnly ? 'info' : 'ok', text: note };
    if (!r.readOnly && profileDrift(store.get().project, profile)) askProfile();
    render();
  }

  // Правила Фабрики обновились после создания книги (§36): «Оставить как было» ничего не меняет (спросим при следующем открытии).
  function askProfile() {
    ui.dialog = { kind: 'confirm', title: 'Размеры отличаются от правил Фабрики', yes: 'Пересчитать', no: 'Оставить как было',
      text: 'Размеры в книге отличаются от текущих правил Фабрики. Оставить как было или пересчитать по новым правилам?',
      hint: 'Пересчёт меняет корешок, обложку и зоны. Отменить его можно одним шагом.',
      run: () => {
        const r = applyProfileUpdate(store.get().project, profile);
        if (!apply(r)) return;
        ui.banner = { kind: 'info', text: r.spineFrom === r.spineTo ? 'Пересчитано по новым правилам' : `Пересчитано: корешок ${r.spineTo} мм (был ${r.spineFrom})`, undo: true };
        render();
      } };
  }

  function handleOpen(r) {
    if (!r.ok) { ui.dialog = { kind: 'openerr', text: r.message, name: r.name }; return render(); }
    if (r.ask) { ui.dialog = { kind: 'version', offer: r }; return render(); }
    afterOpen(r);
  }

  async function saveFile(as) {
    const r = await persist.saveFile({ as });
    if (r.ok) return say('ok', r.downloaded ? `Файл ${r.name} скачан` : `Сохранено в файл ${r.name}`);
    if (r.cancelled) return render();
    say('bad', r.message);
  }

  async function openFilePicker() {
    try {
      if (fsSupported()) {
        const [h] = await window.showOpenFilePicker({ types: FILE_TYPES, multiple: false, id: 'fotokniga-project' });
        return handleOpen(await persist.openFile(h));
      }
    } catch (e) {
      if (e.name === 'AbortError') return;
      return say('bad', 'Не удалось открыть файл');
    }
    const inp = Object.assign(document.createElement('input'), { type: 'file', accept: '.json,application/json' });
    inp.onchange = async () => { if (inp.files[0]) handleOpen(await persist.openFile(inp.files[0])); };
    inp.click();
  }

  /* ---------- пакет книги: «Поделиться», «Открыть пакет», #book= (ЛОГИКА §20) ---------- */
  const spreadsWord = (n) => `${n} ${plural(n, 'разворот', 'разворота', 'разворотов')}`;

  // Блок «Ссылка на проект в Яндекс.Диске» (§55.4); состояния — d.cl.st, тексты — core/sharecloud.js.
  const clBnr = (k, t, b = '') => `<div class="banner ${k}">${ic(k === 'ok' ? 'check' : k === 'info' ? 'info' : 'warn')}<span class="t">${esc(t)}</span>${b}</div>`;
  const clBtn = (act, label, cls = '', k = '', off = false) => `<button class="btn${cls}" data-act="${act}" data-fid="${act}"${k ? tip(k) : ''}${off ? ' aria-disabled="true"' : ''}>${label}</button>`;
  const appRow = (c) => `<div class="storrow">${ic('link')}<div class="tx"><b>Ссылка для конструктора</b><small>${esc(c.appMsg ?? 'Открывает книгу в этом приложении: без входа в Яндекс, даже на телефоне')}</small></div>${clBtn('share-cloud-app', 'Скопировать', '', 'share-cloud-app')}</div>`;
  function cloudShareHtml(d) {
    const c = d.cl; const st = c.st;
    const row = (small) => `<div class="storrow">${ic('link')}<div class="tx"><b>Ссылка на проект в Яндекс.Диске</b><small>${esc(small)}</small></div></div>`;
    const field = `<div class="field"><input class="inp" readonly value="${esc(c.url ?? '')}" aria-label="Ссылка на проект" data-fid="share-cloud-url"></div><div class="row">${clBtn('share-cloud-copy', `${ic('link')}Скопировать ссылку`, ' primary')}${clBtn('share-cloud-close', 'Закрыть доступ', '', 'share-cloud-close')}</div>`;
    const go = (t, off = false) => `<div class="row">${clBtn('share-cloud-link', `${ic('link')}${t}`, ' primary', 'share-cloud-link', off)}</div>`;
    const retry = `<div class="row">${clBtn('share-cloud-retry', 'Повторить')}</div>`;
    switch (st) {
      case 'check': return `${row('Проверяю доступ…')}${go('Открыть доступ и скопировать ссылку', true)}`;
      case 'closed': return row(WHO) + go('Открыть доступ и скопировать ссылку');
      case 'dirty': return row(WHO) + clBnr('info', 'Есть несохранённые изменения: перед открытием доступа проект будет сохранён в Яндекс.Диск') + go('Сохранить, открыть доступ и скопировать ссылку');
      case 'open': return row(OPEN_TEXT) + field + appRow(c);
      case 'copied': return row(OPEN_TEXT) + clBnr('ok', 'Ссылка скопирована') + field + appRow(c);
      case 'nocopy': return row('Доступ открыт') + clBnr('warn', 'Скопируйте адрес из поля: браузер не дал записать его в буфер') + field + appRow(c);
      case 'closed-ok': return row(WHO) + clBnr('ok', 'Доступ закрыт. Прежняя ссылка больше не работает') + go('Открыть доступ и скопировать ссылку');
      case 'net': return row(WHO) + clBnr('warn', 'Нет связи с Яндекс.Диском. Доступ не изменён') + retry;
      case 'auth': return row(WHO) + clBnr('warn', 'Яндекс.Диск не подключён', clBtn('share-cloud-connect', 'Подключить в настройках'));
      case 'lost': return row('') + clBnr('bad', 'Проект не найден в Яндекс.Диске', clBtn('home-recreate', 'Создать заново'));
      case 'busy': return row(WHO) + clBnr('warn', 'Яндекс.Диск не отвечает. Повторите позже') + retry;
      case 'savefail': return row(WHO) + clBnr('bad', c.msg) + go('Сохранить, открыть доступ и скопировать ссылку');
      default: return '';
    }
  }
  // Проект не в облаке: блок предлагает переехать, ссылка на макет остаётся.
  const noCloudHtml = () => `<div class="storrow">${ic('cloud')}<div class="tx"><b>Ссылка на проект в Яндекс.Диске</b><small>Доступна для проектов в Яндекс.Диске</small></div>${clBtn('share-where', 'Где хранить проект…')}</div>`;

  function shareHtml(d) {
    const left = (t) => `<button class="btn" data-act="dlg-cancel" data-fid="dlg-cancel2">${t}</button>`;
    if (!canWriteDir()) {
      return dlgShell('Сохранить: поделиться', `${d.cl ? cloudShareHtml(d) : ''}<div class="banner info">${ic('info')}<span class="t">${esc(PKG_MSG.noWrite)}</span></div>`,
        `${left('Закрыть')}<button class="btn primary" data-act="share-savefile" data-fid="dlg-ok" data-primary>${ic('save')}Сохранить в файл</button>`);
    }
    if (d.phase === 'run') {
      const pc = d.n ? Math.round((100 * (d.i - 1)) / d.n) : 0;
      return dlgShell('Записываю пакет…', `<div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pc}"><i style="width:${pc}%"></i></div><p style="margin:0" role="status">Копирую фото ${d.i} из ${d.n}</p>`,
        `<button class="btn" data-act="share-stop" data-fid="share-stop">Остановить</button>`, false, false);
    }
    if (d.phase === 'done') {
      const r = d.result;
      return dlgShell('Пакет готов', `<div class="banner ok">${ic('check')}<span class="t">Готово: папка «${esc(r.folder)}», ${r.photos} фото, ${esc(mbText(r.bytes))}. Заархивируйте её и передайте. Получатель открывает её кнопкой «Открыть пакет»</span></div>`,
        `<button class="btn primary" data-act="dlg-cancel" data-fid="dlg-ok" data-primary>Закрыть</button>`);
    }
    const { plan } = d;
    const miss = plan.missing.length;
    const err = d.err ? `<div class="banner ${d.err.kind}">${ic('warn')}<span class="t">${esc(d.err.text)}</span></div>` : '';
    if (!plan.entries.length) {
      return dlgShell('Сохранить: поделиться', `<div class="banner bad">${ic('warn')}<span class="t">${esc(PKG_MSG.none)}</span></div>`,
        `${left('Закрыть')}<button class="btn primary" data-act="share-folder" data-fid="dlg-ok" data-primary>Указать папку</button>`);
    }
    const warn = miss ? `<div class="banner warn">${ic('warn')}<span class="t">Для ${miss} фото нет файлов. В пакет они не войдут: у получателя на их местах будет пусто</span></div>` : '';
    const nm = esc(packageFolderName(d.name, []));
    const jsRow = `<div class="storrow">${ic('link')}<div class="tx"><b>Ссылка на макет без фото</b><small>Для коротких книг (1–3 разворота). Фото по ссылке не передаются</small></div><button class="btn" data-act="copy-link" data-fid="share-link">Скопировать</button></div>`;
    const hr = '<hr style="border:0;border-top:1px solid var(--line);width:100%">';
    const top = d.cl ? `${cloudShareHtml(d)}${hr}` : `${noCloudHtml()}${jsRow}${hr}`;
    const body = `${err}${warn}${top}<p style="margin:0">В пакет войдут: <b>${spreadsWord(plan.spreads)}, ${plan.entries.length} фото, ≈ ${esc(mbText(plan.bytes))}</b></p><div class="field"><label for="share-name">Имя папки</label><input class="inp" id="share-name" value="${esc(d.name)}" maxlength="60" autocomplete="off" data-share="name" data-fid="share-name" data-autofocus><small class="hint">Внутри выбранной папки появится «${nm}»: макет, фото и пакет.json. Папку можно заархивировать и передать</small></div>`;
    const foot = miss
      ? `${left('Отмена')}<button class="btn" data-act="share-folder" data-fid="share-folder">Указать папку</button><button class="btn primary" data-act="share-go" data-fid="dlg-ok" data-primary>Записать без них</button>`
      : `${left('Отмена')}<button class="btn primary" data-act="share-go" data-fid="dlg-ok" data-primary>${ic('folder')}Выбрать место и записать</button>`;
    return dlgShell('Сохранить: поделиться', body, foot);
  }

  function openShare() {
    if (ui.first) return;
    const project = store.get().project;
    const plan = planPackage(project, (id) => lib.has(id), metaOf);
    const cl = isCloudShare(homeUi.kind(), homeUi.has()) ? { st: 'check', url: null, msg: '' } : null;
    ui.dialog = { kind: 'share', phase: 'form', name: project.name ?? project.title ?? '', plan, project, err: null, stop: false, i: 0, n: 0, cl };
    render();
    if (cl) void clCheck(ui.dialog);
  }

  /* ---------- доступ к проекту в Яндекс.Диске (§55.4) ---------- */
  const clPath = () => homeUi.dirPath();
  const clStill = (d) => ui.dialog === d && d.cl;
  // Исход клиента Диска → состояние блока; доступ при ошибке не меняется.
  function clFail(d, r) {
    if (r.code === 'auth') cloud.expire();
    d.cl.st = stateOfCode(r.code);
    render();
  }
  async function clCheck(d) {
    const y = cloud.client();
    if (!y) { d.cl.st = 'auth'; return render(); }
    d.cl.st = 'check'; render();
    const r = await y.publicUrl(clPath());
    if (!clStill(d)) return;
    if (!r.ok) return clFail(d, r);
    d.cl.url = r.url;
    d.cl.st = stateOfUrl(r.url, unsaved());
    render();
  }
  async function clCopy(d) {
    try { await navigator.clipboard.writeText(d.cl.url); d.cl.st = 'copied'; } catch { d.cl.st = 'nocopy'; }
    render();
  }
  async function clLink(d) {
    const y = cloud.client();
    if (!y) { d.cl.st = 'auth'; return render(); }
    d.cl.st = 'check'; render();
    if (unsaved()) {
      const sv = await homeUi.saveForShare();
      if (!clStill(d)) return;
      if (!sv.ok) { d.cl.st = 'savefail'; d.cl.msg = saveFailText(sv.reason); return render(); }
    }
    const r = await y.publish(clPath());
    if (!clStill(d)) return;
    if (!r.ok) return clFail(d, r);
    d.cl.url = r.url;
    return clCopy(d);
  }
  /* «?» у окон и ящиков (§58): кнопка в шапке, вопрос поверх, переход к теме */
  const helpBtn = (topic) => `<button class="btn icon ghost" data-act="help-ctx" data-v="${topic}" data-fid="help-ctx" aria-label="${esc(TP['help-ctx'][0])}"${tip('help-ctx')}>${ic('q')}</button>`;
  function dialogHtml(cx) {
    let h = dialogHtmlRaw(cx);
    if (h) h = h.replace(/<div class="dh"><h3>([^<]*)<\/h3>/, (all, t) => { const id = topicForDialog(t.replace(/&amp;/g, '&')); return id ? all + helpBtn(id) : all; });
    return h + helpAskHtml();
  }
  function drawerHtml(cx) {
    const h = drawerHtmlRaw(cx);
    const id = DRAWER_TOPICS[ui.drawer];
    return h && id ? h.replace('</h2>', '</h2>' + helpBtn(id)) : h;
  }
  function helpAskHtml() {
    const a = ui.helpAsk;
    if (!a) return '';
    const sheet = isNarrow() ? ' sheet' : '';
    const body = a.err
      ? `<div class="banner bad">${ic('warn')}<span class="t">${esc(a.err)}</span></div>`
      : `<p style="margin:0">${esc(helpAskText(a.topic))}</p><label class="check"><input type="checkbox" data-act="help-ask-rem" data-fid="help-ask-rem"${a.remember ? ' checked' : ''}>Больше не спрашивать</label><span class="hint">Вернуть вопрос можно в «Настройки» → «О приложении»</span>`;
    const foot = a.err
      ? (a.retry ? '<button class="btn" data-act="help-ask-no" data-fid="help-ask-no">Закрыть</button><button class="btn primary" data-act="help-ask-yes" data-fid="help-ask-ok" data-primary>Попробовать снова</button>' : '<button class="btn primary" data-act="help-ask-no" data-fid="help-ask-ok" data-primary>Закрыть</button>')
      : '<button class="btn" data-act="help-ask-no" data-fid="help-ask-no">Не сейчас</button><button class="btn primary" data-act="help-ask-yes" data-fid="help-ask-ok" data-primary>Открыть инструкцию</button>';
    return `<div class="scrim help-ask${sheet}" data-act="help-ask-bg"><div class="dialog" role="dialog" aria-modal="true" aria-label="Перейти к инструкции?"><div class="dh"><h3>Перейти к инструкции?</h3>${btn('close', 'close', { id: 'help-ask-no' })}</div><div class="db">${body}</div><div class="df">${foot}</div></div></div>`;
  }
  async function helpGo(topic) {
    const r = await openHelp({ base: location.href, topic });
    if (r === 'ok') {
      if (ui.helpAsk?.remember) { ui.settings = { ...ui.settings, helpAsk: false }; writeSettings(tourStorage, ui.settings); }
      ui.helpAsk = null; ui.focusFid = 'help-ctx'; return render();
    }
    ui.helpAsk = { topic, err: HELP_MSG[r], retry: r === 'blocked', remember: false }; ui.focusFid = 'help-ask-ok'; render();
  }
  function helpCtx(topic) {
    if (ui.settings.helpAsk === false) return void helpGo(topic);
    ui.helpAsk = { topic, err: null, retry: false, remember: false }; ui.focusFid = 'help-ask-ok'; render();
  }
  // Инструкция (§57): страница на месте → новая вкладка; нет или заблокирована → сообщение под шапкой.
  async function helpOpen() {
    const r = await openHelp({ base: location.href });
    if (r === 'ok') return;
    if (ui.dialog?.kind === 'settings') { ui.dialog = null; ui.focusFid = null; render(); }
    say('warn', HELP_MSG[r]);
  }
  async function clCopyApp(d) {
    try { await navigator.clipboard.writeText(ydAppLink(location.href, d.cl.url)); d.cl.appMsg = 'Ссылка скопирована'; } catch { d.cl.appMsg = 'Не удалось записать в буфер. Скопируйте адрес папки из поля: его можно вставить в «Открыть по ссылке Яндекс.Диска»'; }
    render();
  }
  async function clClose(d) {
    const y = cloud.client();
    if (!y) { d.cl.st = 'auth'; return render(); }
    d.cl.st = 'check'; render();
    const r = await y.unpublish(clPath());
    if (!clStill(d)) return;
    if (!r.ok) return clFail(d, r);
    d.cl.url = null; d.cl.st = 'closed-ok';
    render();
  }

  function shareError(r, d) {
    const left = `В папке ${r.folder} остались недописанные файлы, её можно удалить`;
    if (r.code === 'stopped') return { kind: 'warn', text: r.removed ? 'Остановлено. Папка не создана' : `Остановлено. ${left}` };
    if (r.code === 'space') return { kind: 'bad', text: `Не хватило места. Записано ${r.done} из ${d.plan.entries.length} фото. ${r.removed ? 'Папка удалена' : left}` };
    if (r.code === 'read') return { kind: 'bad', text: `${r.message}. ${r.removed ? 'Папка не создана' : left}` };
    return { kind: 'bad', text: r.message };
  }

  async function shareGo() {
    const d = ui.dialog;
    if (d?.kind !== 'share' || d.phase !== 'form') return;
    let parent;
    try { parent = await window.showDirectoryPicker({ mode: 'readwrite', id: 'fotokniga-share' }); } catch (e) {
      if (e.name === 'AbortError') return;
      d.err = { kind: 'bad', text: PKG_MSG.noAccess }; return render();
    }
    d.phase = 'run'; d.err = null; d.stop = false; d.i = 1; d.n = d.plan.entries.length;
    render();
    const r = await writePackage({
      parent, rawName: d.name, project: d.project, plan: d.plan, fileOf: (id) => lib.fileOf(id),
      onProgress: (i, n) => { d.i = i; d.n = n; render(); }, stopped: () => d.stop,
    });
    if (ui.dialog !== d) return;
    if (r.ok) { d.phase = 'done'; d.result = r; return render(); }
    d.phase = 'form'; d.err = shareError(r, d);
    render();
  }

  const pkgFail = (message, again) => {
    ui.dialog = null;
    ui.banner = { kind: 'bad', text: message, ...(again ? { action: { act: 'open-package', label: 'Выбрать папку' } } : {}) };
    render();
  };

  // Прочитать пакет из источника и открыть как новую книгу; наполовину ничего не открывается.
  async function openFromSource(src) {
    say('info', 'Читаю пакет…');
    const r = await loadPackage(src, {
      lib, known: new Set(ui.photos.map((p) => p.id)), profile: resolve,
      onProgress: (i, n) => { ui.banner = { kind: 'info', text: `Читаю пакет: ${i} из ${n}` }; render(); },
    });
    if (!r.ok) return pkgFail(r.message, false);
    return finishOpen(r);
  }
  // Книга прочитана целиком: открыть как новую и показать итог (общее для пакета, #book= и ссылки Яндекс.Диска).
  async function finishOpen(r) {
    // Фото, которые браузер уже знает, пакет считает дублями и не отдаёт в r.added; у новой книги свой список, поэтому берём их из старых списков.
    const need = new Set(r.ids ?? []);
    const have = new Set(r.added.map((p) => p.id));
    const kept = new Map();
    for (const p of [...ui.photos, ...[...photoStash.values()].flat()]) if (need.has(p.id) && !have.has(p.id) && lib.has(p.id) && !kept.has(p.id)) kept.set(p.id, p);
    keepIds = need;
    try { await persist.openNew(r.project, { readOnly: r.readOnly }); } finally { keepIds = null; }
    ui.photos.push(...r.added, ...kept.values());
    ui.dialog = null; ui.crop = false; ui.first = false;
    const miss = missingPhotos();
    const ex = r.extra || { added: 0, failed: 0 };
    const lead = `Готовая книга открыта: ${r.project.title}${ex.added ? `. Новых фото: ${ex.added}` : ''}${ex.failed ? `. Не удалось добавить ${ex.failed} новых фото` : ''}`;
    ui.banner = miss
      ? { kind: 'warn', text: `${lead}. Не найдено ${miss} фото`, action: { act: 'add-photos', label: 'Указать папку' } }
      : ex.failed ? { kind: 'warn', text: lead }
      : { kind: r.readOnly ? 'info' : 'ok', text: r.readOnly && r.note ? `${lead}. ${r.note}` : lead };
    render();
  }

  async function openPackagePicker() {
    if (!window.showDirectoryPicker) return pkgFail('Открыть пакет работает в Chrome и Edge. Файл книги открывается кнопкой «Открыть файл»', false);
    let dir;
    try { dir = await window.showDirectoryPicker({ mode: 'read', id: 'fotokniga-package' }); } catch (e) {
      if (e.name === 'AbortError') return;
      return pkgFail('Не удалось открыть папку', true);
    }
    const src = await openPackageDir(dir);
    if (!src.ok) return pkgFail(src.message, src.code === 'kind');
    return openFromSource(src);
  }

  // Ссылка #book=<имя>: пакет с этого же сайта из demo/<имя>/.
  async function openBookLink(link) {
    history.replaceState(null, '', location.pathname + location.search);
    if (link.bad) return pkgFail(PKG_MSG.noBook, false);
    const src = await openPackageHttp(link.name, location.href);
    if (!src.ok) return pkgFail(src.message, false);
    return openFromSource(src);
  }

  /* ---------- открыть книгу по ссылке на папку в Яндекс.Диске (ЛОГИКА §56) ---------- */
  const ydClient = createYandexPublic();
  function ydOpen(url = '', auto = false) {
    if (ui.viewer?.open || print.busy() || ui.dialog?.phase === 'run' || ui.dialog?.kind === 'ydlink') return say('warn', YD_MSG.busyNow);
    ui.dialog = { kind: 'ydlink', phase: 'form', url, err: null, stop: false, src: null, i: 0, n: 0 };
    ui.focusFid = 'yd-url';
    render();
    if (auto) void ydCheck(ui.dialog);
  }
  async function ydCheck(d) {
    if (d?.kind !== 'ydlink' || ui.dialog !== d || d.phase === 'check' || d.phase === 'run') return;
    const p = parseYdLink(d.url);
    if (!p.ok) { d.err = { kind: 'warn', text: p.message }; d.phase = 'form'; return render(); }
    d.url = p.url; d.err = null; d.phase = 'check'; d.stop = false; render();
    const src = await openPackageYd(p.url, { client: ydClient, profile: resolve, stopped: () => d.stop || ui.dialog !== d, noDir: !canWriteDir() });
    if (ui.dialog !== d) return;
    if (d.stop) { ui.dialog = null; return say('info', YD_MSG.stopped); }
    if (!src.ok) { d.phase = 'form'; d.err = { kind: 'warn', text: src.message, retry: src.retry }; return render(); }
    d.src = src; d.phase = 'ask'; render();
  }
  async function ydGo(d) {
    if (d?.kind !== 'ydlink' || d.phase !== 'ask' || ui.dialog !== d) return;
    d.phase = 'run'; d.stop = false; d.i = 1; d.n = Object.keys(d.src.manifest.photos).length; render();
    const r = await loadPackage(d.src, {
      lib, known: new Set(ui.photos.map((p) => p.id)), profile: resolve,
      onProgress: (i, n) => { if (ui.dialog === d) { d.i = i; d.n = n; render(); } },
    });
    if (ui.dialog !== d) return;
    if (!r.ok) {
      if (r.stopped) { ui.dialog = null; return say('info', r.message); }
      d.phase = 'form'; d.src = null; d.err = { kind: 'warn', text: r.message, retry: true }; return render();
    }
    return finishOpen(r);
  }
  function ydLinkHtml(d) {
    const title = 'Открыть по ссылке Яндекс.Диска';
    const cancel = '<button class="btn" data-act="dlg-cancel" data-fid="dlg-cancel2">Отмена</button>';
    if (d.phase === 'check') {
      return dlgShell(title, '<div class="bar" role="progressbar"><i style="width:20%"></i></div><p style="margin:0" role="status">Проверяю ссылку…</p>',
        '<button class="btn" data-act="yd-stop" data-fid="yd-stop">Отмена</button>', true, false);
    }
    if (d.phase === 'run') {
      const pc = d.n ? Math.round((100 * (d.i - 1)) / d.n) : 0;
      return dlgShell(title, `<div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pc}"><i style="width:${pc}%"></i></div><p style="margin:0" role="status">Читаю книгу: ${d.i} из ${d.n}</p>`,
        '<button class="btn" data-act="yd-stop" data-fid="yd-stop">Остановить</button>', true, false);
    }
    if (d.phase === 'ask') {
      const m = d.src.summary;
      const big = m.big ? `<div class="banner info">${ic('info')}<span class="t">Это много: на телефоне и по мобильной сети лучше дождаться Wi-Fi</span></div>` : '';
      return dlgShell(title, `<div class="storrow">${ic('book')}<div class="tx"><b>${esc(d.src.title)}</b><small>${m.count} фото, ${esc(sizeText(m.bytes))}. Будет скачано в браузер, на Диске ничего не меняется</small></div></div>${big}<span class="hint">Откроется как новая книга: правки на Диск не уходят. Фото в браузере не запоминаются, после перезагрузки нужна эта же ссылка</span>`,
        `${cancel}<button class="btn primary" data-act="yd-go" data-fid="dlg-ok" data-primary>Скачать и открыть</button>`, true);
    }
    const e = d.err;
    const err = e ? `<div class="banner ${e.kind}">${ic('warn')}<span class="t">${esc(e.text)}</span>${e.retry ? '<button class="btn" data-act="yd-retry" data-fid="yd-retry">Повторить</button>' : ''}</div>` : '';
    return dlgShell(title, `<div class="field"><label for="yd-url">Ссылка на папку</label><input class="inp" id="yd-url" value="${esc(d.url)}" placeholder="https://disk.yandex.ru/d/…" autocomplete="off" autocapitalize="off" spellcheck="false" inputmode="url" data-yd="url" data-fid="yd-url" data-autofocus></div>${err}<span class="hint">Ссылку присылает тот, кто открыл доступ в «Поделиться». Открывайте только ссылки от тех, кому доверяете</span>`,
      `${cancel}<button class="btn primary" data-act="yd-check" data-fid="dlg-ok" data-primary${d.url.trim() ? '' : ' aria-disabled="true"'}>Проверить</button>`, true);
  }
  // Ссылка #yd= (при запуске и при вставке в открытое приложение): окно с подставленной ссылкой, скачивание само не начинается.
  function openYdLink(link) {
    history.replaceState(null, '', location.pathname + location.search);
    if (link.bad) { ydOpen(); if (ui.dialog?.kind === 'ydlink') { ui.dialog.err = { kind: 'warn', text: YD_MSG.notLink }; render(); } return; }
    ydOpen(link.url, true);
  }

  async function copyLink() {
    const r = toLink(store.get().project);
    if (!r.ok) return say('warn', r.message);
    try {
      await navigator.clipboard.writeText(`${location.origin}${location.pathname}#${r.fragment}`);
      say('ok', `Ссылка скопирована (${r.length} знаков)`);
    } catch { say('warn', 'Не удалось скопировать ссылку. Сохраните книгу в файл'); }
  }

  const closeDialog = () => {
    if (ui.dialog?.kind === 'tour-ask') return tourNo();   // Esc и ✕ = «Не сейчас» (§24.2)
    if (ui.dialog?.kind === 'news') return whatsNew.close();   // везде одинаково: запись «видели» (§53.1)
    if (print.busy() || exp.busy() || ui.dialog?.phase === 'run') return;
    if (ui.dialog?.kind === 'settings' && ui.dialog.back) { ui.dialog = ui.dialog.back; return render(); }   // настройки открыты из другого окна: возвращаемся в него (§51.14.4)
    if (ui.dialog?.kind === 'settings') ui.focusFid = isNarrow() ? 'settings-m' : 'settings-open';
    print.close(); exp.close(); trial.close(); ui.saveMenu = false; ui.dialog = null; render();
  };
  function tourNo() { writeTour(tourStorage, 'skipped'); ui.dialog = null; say('info', isNarrow() ? 'Обучение закрыто. Его можно запустить в «Книга» → «Показать обучение»' : 'Обучение закрыто. Вернуться к нему можно кнопкой «?» в шапке'); }
  function tourYes() { ui.dialog = null; render(); tour.start({ record: true }); }
  function openKeys() { if (ui.dialog || tour.active() || ui.viewer?.open || ui.first || settingsBusy()) return; settings.open({ tab: 'about' }); }
  function tourAgain() { if (tour.active() || tourBusy()) return; tour.start({ record: false }); }

  const go = (i) => {
    const n = store.get().project.spreads.length;
    const to = Math.max(COVER, Math.min(n - 1, i));
    const moved = to !== store.get().cur;
    ui.crop = false; ui.swapFrom = null;
    store.patch({ cur: to, sel: null });
    render();
    if (moved) fadeSpread();
  };

  function stepSpacing(key, d) {
    const s = store.get();
    const step = key === 'marginMm' ? 1 : 0.5; // поля целые, зазоры с шагом 0,5 мм
    const sp = s.project.spreads[s.cur];
    const now = key === 'gutterMm' ? sp.gutterMm ?? sp.gapMm : sp[key];
    const to = Math.round((now + d * step) * 2) / 2;
    apply(reachAll('spacing') ? setSpacingAll(s.project, profile, key, to) : setSpacing(s.project, profile, s.cur, key, to));
  }

  // Правка, меняющая число разворотов или прослойку: если корешок меняется — сначала диалог с цифрами (ЛОГИКА §4).
  function askSpine(plan, run) {
    if (!plan.spineChanges) return run();
    ui.dialog = { kind: 'spine', plan, run };
    render();
  }

  /* ---------- снимки проекта (ЛОГИКА §25) ---------- */
  function spreadThumb() {
    try {
      const c = document.createElement('canvas');
      const L = layoutOf(0);
      sizeCanvas(c, 160, L, 1);
      drawSpread(c.getContext('2d'), L, (id) => lib.thumbOf(id), metaOf, { ...colors(), fonts, onColorFail: () => {} });
      return c.toDataURL('image/jpeg', 0.6);
    } catch { return null; }
  }
  async function refreshSnaps() {
    const id = persist.info().id;
    const r = await snaps.list(id);
    if (id !== persist.info().id) return;   // пока читали, открыли другую книгу: её список подтянет следующая отрисовка
    ui.snaps.for = id; ui.snaps.list = r.items; ui.snaps.loaded = true;
    render();
  }
  // Автоснимок перед опасным действием: действие выполняется при любом исходе. { ok } | { ok: false, code }.
  async function autoSnap(reason) {
    const info = persist.info();
    if (!info.idbOk || info.readOnly) return { ok: true, skipped: true };
    const r = await snaps.save({ project: store.get().project, bookId: info.id, name: reasonName(reason), auto: true, reason: reason.kind, thumb: spreadThumb() });
    ui.snaps.for = null;   // список перечитается при следующей отрисовке
    return r.ok || r.code === 'dup' ? { ok: true } : { ok: false, code: r.code };
  }
  // Строка о снимке в окнах: пусто, если снимков нет (режим без базы, только чтение).
  function snapLine(name, what = 'удалением', soft = false) {
    const i = persist.info();
    if (!i.idbOk || i.readOnly) return '';
    if (i.failed === 'quota') return 'Снимок не сохранится: не хватает места в браузере';
    return `Перед ${what} сохранится снимок «${name}»: к нему можно вернуться${soft ? ' позже' : ''}`;
  }
  async function snapSave() {
    const info = persist.info();
    const sn = ui.snaps;
    if (!info.idbOk || info.readOnly) return;
    const r = await snaps.save({ project: store.get().project, bookId: info.id, thumb: spreadThumb() });
    sn.msg = null;
    const m = r.ok ? { kind: 'ok', text: `Снимок сохранён: «${r.snap.name}»` }
      : r.code === 'dup' ? { kind: 'info', text: `Такой снимок уже есть: «${r.dup.name}»` }
        : r.code === 'limit' ? { kind: 'warn', text: 'Лимит снимков — 20. Удалите ненужный' }
          : r.code === 'quota' ? { kind: 'bad', text: 'Не хватает места в браузере. Удалите старые снимки или сохраните книгу в файл' }
            : { kind: 'bad', text: 'Не удалось сохранить снимок' };
    await refreshSnaps();
    say(m.kind, m.text);
  }
  async function snapRename(input) {
    const id = input.dataset.snapName;
    const x = ui.snaps.list.find((i) => i.id === id);
    ui.snaps.edit = null; ui.focusFid = `sn-n-${id}`;
    await snaps.rename(id, input.value, x?.at);
    await refreshSnaps();
  }
  async function snapDelete(id) {
    ui.snaps.ask = null; ui.snaps.msg = null;
    const r = await snaps.remove(id);
    if (!r.ok) ui.snaps.msg = { kind: 'bad', text: 'Не удалось удалить снимок' };
    await refreshSnaps();
  }
  // Можно ли вернуться к снимку: профиль и размер обложки есть, схема §12 проходит. { ok, project } | { ok: false, text }.
  function checkSnap(x) {
    const prof = resolve(x.project.format);
    if (!prof || !coverSize(prof, x.project.cover?.spineMm).ok) return { ok: false, text: 'Не удалось вернуться: нет размера обложки в таблице Фабрики' };
    const r = openText(JSON.stringify(x.project), resolve);
    if (!r.ok) return { ok: false, text: 'Снимок повреждён' };
    if (r.readOnly) return { ok: false, text: 'Снимок создан в более новой версии: вернуться к нему нельзя' };
    return { ok: true, project: r.project };
  }
  function openRestore(id) {
    const sn = ui.snaps;
    const x = sn.list.find((i) => i.id === id);
    if (!x || x.bad || persist.info().readOnly) return;
    const chk = checkSnap(x);
    if (!chk.ok) { sn.msg = { kind: 'bad', text: chk.text }; return render(); }
    sn.msg = null;
    ui.dialog = { kind: 'restore', snap: x, rows: snapCompare(store.get().project, x), missing: missingPhotos(x.project, (pid) => lib.has(pid)), snapNote: snapLine(`До возврата к «${x.name}»`, 'возвратом'), run: () => void restoreSnap(id) };
    render();
  }
  async function restoreSnap(id) {
    const sn = ui.snaps;
    const x = sn.list.find((i) => i.id === id);
    if (!x) return;
    const chk = checkSnap(x);
    if (!chk.ok) { sn.msg = { kind: 'bad', text: chk.text }; return render(); }
    const s0 = store.get();
    const a = await autoSnap({ kind: 'restore', name: x.name });
    const cur = store.get();
    if (cur.project !== s0.project) return say('warn', 'Книга изменилась. Повторите возврат');
    const p = { ...chk.project, id: cur.project.id, revision: Math.max(cur.project.revision, chk.project.revision) + 1 };
    store.patch({ cur: Math.min(cur.cur, p.spreads.length - 1), sel: null });   // номер раньше записи (см. deleteSpreadNow)
    store.commit(p);   // одна запись истории; профиль другого формата переключается подписчиком syncProfile
    ui.crop = false; ui.focusFid = null; sn.msg = null;
    const miss = missingPhotos(p, (pid) => lib.has(pid));
    const parts = [`Книга возвращена к «${x.name}»`];
    if (miss) parts.push(`Фото не найдены в ленте: ${miss}`);
    if (!a.ok) parts.push(autoFailText(a.code));
    ui.banner = { kind: a.ok ? 'ok' : 'warn', text: parts.join(' · '), undo: true, undoLabel: 'Вернуть' };
    render();
  }

  // Корзина: окно подтверждения (§25.8); если удаление меняет корешок — окно корешка (§4) с той же строкой про снимок.
  function askDelSpread() {
    const s = store.get();
    if (s.cur === COVER) return;
    const index = s.cur;
    const plan = planSpreadCount(s.project, profile, s.project.spreads.length - 1);
    if (!plan.ok) return say('warn', plan.message ?? 'Столько разворотов нельзя');
    const snapNote = snapLine(`До удаления разворота ${index + 1}`);
    if (plan.spineChanges) { ui.dialog = { kind: 'spine', plan, snapNote, run: () => void deleteSpreadNow(index) }; return render(); }
    const pre = removeSpread(s.project, profile, index);
    ui.dialog = { kind: 'delspread', n: index + 1, photos: pre.ok ? pre.freed.length : 0, snapNote, run: () => void deleteSpreadNow(index) };
    render();
  }
  async function deleteSpreadNow(index) {
    const s0 = store.get();
    const snapRes = await autoSnap({ kind: 'spread', n: index + 1 });
    const cur = store.get();
    if (cur.project !== s0.project) return say('warn', 'Книга изменилась. Повторите удаление');
    const r = removeSpread(cur.project, profile, index);
    if (!r.ok) return say('warn', r.message);
    store.patch({ cur: Math.min(cur.cur, r.project.spreads.length - 1), sel: null });   // номер раньше записи: отрисовка из подписчика не должна видеть номер за пределами
    store.commit(r.project);
    const parts = [r.freed.length ? returned(r.freed.length, `Разворот ${index + 1} удалён, `) : `Разворот ${index + 1} удалён`];
    if (!snapRes.ok) parts.push(autoFailText(snapRes.code));
    ui.banner = { kind: snapRes.ok ? 'info' : 'warn', text: parts.join(' · '), undo: true };
    render();
  }
  const UL = 'margin:0;padding-left:var(--s4);display:flex;flex-direction:column;gap:var(--s1);font-size:var(--fs-sm)';
  function delSpreadHtml(d) {
    const lines = [d.photos ? `В нём ${d.photos} фото: они вернутся в ленту` : '', d.snapNote].filter(Boolean);
    const list = lines.length ? `<ul style="${UL}">${lines.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>` : '';
    return dlgShell(`Удалить разворот ${d.n}?`, `${list}<p class="hint" style="margin:0">Отменить удаление можно одним шагом</p>`,
      '<button class="btn" data-act="dlg-cancel" data-fid="dlg-cancel2" data-autofocus>Отмена</button><button class="btn danger" data-act="dlg-ok" data-fid="dlg-ok">Удалить</button>');
  }
  function restoreHtml(d) {
    const x = d.snap;
    const rows = d.rows.map((r) => `<dt>${esc(r.name)}</dt><dd>${esc(r.now)} → ${esc(r.then)}${r.changed ? '' : ' (без изменений)'}</dd>`).join('');
    const notes = [
      d.missing ? `Фото не найдены в ленте: ${d.missing}. В ячейках они покажутся как «Фото не найдено», ленту возврат не меняет` : '',
      d.snapNote,
      'Вернуть всё назад можно кнопкой «Вернуть» или Ctrl+Z',
    ].filter(Boolean);
    return dlgShell(`Вернуться к «${x.name}»?`,
      `<p class="hint" style="margin:0">${esc(snapMeta(x))}. Сейчас → в снимке</p><dl class="kv">${rows}</dl><ul style="${UL}">${notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>`,
      '<button class="btn" data-act="dlg-cancel" data-fid="dlg-cancel2" data-autofocus>Отмена</button><button class="btn primary" data-act="dlg-ok" data-fid="dlg-ok">Вернуться</button>');
  }

  function changeCount(delta, index) {
    const s = store.get();
    const target = s.project.spreads.length + delta;
    const plan = planSpreadCount(s.project, profile, target);
    if (!plan.ok) return say('warn', plan.message ?? 'Столько разворотов нельзя');
    askSpine(plan, () => {
      const cur = store.get();
      if (delta > 0) {
        const r = addSpread(cur.project, profile);
        if (!r.ok) return say('warn', r.message ?? 'Больше разворотов добавить нельзя');
        store.commit(r.project); store.patch({ cur: r.project.spreads.length - 1, sel: null });
        ui.banner = null;
      } else {
        const r = removeSpread(cur.project, profile, index);
        if (!r.ok) return say('warn', r.message);
        store.patch({ cur: Math.min(cur.cur, r.project.spreads.length - 1), sel: null });
        store.commit(r.project);
        ui.banner = r.freed.length ? { kind: 'info', text: returned(r.freed.length), undo: true } : null;
      }
      render();
    });
  }

  // Дублировать текущий разворот: копия встаёт следом и становится текущей; на обложке не действует.
  function dupSpread() {
    const s = store.get();
    if (s.cur === COVER) return;
    const plan = planSpreadCount(s.project, profile, s.project.spreads.length + 1);
    if (!plan.ok) return say('warn', plan.message ?? 'Больше разворотов добавить нельзя');
    askSpine(plan, () => {
      const cur = store.get();
      const r = duplicateSpread(cur.project, profile, cur.cur);
      if (!r.ok) return say('warn', r.message ?? 'Больше разворотов добавить нельзя');
      store.commit(r.project); store.patch({ cur: r.index, sel: null });
      ui.crop = false; ui.banner = { kind: 'info', text: `Копия разворота ${cur.cur + 1} — теперь разворот ${r.index + 1}`, undo: true };
      render();
    });
  }

  function changeLayerTo(layer) {
    const s = store.get();
    if (layer === s.project.layer) return;
    const r = changeLayer(s.project, profile, layer);
    if (!r.ok) return say('warn', r.message);
    askSpine(r.plan, () => { store.commit(r.project); ui.banner = null; render(); });
  }

  /* ---------- область «Все развороты» (§37) ---------- */
  const reachAll = (key) => ui.reach[key] === 'all' && store.get().project.spreads.length > 0;
  const photosBack = (k) => `${k} ${k % 10 === 1 && k % 100 !== 11 ? 'фото вернётся' : 'фото вернутся'} в ленту`;
  // Правка сразу на всех разворотах: make(project) даёт результат. Если фото уходят в ленту, сначала окно; отказ — плашка с номерами.
  function applyAllWith(make, title, what, lead, clearSel) {
    const probe = make(store.get().project);
    const go = (r) => { if (clearSel && r.ok) store.patch({ sel: null }); return apply(r, lead); };
    if (!probe.ok || !probe.freed.length) return go(probe);
    const n = store.get().project.spreads.length;
    ui.dialog = { kind: 'confirm', title, yes: 'Применить ко всем', no: 'Отмена',
      text: `${what} встанет на всех ${n} разворотах. ${photosBack(probe.freed.length)}. Отменить можно одним шагом.`,
      run: () => { go(make(store.get().project)); } };
    render();
  }

  // Режим сетки на всех разворотах: если ячейки лежат через сгиб, сначала окно с общим числом.
  function changeGridModeAll(mode) {
    const sps = store.get().project.spreads;
    if (sps.every((x) => x.gridMode === mode)) return render();
    let cells = 0, on = 0;
    if (mode === 'pages') for (const x of sps) { const k = x.gridMode === 'pages' ? 0 : crossingCells(x.grid).length; cells += k; if (k) on++; }
    const run = () => {
      const r = setGridModeAll(store.get().project, profile, mode);
      if (!apply(r)) return;
      ui.banner = { kind: 'info', text: r.divided ? `Разделено по сгибу: ${r.divided}` : 'Режим сетки изменён на всех разворотах', undo: true };
      render();
    };
    if (!cells) return run();
    ui.dialog = { kind: 'confirm', title: 'Разделить ячейки по сгибу?', yes: 'Разделить', no: 'Отмена', run,
      text: `${cells} ${plural(cells, 'ячейка', 'ячейки', 'ячеек')} на ${on} ${plural(on, 'развороте', 'разворотах', 'разворотах')} ${cells === 1 ? 'пересекает' : 'пересекают'} сгиб. Разделить ${cells === 1 ? 'её' : 'их'} по сгибу? Фото останется в левой половине, правая станет пустой.` };
    render();
  }

  // Режим сетки разворота (§36): если на сгибе лежат фото, сначала спрашиваем.
  function changeGridMode(mode) {
    const s = store.get();
    if (s.cur === COVER) return;
    if (reachAll('layout')) return changeGridModeAll(mode);
    const sp = s.project.spreads[s.cur];
    if (!sp || sp.gridMode === mode) return render();
    const at = s.cur;
    const n = mode === 'pages' ? crossingCells(sp.grid).length : 0;
    const run = () => {
      const r = setGridMode(store.get().project, profile, at, mode);
      if (!apply(r)) return;
      ui.banner = { kind: 'info', text: r.divided ? `Разделено по сгибу: ${r.divided}` : 'Режим сетки изменён', undo: true };
      render();
    };
    if (!n) return run();
    ui.dialog = { kind: 'confirm', title: 'Разделить ячейки по сгибу?', yes: 'Разделить', no: 'Отмена', run,
      text: `${n} ${plural(n, 'ячейка пересекает', 'ячейки пересекают', 'ячеек пересекают')} сгиб. Разделить ${n === 1 ? 'её' : 'их'} по сгибу? Фото останется в левой половине, правая станет пустой.` };
    render();
  }

  // Любое число строк и столбцов: на странице, на развороте или внутри выбранной ячейки.
  function applyGrid(target, rows, cols, key) {
    const s = store.get();
    if (key === 'cell') ui.cgp = { rows, cols }; else ui.gp = { rows, cols };
    if (key !== 'cell' && reachAll('layout')) {
      return void applyAllWith((p) => fillGridAll(p, profile, rows, cols), 'Сетка на всех разворотах', `Сетка ${rows} × ${cols}`, 'Сетка изменена, ', true);
    }
    const r = fillGrid(s.project, profile, s.cur, target, rows, cols);
    if (!r.ok) return say('warn', r.message ?? 'Так сделать нельзя');
    store.patch({ sel: null });
    apply(r, 'Сетка изменена, ');
  }

  function putPhoto(cellId, photoId) {
    const s = store.get();
    const ok = s.cur === COVER ? apply(placeCoverPhoto(s.project, cellId, photoId)) : apply(placePhoto(s.project, s.cur, cellId, photoId));
    if (ok) { store.patch({ sel: cellId }); if (ui.drawer === 'photo') return closeDrawer(); render(); }
  }

  const atOf = (s) => (s.cur === COVER ? 'cover' : s.cur);
  const selectedCell = () => { const cx = context(); return cx.selCell?.state === 'photo' ? cx.selCell : null; };
  // Подпись под выбранным фото (§31): kind 'blank' — «Подпись» белым, 'date' — дата съёмки, цвет по яркости нижней полосы.
  const addCaption = (kind) => {
    const s = store.get();
    const c = selectedCell();
    if (!c || s.cur === COVER) return;
    let text = 'Подпись', color = '#FFFFFF';
    if (kind === 'date') {
      if (!lib.has(c.photo)) return say('warn', 'Фото ещё не загружено');
      text = formatShot(metaOf(c.photo)?.shot);
      if (!text) return say('warn', 'В снимке нет даты съёмки. Подпись с датой недоступна');
      const own = (s.project.spreads[s.cur].texts ?? []).some((t) => t.text === text && t.rect && t.rect.y >= c.rect.y && t.rect.y <= c.rect.y + c.rect.h);
      if (own) return say('info', 'Эта подпись уже есть');
      color = captionColor(lib.bottomLumOf(c.photo, { x: 0, y: 0.85, w: 1, h: 0.15 }));
    }
    const r = addSpreadText(s.project, profile, s.cur);
    if (!r.ok) return say('warn', r.message);
    const rect = { x: c.rect.x + 4, y: c.rect.y + c.rect.h - 16, w: Math.max(20, c.rect.w - 8), h: 12 };
    const r2 = updateSpreadText(r.project, s.cur, r.id, { text, font: 'Jost', sizePt: 14, color, rect });
    store.commit(r2.project); store.patch({ sel: r.id }); ui.ltab = 'text'; return render();
  };
  const at = () => store.get().cur;

  function editSelected(op) {
    const s = store.get();
    const c = selectedCell();
    if (!c) return false;
    return apply(editContent(s.project, s.cur === COVER ? 'cover' : s.cur, c.id, op));
  }

  function clearSelected() {
    const s = store.get();
    if (!s.sel) return;
    ui.crop = false;
    const r = s.cur === COVER ? clearCoverSlot(s.project, s.sel) : clearCellAt(s.project, s.cur, s.sel);
    apply(r);
  }

  // Правка выбранного текста. live — промежуточный вид (в историю не идёт), иначе закрепление.
  function patchText(patch, live = false) {
    const s = store.get();
    const cx = context();
    const t = cx.selText;
    if (!t) return;
    const r = cx.isCover && t.role !== 'text' ? setCoverText(s.project, t.role, patch) : updateSpreadText(s.project, atOf(s), t.id, patch);
    if (!r.ok) return say('warn', r.message);
    if (live) { store.preview(r.project); render(); } else { store.commit(r.project); render(); }
  }

  // Содержимое надписи из шторки «Текст»: надпись находится по номеру, выделение не меняется.
  function setTextById(id, value) {
    const s = store.get();
    const cx = context();
    const t = cx.page.texts?.find((x) => x.id === id);
    if (!t) return;
    const r = cx.isCover && t.role !== 'text' ? setCoverText(s.project, t.role, { text: value }) : updateSpreadText(s.project, atOf(s), id, { text: value });
    if (!r.ok) return say('warn', r.message);
    store.commit(r.project);
    render();
  }

  // Смахивание шторки вниз за ручку или заголовок.
  let swipeY = null;
  root.addEventListener('pointerdown', (e) => { swipeY = e.target.closest?.('.drawer .grab, .drawer .dhead') ? e.clientY : null; });
  root.addEventListener('pointerup', (e) => { const y = swipeY; swipeY = null; if (y != null && e.clientY - y > 40) closeDrawer(); });

  const setField = (el, live) => {
    const f = el.dataset.field;
    if (f === 'title') { if (!live) { const r = setTitle(store.get().project, el.value); if (r.project !== store.get().project) store.commit(r.project); render(); } return; }
    if (f === 'zoom') {
      const c = selectedCell();
      if (!c) return;
      const s = store.get();
      const cx = context();
      const z = Number(el.value) / 100;
      const r = editContent(s.project, cx.isCover ? 'cover' : s.cur, c.id, (ct) => cropContent(ct, { zoom: z, cx: focusFrame(ct).cx, cy: focusFrame(ct).cy }));
      if (r.ok) { if (live) store.preview(r.project); else store.commit(r.project); render(); }
      return;
    }
    if (f === 'tilt') {
      const c = selectedCell();
      if (!c || persist.info().readOnly) return;
      const s = store.get();
      const r = editContent(s.project, context().isCover ? 'cover' : s.cur, c.id, (ct) => tiltContent(ct, Number(el.value) / 10));
      ui.tilting = !!live;   // сетка 3×3 видна, пока ползунок в движении
      if (r.ok) { if (live) store.preview(r.project); else store.commit(r.project); }
      render();
      return;
    }
    if (f.startsWith('col:')) {
      const c = selectedCell();
      if (!c || persist.info().readOnly) return;
      const k = f.slice(4);
      const cur = colorOf(store.get().project, c.photo) ?? {};
      const v = fromSlider(k, Number(el.value));
      if (!Number.isFinite(v)) return;
      return setPhotoValues(c.photo, { ...cur, [k]: v }, live);
    }
    if (f === 'text' || f === 'inline') return patchText({ text: el.value }, live);
    if (f.startsWith('rect.')) { const v = Number(el.value); if (!Number.isFinite(v)) return; return patchText({ rect: { [f.slice(5)]: v } }, live); }
    const v = Number(el.value);
    if (Number.isFinite(v)) patchText({ [f]: v }, live);
  };

  function setColor(el, live) {
    const s = store.get();
    const k = el.dataset.color;
    if (k === 'text') return patchText({ color: el.value }, live);
    const r = k === 'cover-bg' ? setCoverBg(s.project, el.value) : k === 'cover-plate' ? setCoverPlate(s.project, el.value) : reachAll('bg') ? setBookBg(s.project, el.value) : setSpreadBg(s.project, s.cur, el.value);
    if (r.ok) { if (live) store.preview(r.project); else store.commit(r.project); render(); }
  }

  function gotoItem(d) {
    const raw = d.at;
    const to = raw === 'cover' ? COVER : Number(raw);
    ui.dialog = null;
    ui.crop = false;
    store.patch({ cur: to, sel: d.textId ?? d.cellId ?? null });
    if (d.textId) ui.ltab = 'text';
    render();
    fadeSpread();
  }

  /* ---------- автосборка книги (ЛОГИКА §28) ---------- */
  const abPlan = (d) => planBuild(store.get().project, profile, feed().list, { way: d.way, density: d.density, byDay: d.byDay });
  function openAutobuild() {
    if (isNarrow() || persist.info().readOnly) return;
    if (waitText()) return say('info', waitText());
    if (!ui.photos.length) return;
    ui.dialog = { kind: 'autobuild', way: 'empty', density: 'roomy', byDay: false };   // выбор спрашивается каждый раз, прошлый не помним
    ui.focusFid = 'ab-way-empty';
    render();
  }
  function autobuildHtml(d) {
    const pl = abPlan(d);
    const n = store.get().project.spreads.length;
    const wayHint = d.way === 'empty'
      ? 'Раскладка пустых разворотов заменится. Заполненные не трогаем.'
      : `${snapLine('До автосборки', 'сборкой', true) || 'Развороты будут очищены'}. Фон, поля, зазоры и подписи останутся.`;
    const range = DENSITY[d.density].pages;
    const field = (label, ctl, hint) => `<div class="field"><label>${label}</label>${ctl}<p class="hint" style="margin:0">${esc(hint)}</p></div>`;
    const calc = pl.reason === 'nothing' || !pl.queue
      ? `Фото в очереди: ${pl.queue}${pl.reason === 'all-used' ? ` · разворотов понадобится: 0 из ${n}` : ''}`
      : `Фото в очереди: ${pl.queue} · разворотов понадобится: ${pl.spreadsUsed} из ${pl.added ? pl.spreadsLimit : n}`;
    const warns = [];
    if (pl.reason === 'all-used') warns.push(['info', 'Все фото уже в книге. Можно выбрать «Заново во всю книгу»']);
    if (pl.reason === 'nothing') warns.push(['info', 'Собирать нечего: в ленте только фото с обложки']);
    if (pl.spineChanges) warns.push(['info', `Корешок станет ${pl.spineTo} мм, обложка ${pl.deltaPx > 0 ? 'шире' : 'уже'} на ${Math.abs(pl.deltaPx)} px. Готовую обложку проверьте после сборки`]);
    if (pl.notFit) warns.push(['warn', `Не поместится: ${pl.notFit} фото (в книге не больше ${pl.spreadsLimit} ${plural(pl.spreadsLimit, 'разворота', 'разворотов', 'разворотов')})`]);
    if (pl.skipped) warns.push(['info', `Пропущено: ${pl.skipped} фото без размера`]);
    const body = field('Куда', seg('ab-way', d.way, [['empty', 'В пустые развороты'], ['all', 'Заново во всю книгу']], 'Куда', { stretch: true }), wayHint)
      + field('Плотность', seg('ab-dens', d.density, DENSITY_KEYS.map((k) => [k, DENSITY[k].label]), 'Плотность', { stretch: true }), `${range[0]}–${range[1]} фото на страницу. Порядок фото как в ленте.`)
      + `<div class="field"><label class="check"><input type="checkbox" data-act="ab-day" data-fid="ab-day"${d.byDay ? ' checked' : ''}>Каждый день с новой страницы</label><p class="hint" style="margin:0">Фото разных дней съёмки не окажутся на одной странице. Страниц может понадобиться больше.</p></div>`
      + `<p class="hint" style="margin:0">${esc(calc)}</p>`
      + warns.map(([k, t]) => `<div class="banner ${k}">${ic(k === 'warn' ? 'warn' : 'info')}<span class="t">${esc(t)}</span></div>`).join('');
    const foot = `<button class="btn" data-act="dlg-cancel" data-fid="dlg-cancel2">Отмена</button><button class="btn primary" data-act="ab-run" data-fid="dlg-ok" data-primary${pl.canRun ? '' : ' aria-disabled="true"'}>Собрать</button>`;
    return dlgShell('Собрать книгу автоматически', body, foot, true);
  }
  async function runAutobuild() {
    const d = ui.dialog;
    if (d?.kind !== 'autobuild') return;
    const s0 = store.get();
    const plan = abPlan(d);
    if (!plan.canRun) return;
    ui.dialog = null;
    render();
    const snapRes = plan.way === 'all' ? await autoSnap({ kind: 'build' }) : { ok: true };   // снимок до правки (§28.4)
    const s = store.get();
    if (s.project !== s0.project) return say('warn', 'Книга изменилась. Повторите автосборку');
    const r = runBuild(s.project, profile, plan);
    if (!r.ok) return say('warn', r.message ?? 'Автосборка не получилась');
    store.commit(r.project);
    store.patch({ cur: r.stats.first, sel: null });
    ui.crop = false;
    const st = r.stats;
    const parts = [`Собрано: ${st.spreads} ${plural(st.spreads, 'разворот', 'разворота', 'разворотов')}, ${st.photos} фото`];
    if (st.notFit) parts.push(`Не поместилось: ${st.notFit}`);
    if (!snapRes.ok) parts.push(autoFailText(snapRes.code));
    ui.banner = { kind: st.notFit || !snapRes.ok ? 'warn' : 'ok', text: parts.join('. '), undo: true };
    render();
  }

  /* ---------- события ---------- */
  root.addEventListener('click', (e) => {
    if (e.target.closest?.('[data-rot-handle]')) return;   // уголок поворота не снимает выбор ячейки
    if (ui.hub?.menu && !e.target.closest?.('.hub-open')) { ui.hub.menu = false; render(); }   // нажатие вне меню «Открыть проект» закрывает его
    if (ui.saveMenu && !e.target.closest?.('.save-split')) { ui.saveMenu = false; render(); }   // нажатие вне меню «Сохранить…» закрывает его (§51.12.1)
    if (ui.dd && !e.target.closest?.('.dd')) { ui.dd = false; render(); }   // нажатие вне списка «Стиль» закрывает его (§47.2)
    const t = e.target.closest('[data-act],[data-go],[data-preset],[data-my],[data-step],[data-acc],[data-cell],[data-photo],[data-text]');
    if (!t || t.getAttribute('aria-disabled') === 'true') return;
    if ((t.dataset.act === 'dlg-cancel-bg' || t.dataset.act === 'help-ask-bg') && e.target !== t) return;
    const s = store.get();
    const d = t.dataset;
    if (d.go != null) return go(Number(d.go));
    if (d.preset && reachAll('layout')) return void applyAllWith((p) => chooseLayoutAll(p, profile, d.preset), 'Раскладка на всех разворотах', 'Раскладка', 'Раскладка изменена, ');
    if (d.preset) return apply(chooseLayout(s.project, profile, s.cur, d.preset), 'Раскладка изменена, ');
    if (d.my) {
      const x = ui.my.find((m) => m.id === d.my);
      if (!x) return;
      const shape = { rows: x.rows, cols: x.cols, cells: x.cells, spreadOnly: shapeSpreadOnly(x) };
      if (reachAll('layout')) return void applyAllWith((p) => chooseMyLayoutAll(p, profile, shape), 'Раскладка на всех разворотах', 'Раскладка', 'Раскладка изменена, ');
      return apply(chooseMyLayout(s.project, profile, s.cur, shape), 'Раскладка изменена, ');
    }
    if (d.step) {
      const [k, v] = d.step.split(':');
      if (k === 'count') return changeCount(Number(v), s.cur >= 0 ? s.project.spreads.length - 1 : s.project.spreads.length - 1);
      if (k === 'trialn') return void trial.step(Number(v));
      if (k === 'sizePt') { const cx = context(); return patchText({ sizePt: (cx.selText?.block.sizePt ?? 24) + Number(v) }); }
      if (k === 'gprows' || k === 'gpcols' || k === 'cgprows' || k === 'cgpcols') {
        const o = k.startsWith('c') ? ui.cgp : ui.gp; const f = k.endsWith('rows') ? 'rows' : 'cols';
        o[f] = Math.max(1, Math.min(f === 'rows' ? 10 : 15, o[f] + Number(v)));
        return render();
      }
      return stepSpacing(k, Number(v));
    }
    if (d.acc) { ui.open[d.acc] = !ui.open[d.acc]; return render(); }
    if (d.photo) {
      if (s.sel && context().selCell) return putPhoto(s.sel, d.photo);
      return;
    }
    if (d.text) { if (dragged) return; ui.crop = false; ui.ltab = 'text'; store.patch({ sel: d.text }); if (isNarrow()) return openDrawer('text'); return render(); }
    if (d.cell && ui.swapFrom) {
      const from = ui.swapFrom;
      ui.swapFrom = null;
      if (from === d.cell) return say(null, null);
      store.patch({ sel: d.cell });
      return void apply(movePhotoAt(s.project, s.cur, from, d.cell));
    }
    if (d.cell) {
      const same = s.sel === d.cell;
      if (!same) ui.crop = false;
      store.patch({ sel: same ? null : d.cell });
      return render();
    }
    switch (d.act) {
      case 'undo': ui.banner = null; ui.crop = false; return void (store.undo(), render());
      case 'redo': ui.banner = null; ui.crop = false; return void (store.redo(), render());
      case 'prev': return go(s.cur - 1);
      case 'next': return go(s.cur + 1);
      case 'add-photos': return void pickFolder();
      case 'free-on': ui.free = true; return render();
      case 'free-off': ui.free = false; return render();
      case 'sort': ui.sort = SORT_NEXT[ui.sort] ?? 'date'; return render();
      case 'guides-toggle': ui.guides = !ui.guides; ui.focusFid = 'guides'; return render();
      case 'color-tab': { ui.colorTab = d.v; return render(); }
      case 'color-style': { const c = selectedCell(); const st = STYLES.find((x) => x.id === d.v); if (!c || !st || persist.info().readOnly) return; ui.dd = false; ui.focusFid = 'dd-t-style'; return setPhotoValues(c.photo, { ...st.v }, false); }
      case 'color-bw': { const c = selectedCell(); if (!c || persist.info().readOnly) return; const cur = { ...(colorOf(store.get().project, c.photo) ?? {}) }; if (cur.bw) delete cur.bw; else cur.bw = 1; return setPhotoValues(c.photo, cur, false); }
      case 'color-auto': {
        const c = selectedCell(); if (!c || persist.info().readOnly) return;
        const bm = lib.previewOf(c.photo) ?? lib.thumbOf(c.photo); if (!bm) return;
        try {
          const k = Math.min(1, 256 / Math.max(bm.width, bm.height));
          const cv = document.createElement('canvas'); cv.width = Math.max(1, Math.round(bm.width * k)); cv.height = Math.max(1, Math.round(bm.height * k));
          const x = cv.getContext('2d', { willReadFrequently: true }); x.drawImage(bm, 0, 0, cv.width, cv.height);
          const cur = { ...(colorOf(store.get().project, c.photo) ?? {}) }; delete cur.exp; delete cur.wh; delete cur.bl;
          return setPhotoValues(c.photo, { ...cur, ...autoValues(x.getImageData(0, 0, cv.width, cv.height).data) }, false);
        } catch { ui.colorErr = 'Не удалось подобрать: не хватило памяти. Закройте лишние вкладки и попробуйте ещё раз'; return render(); }
      }
      case 'color-hide': { const c = selectedCell(); if (!c) return; ui.colorHide = ui.colorHide === c.photo ? null : c.photo; ui.colorErr = null; return render(); }
      case 'color-reset-one': { const c = selectedCell(); if (!c || persist.info().readOnly) return; const cur = { ...(colorOf(store.get().project, c.photo) ?? {}) }; delete cur[d.v]; return setPhotoValues(c.photo, cur, false); }
      case 'color-reset-all': { const c = selectedCell(); if (!c || persist.info().readOnly) return; return setPhotoValues(c.photo, {}, false); }
      case 'banner-close': return say(null, null);
      case 'narrow-ok': ui.narrowOk = true; return render();
      case 'tab': return ui.drawer === d.v ? closeDrawer() : openDrawer(d.v);
      case 'ltab': ui.ltab = d.v; if (uiPref.leftMin) { uiPref.leftMin = false; saveUiPref(); ui.focusFid = `ltab-${d.v}`; } return render();   // нажатие на вкладку свёрнутой рейки раскрывает панель
      case 'hide-left': uiPref.leftMin = true; saveUiPref(); ui.focusFid = 'show-left'; return render();
      case 'show-left': uiPref.leftMin = false; saveUiPref(); ui.focusFid = 'hide-left'; return render();
      case 'props-close': store.patch({ sel: null }); return render();
      case 'hide-panel': uiPref.propsMin = true; saveUiPref(); ui.focusFid = 'show-panel'; return render();
      case 'show-panel': uiPref.propsMin = false; saveUiPref(); ui.focusFid = 'hide-panel'; return render();
      case 'only-on': if (isNarrow()) return; ui.only = true; ui.crop = false; ui.focusFid = null; return render();
      case 'only-off': ui.only = false; ui.focusFid = null; return render();
      case 'drawer-close': return closeDrawer();
      case 'drawer-replace': return openDrawer('photo');
      case 'swap-cells': if (!s.sel || s.cur === COVER) return; ui.swapFrom = s.sel; ui.drawer = null; ui.focusFid = null; ui.banner = { kind: 'info', text: 'Выберите вторую ячейку для обмена', action: { act: 'swap-cancel', label: 'Отмена' } }; return render();
      case 'swap-cancel': ui.swapFrom = null; return say(null, null);
      case 'tour-yes': return tourYes();
      case 'tour-no': return tourNo();
      case 'tour-start': if (ui.dialog?.kind === 'settings') { if (tour.active() || print.busy() || ui.viewer?.open || ui.first || ui.preview) return; ui.dialog = null; ui.focusFid = null; } return tourAgain();
      case 'help-open': return void helpOpen();
      case 'help-ctx': return helpCtx(d.v);
      case 'help-ask-yes': return void helpGo(ui.helpAsk.topic);
      case 'help-ask-no': case 'help-ask-bg': ui.helpAsk = null; ui.focusFid = 'help-ctx'; return render();
      case 'help-ask-rem': ui.helpAsk.remember = !ui.helpAsk.remember; ui.focusFid = 'help-ask-rem'; return render();
      case 'news-open': if (ui.dialog?.kind === 'settings') { ui.dialog = null; } return whatsNew.open();
      case 'news-close': return whatsNew.close();
      case 'settings-open': if (settingsBusy()) return; return settings.open();
      case 'settings-storage': if (settingsBusy()) return; return settings.open({ tab: 'storage' });
      case 'checks': ui.dialog = { kind: 'checks' }; return render();
      case 'flip': return openFlip();
      case 'preview': ui.preview = true; ui.crop = false; ui.focusFid = 'preview-close'; return render();
      case 'preview-close': ui.preview = false; ui.focusFid = 'preview'; return render();
      case 'dlg-cancel': case 'dlg-cancel-bg': return closeDialog();
      case 'save-file': return void homeUi.quickSave();
      case 'save-as': if (waitText()) return say('info', waitText()); return void saveFile(true);
      case 'open-file': return void openFilePicker();
      case 'copy-link': return void copyLink();
      case 'share': return openShare();
      case 'share-go': return void shareGo();
      case 'share-cloud-link': if (ui.dialog?.cl) void clLink(ui.dialog); return;
      case 'share-cloud-copy': if (ui.dialog?.cl?.url) void clCopy(ui.dialog); return;
      case 'share-cloud-close': if (ui.dialog?.cl) void clClose(ui.dialog); return;
      case 'share-cloud-retry': if (ui.dialog?.cl) void clCheck(ui.dialog); return;
      case 'share-cloud-app': if (ui.dialog?.cl?.url) void clCopyApp(ui.dialog); return;
      case 'share-cloud-connect': return openStorage(ui.dialog);
      case 'open-yd': return ydOpen();
      case 'yd-check': case 'yd-retry': return void ydCheck(ui.dialog);
      case 'yd-go': return void ydGo(ui.dialog);
      case 'yd-stop': if (ui.dialog?.kind === 'ydlink') ui.dialog.stop = true; return;
      case 'share-where': ui.dialog = null; render(); return homeUi.openNew();
      case 'share-stop': if (ui.dialog?.kind === 'share') ui.dialog.stop = true; return;
      case 'share-folder': ui.dialog = null; render(); return void pickFolder();
      case 'share-savefile': ui.dialog = null; render(); return void saveFile(false);
      case 'open-package': return void openPackagePicker();
      case 'trial-open': if (isNarrow()) return; ui.dialog = { kind: 'trial' }; trial.open(); return render();
      case 'trial-mode': return void trial.setMode(d.v);
      case 'trial-cover': return void trial.toggleCover();
      case 'trial-print': return void trial.print();
      case 'export-open': exp.open(); ui.dialog = { kind: 'export' }; return render();
      case 'print': print.open(); ui.dialog = { kind: 'print' }; return render();
      case 'new-book': ui.dialog = { kind: 'new', ...newBookDefaults() }; return render();
      case 'nb-layer': if (resolve(ui.dialog.format)?.spineMmByPages.maxSpreads[d.v] === undefined) return; ui.dialog.layer = d.v; return render();
      case 'nb-format': { if (!resolve(d.v)) return; ui.dialog.format = d.v; ui.dialog.layer = layerFor(resolve(d.v), ui.dialog.layer); ui.focusFid = `nb-format-${d.v}`; return render(); }
      case 'nb-create': return void createBook();
      case 'ver-pick': return void persist.choose(ui.dialog.offer, d.v).then((r) => afterOpen(r, d.v === 'browser' ? 'Открыта версия из браузера' : 'Открыт файл'));
      case 'pb-copy': return void persist.openAsCopy().then(() => say('ok', 'Это копия книги: правки сохраняются в ней'));
      case 'pt-resume-old': print.resumeInterrupted(); ui.dialog = { kind: 'print' }; return render();
      case 'pt-dismiss': print.dismissInterrupted(); return render();
      case 'ab-open': return openAutobuild();
      case 'ab-way': if (ui.dialog?.kind === 'autobuild') { ui.dialog.way = d.v; ui.focusFid = `ab-way-${d.v}`; } return render();
      case 'ab-day': if (ui.dialog?.kind === 'autobuild') { ui.dialog.byDay = e.target.checked; ui.focusFid = 'ab-day'; } return render();
      case 'ab-dens': if (ui.dialog?.kind === 'autobuild') { ui.dialog.density = d.v; ui.focusFid = `ab-dens-${d.v}`; } return render();
      case 'ab-run': return void runAutobuild();
      case 'format-pick': {
        if (isNarrow() || d.v === s.project.format) return;
        const to = resolve(d.v);
        const av = to ? formatAvailability(s.project, to) : { ok: false, message: 'Формат не найден' };
        if (!av.ok) return say('warn', av.message);
        const plan = planFormatChange(s.project, profile, to);
        if (!plan.ok) return say('warn', plan.message);
        ui.dialog = { kind: 'format', plan, run: () => changeFormat(d.v) };
        return render();
      }
      case 'dd-toggle': return ddToggle();
      case 'preset-save': return presetOpen();
      case 'preset-ok': return presetSave();
      case 'preset-apply': return presetApply(d.v);
      case 'preset-del': return presetDelete(d.v);
      case 'preset-restore': return presetRestore();
      case 'my-save': ui.dialog = { kind: 'mylayout', name: nextName(ui.my), err: null }; return render();
      case 'my-ok': return mySave();
      case 'my-del': return myDelete(d.id);
      case 'my-restore': return myRestore();
      case 'dlg-ok': { const run = ui.dialog?.run; ui.dialog = null; run?.(); return render(); }
      case 'goto': return gotoItem(d);
      case 'add-spread': return changeCount(1);
      case 'del-spread': return askDelSpread();
      case 'snap-edit': ui.snaps.edit = d.id; ui.snaps.ask = null; ui.focusFid = 'sn-edit'; render(); return void root.querySelector('[data-snap-name]')?.select();
      case 'snap-ask': ui.snaps.ask = d.id; ui.snaps.edit = null; return render();
      case 'snap-no': ui.snaps.ask = null; return render();
      case 'snap-del': return void snapDelete(d.id);
      case 'snap-back': return openRestore(d.id);
      case 'dup': return dupSpread();
      case 'relayout': return doRelayout();
      case 'fill-empty': return doFill();
      case 'find-photo': return findPhoto(d.pid);
      case 'layer': return changeLayerTo(d.v);
      case 'cover-tpl': return apply(setCoverTemplate(s.project, d.v), 'Шаблон изменён, ');
      case 'cover-file': return void pickCoverFile();
      case 'cover-contain': return void apply(editContent(s.project, 'cover', 'full', (c) => fitContent(c, 'contain')));
      case 'cover-adjust': if (isNarrow()) return say('info', 'Подгонять обложку удобнее на компьютере'); store.patch({ sel: 'full' }); ui.crop = true; return render();
      case 'cover-frame': { const p = structuredClone(s.project); p.cover.frame = e.target.checked; p.revision += 1; store.commit(p); return render(); }
      case 'reach-layout': case 'reach-bg': case 'reach-spacing': ui.reach[d.act.slice(6)] = d.v; return render();
      case 'bg-reset': return apply(setSpreadBg(s.project, s.cur, null));
      case 'fit': return void editSelected((c) => fitContent(c, d.v));
      case 'dev': { const c = selectedCell(); return c ? void setDevOne(c.photo, d.v === 'raw') : undefined; }
      case 'dev-all': return void setDevAll();
      case 'dev-cancel': return cancelDevelop();
      case 'rotate': return void editSelected(rotateContent);
      case 'tilt-reset': ui.tilting = false; return void editSelected((ct) => tiltContent(ct, 0));
      case 'crop': if (!isNarrow() && selectedCell()) ui.crop = true; return render();
      case 'crop-done': ui.crop = false; return render();
      case 'swap': ui.crop = false; ui.ltab = 'photo'; if (isNarrow()) return openDrawer('photo'); return say('info', 'Нажмите другое фото в ленте слева');
      case 'clear': return clearSelected();
      case 'deselect': ui.crop = false; store.patch({ sel: null }); return render();
      case 'caption': return addCaption('blank');
      case 'caption-blank': return addCaption('blank');
      case 'caption-date': return addCaption('date');
      case 'scope': ui.scope = d.v; return render();
      case 'gmode': return changeGridMode(d.v);
      case 'gp': return applyGrid(ui.scope, Number(d.r), Number(d.c), d.key);
      case 'gp-apply': return d.key === 'cell' ? applyGrid({ cell: s.sel }, ui.cgp.rows, ui.cgp.cols, 'cell') : applyGrid(ui.scope, ui.gp.rows, ui.gp.cols, 'grid');
      case 'split-v': return applyGrid({ cell: s.sel }, 1, 2, 'cell');
      case 'split-h': return applyGrid({ cell: s.sel }, 2, 1, 'cell');
      case 'split-grid': ui.open.cellgrid = true; return render();
      case 'merge': { const cx = context(); const other = cx.merge[d.v]; if (!other) return; const r = mergeCellsAt(s.project, profile, s.cur, [s.sel, other]); store.patch({ sel: null }); return void apply(r, 'Ячейки объединены, '); }
      case 'remove-cell': { const r = removeCellAt(s.project, profile, s.cur, s.sel); store.patch({ sel: null }); return void apply(r, 'Ячейка убрана, '); }
      case 'pair': return void apply(applyFontPair(s.project, d.v));
      case 'text-smaller': return patchText({ sizePt: (context().selText?.block.sizePt ?? 24) - 2 });
      case 'text-larger': return patchText({ sizePt: (context().selText?.block.sizePt ?? 24) + 2 });
      case 'text-align': return patchText({ align: d.v });
      case 'add-text': {
        const r = addTextAt(s.project, profile, atOf(s), {});
        if (!r.ok) return say('warn', r.message);
        store.commit(r.project); store.patch({ sel: r.id }); ui.ltab = 'text'; ui.banner = null; return render();
      }
      case 'del-text': { const cx = context(); if (!cx.selText) return; const r = removeSpreadText(s.project, atOf(s), cx.selText.id); store.patch({ sel: null }); return void apply(r); }
      case 'pick-text': store.patch({ sel: d.v }); return render();
      case 'font': return patchText({ font: d.v });
      case 'align': return patchText({ align: d.v });
      case 'aware-cell': { if (!s.sel) return; return void apply(setAwareFold(s.project, s.cur, s.sel, e.target.checked)); }
      case 'aware': { const cx = context(); if (!cx.selText) return; return void apply(setAwareFold(s.project, s.cur, cx.selText.id, e.target.checked)); }
      default:
        if (/^(save-open|save-menu|out-menu)$/.test(d.act ?? '') && waitText()) { ui.saveMenu = false; return say('info', waitText()); }
        if (/^(save-open|save-menu|out-menu|sv-|sm-|cp-)/.test(d.act ?? '') && saveUi.act(d.act, d)) return;
        if (d.act?.startsWith('home-') && homeUi.act(d.act, d)) return;
        if (d.act?.startsWith('hub-') && projects.act(d.act, d)) return;
        if (d.act?.startsWith('ydb-') && ydb.act(d.act, d)) return;
        if (ui.dialog?.kind === 'settings' && settings.act(d.act, d)) return;
        if (d.act?.startsWith('pt-')) return void print.act(d.act, d, e);
        if (d.act?.startsWith('ex-')) return void exp.act(d.act, d);
    }
  });

  // Поля ввода: пока вводят или тянут ползунок — промежуточный вид; по окончании — одна запись в истории.
  root.addEventListener('input', (e) => {
    const el = e.target;
    if (el.matches('[data-color]')) return setColor(el, true);
    if (homeUi.input(el) || projects.input(el) || saveUi.input(el) || ydb.input(el)) return;
    if (el.matches('[data-pt-name]')) return void print.act('pt-name', { v: el.value }, e);
    if (el.matches('[data-share]') && ui.dialog?.kind === 'share') { ui.dialog.name = el.value; return; }
    if (el.matches('[data-yd]') && ui.dialog?.kind === 'ydlink') { ui.dialog.url = el.value; ui.dialog.err = null; return; }
    if (el.matches('[data-nb]') && ui.dialog?.kind === 'new') { ui.dialog[el.dataset.nb] = el.value; return render(); }
    if (ui.dialog?.kind === 'settings' && settings.input(el)) return;
    if (el.matches('[data-prname]') && ui.dialog?.kind === 'preset') { ui.dialog.name = el.value; ui.dialog.err = null; return; }
    if (el.matches('[data-myname]') && ui.dialog?.kind === 'mylayout') { ui.dialog.name = el.value; ui.dialog.err = null; return; }
    if (el.matches('[data-field]') && el.dataset.field !== 'title') setField(el, true);
  });
  root.addEventListener('change', (e) => {
    const el = e.target;
    if (projects.change(el)) return;
    if (el.matches('[data-dtext]')) return setTextById(el.dataset.dtext, el.value);
    if (el.matches('[data-tfont]')) return patchText({ font: el.value });
    if (el.matches('[data-color]')) return setColor(el, false);
    if (el.matches('[data-field^="col:"]') && keyAt > performance.now() - 150) {   // стрелки: серия нажатий (пауза до 1 с) = один шаг «Отменить»
      clearTimeout(colorTimer);
      colorTimer = setTimeout(flushColor, 1000);
      return;
    }
    if (el.matches('[data-field]')) setField(el, false);
  });
  let keyAt = 0; let colorTimer = null;
  const flushColor = () => { clearTimeout(colorTimer); colorTimer = null; if (store.pending()) { store.commit(store.get().project, { keepSel: true }); render(); } };
  // Лупа на миниатюре (§50.3) — не настоящая кнопка (внутри карточки-кнопки): Enter и пробел нажимают её
  root.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('.find')) { e.preventDefault(); e.stopPropagation(); e.target.click(); } }, true);
  root.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches?.('[data-yd]')) { e.preventDefault(); void ydCheck(ui.dialog); } });
  root.addEventListener('keydown', (e) => {
    if (e.target.matches?.('[data-field^="col:"]')) keyAt = performance.now(); }, true);
  root.addEventListener('focusout', (e) => { if (colorTimer && e.target.matches?.('[data-field^="col:"]')) flushColor(); });

  /* перетаскивание: фото из ленты в ячейку, ячейка в ячейку, файлы с компьютера в окно */
  root.addEventListener('dragstart', (e) => {
    const ph = e.target.closest('[data-photo]');
    const ce = e.target.closest('.cell[data-cell]');
    if (ph) { ui.drag = { photo: ph.dataset.photo }; e.dataTransfer.setData('text/plain', 'photo'); e.dataTransfer.effectAllowed = 'copyMove'; setTimeout(() => ph.classList.add('dragging')); }
    else if (ce) { ui.drag = { cell: ce.dataset.cell }; e.dataTransfer.setData('text/plain', 'cell'); e.dataTransfer.effectAllowed = 'move'; }
  });
  root.addEventListener('dragend', () => { ui.drag = null; root.querySelectorAll('.drop,.dragging').forEach((x) => x.classList.remove('drop', 'dragging')); });
  document.addEventListener('dragover', (e) => {
    e.preventDefault();
    const c = e.target.closest?.('.cell[data-cell]');
    root.querySelectorAll('.cell.drop').forEach((x) => x !== c && x.classList.remove('drop'));
    if (c && ui.drag) c.classList.add('drop');
  });
  document.addEventListener('drop', async (e) => {
    e.preventDefault();
    const c = e.target.closest?.('.cell[data-cell]');
    const s = store.get();
    const d = ui.drag;
    ui.drag = null;
    root.querySelectorAll('.drop,.dragging').forEach((x) => x.classList.remove('drop', 'dragging'));
    if (d?.photo && c) return putPhoto(c.dataset.cell, d.photo);
    if (d?.cell) {
      if (!c) return say('warn', 'Сюда фото поставить нельзя');
      if (s.cur === COVER) return;
      return void apply(movePhotoAt(s.project, s.cur, d.cell, c.dataset.cell));
    }
    if (d) return;
    const list = await filesFromDrop(e.dataTransfer);
    const book = list.find((x) => x.file.name.toLowerCase().endsWith(FILE_EXT));
    if (book) return handleOpen(await persist.openFile(book.file));
    importList(list);
  });

  /* края блоков (§38.1): тянуть мышью или пальцем; стрелки 8 px, с Shift 32 px; Home и двойной щелчок — по умолчанию */
  let paneDrag = null;
  root.addEventListener('pointerdown', (e) => {
    const ed = e.target.closest?.('.sizer');
    if (!ed || e.button !== 0) return;
    e.preventDefault();
    const k = ed.dataset.edge;
    paneDrag = { k, x: e.clientX, y: e.clientY, start: paneNow()[k], el: ed };
    ed.classList.add('drag');
    document.body.classList.add('resizing');
    try { ed.setPointerCapture(e.pointerId); } catch { /* указатель исчез */ }
  });
  root.addEventListener('pointermove', (e) => {
    if (!paneDrag) return;
    const { k, start } = paneDrag;
    const kk = rootK();   // при масштабе интерфейса сдвиг указателя переводится в эффективные пиксели
    paneSet(k, start + (k === 'film' ? paneDrag.y - e.clientY : k === 'props' ? paneDrag.x - e.clientX : e.clientX - paneDrag.x) / kk, false);
  });
  const paneEnd = () => {
    if (!paneDrag) return;
    paneDrag.el.classList.remove('drag');
    document.body.classList.remove('resizing');
    paneDrag = null;
    pane.save(ls, paneSaved);
  };
  root.addEventListener('pointerup', paneEnd);
  root.addEventListener('pointercancel', paneEnd);
  root.addEventListener('lostpointercapture', paneEnd);
  root.addEventListener('dblclick', (e) => { const ed = e.target.closest?.('.sizer'); if (ed) paneSet(ed.dataset.edge, pane.DEFAULTS[ed.dataset.edge], true); });
  root.addEventListener('keydown', (e) => {
    const ed = e.target.closest?.('.sizer');
    if (!ed) return;
    const k = ed.dataset.edge, step = e.shiftKey ? 32 : 8;
    const grow = k === 'panel' ? 'ArrowRight' : k === 'props' ? 'ArrowLeft' : 'ArrowUp';
    const less = k === 'panel' ? 'ArrowLeft' : k === 'props' ? 'ArrowRight' : 'ArrowDown';
    const now = paneNow()[k];
    if (e.key === grow) paneSet(k, now + step, true);
    else if (e.key === less) paneSet(k, now - step, true);
    else if (e.key === 'Home') paneSet(k, pane.DEFAULTS[k], true);
    else return;
    e.preventDefault();
    e.stopPropagation();
  });

  /* режим «Кадр»: перетаскивание сдвигает кадр, колесо меняет масштаб */
  let panning = null;
  root.addEventListener('pointerdown', (e) => {
    const el = e.target.closest('.cell.cropping');
    if (!el || e.button !== 0 || e.target.closest('[data-rot-handle]')) return;
    const c = selectedCell();
    const sp = root.querySelector('.spread');
    if (!c || !sp) return;
    const m = metaOf(c.photo);
    const cx = context();
    const swap = (cx.content?.rot ?? 0) % 180 !== 0;
    const pw = swap ? m.h : m.w; const ph = swap ? m.w : m.h;
    const crop0 = focusFrame(cx.content);
    const win = cropWindow(pw, ph, c.rect.w / c.rect.h, crop0);
    panning = { x: e.clientX, y: e.clientY, crop0, rect: c.rect, fw: win.w / pw, fh: win.h / ph, mmPerPx: page().size.w / sp.getBoundingClientRect().width, id: c.id };
    try { el.setPointerCapture(e.pointerId); } catch { /* указатель мог исчезнуть */ }
    e.preventDefault();
  });
  const page = () => layoutOf(store.get().cur);
  /* уголок поворота: тянуть по кругу вокруг центра ячейки; Shift — шаг 5° */
  let rotating = null;
  root.addEventListener('pointerdown', (e) => {
    const h = e.target.closest?.('[data-rot-handle]');
    if (!h || e.button !== 0) return;
    const c = selectedCell(); const cell = h.closest('.cell');
    if (!c || !cell || persist.info().readOnly) return;
    const r = cell.getBoundingClientRect();
    const x0 = r.left + r.width / 2; const y0 = r.top + r.height / 2;
    rotating = { x0, y0, a0: Math.atan2(e.clientY - y0, e.clientX - x0), t0: context().content?.tilt ?? 0, id: c.id, moved: false };
    ui.tilting = true;
    try { h.setPointerCapture(e.pointerId); } catch { /* указатель мог исчезнуть */ }
    e.preventDefault(); e.stopPropagation();
  });
  root.addEventListener('pointermove', (e) => {
    if (!rotating) return;
    const q = rotating;
    let t = normTilt(q.t0 + ((Math.atan2(e.clientY - q.y0, e.clientX - q.x0) - q.a0) * 180) / Math.PI);
    if (e.shiftKey) t = normTilt(Math.round(t / 5) * 5);
    const s = store.get();
    const r = editContent(s.project, s.cur === COVER ? 'cover' : s.cur, q.id, (ct) => tiltContent(ct, t));
    if (r.ok) { q.moved = true; store.preview(r.project); render(); }
  });
  const endRot = () => { if (!rotating) return; const moved = rotating.moved; rotating = null; ui.tilting = false; if (moved) store.commit(store.get().project); render(); };
  root.addEventListener('pointerup', endRot);
  root.addEventListener('pointercancel', endRot);
  root.addEventListener('pointermove', (e) => {
    if (!panning) return;
    const p = panning;
    const dx = (e.clientX - p.x) * p.mmPerPx; const dy = (e.clientY - p.y) * p.mmPerPx;
    const s = store.get();
    const r = editContent(s.project, s.cur === COVER ? 'cover' : s.cur, p.id, (ct) => cropContent(ct, { zoom: p.crop0.zoom, cx: p.crop0.cx - (dx / p.rect.w) * p.fw, cy: p.crop0.cy - (dy / p.rect.h) * p.fh }));
    if (r.ok) { p.moved = true; store.preview(r.project); render(); }
  });
  const endPan = () => { if (!panning) return; const moved = panning.moved; panning = null; if (moved) store.commit(store.get().project); render(); };
  root.addEventListener('pointerup', endPan);
  root.addEventListener('pointercancel', endPan);
  /* границы ячеек и тексты: тянуть мышью прямо на холсте */
  let drag = null;
  let dragged = false;
  const mmPerPx = () => { const sp = root.querySelector('.spread'); return sp ? layoutOf(store.get().cur).size.w / sp.getBoundingClientRect().width : 1; };
  const grab = (e, info) => { drag = { ...info, x: e.clientX, y: e.clientY, mm: mmPerPx(), moved: false }; try { e.target.setPointerCapture(e.pointerId); } catch { /* указатель исчез */ } e.preventDefault(); };

  root.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    const bh = e.target.closest('.bh');
    if (bh) { bh.classList.add('drag'); return grab(e, { kind: 'border', axis: bh.dataset.axis, b: Number(bh.dataset.b), el: bh }); }
    const th = e.target.closest('.thandle');
    const tb = e.target.closest('.tbox');
    const t = context().selText;
    if (th && t) return grab(e, { kind: 'resize', h: th.dataset.h, id: t.id, rect0: { ...t.rect } });
    if (tb && t && tb.dataset.text === t.id && !t.vertical && ui.editText !== t.id) { tb.classList.add('moving'); return grab(e, { kind: 'move', id: t.id, rect0: { ...t.rect }, el: tb }); }
  });
  root.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const d = drag;
    const dx = (e.clientX - d.x) * d.mm; const dy = (e.clientY - d.y) * d.mm;
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 3) return;
    d.moved = true;
    const s = store.get();
    const L = layoutOf(s.cur);
    const { w: W, h: H } = L.size;
    if (d.kind === 'border') {
      const sp = s.project.spreads[s.cur];
      const a = workArea(profile, sp.marginMm);
      const rect = root.querySelector('.spread').getBoundingClientRect();
      const mm = d.axis === 'v' ? (e.clientX - rect.left) * d.mm : (e.clientY - rect.top) * d.mm;
      const frac = d.axis === 'v' ? (mm - a.x) / a.w : (mm - a.y) / a.h;
      const r = moveBorderAt(s.project, profile, s.cur, d.axis, d.b, frac, { snap: !e.altKey });
      if (r.ok) { store.preview(r.project); render(); }
      return;
    }
    const r0 = d.rect0;
    let rect;
    if (d.kind === 'move') {
      let x = Math.min(W - r0.w, Math.max(0, r0.x + dx));
      const y = Math.min(H - r0.h, Math.max(0, r0.y + dy));
      if (Math.abs(x + r0.w / 2 - W / 2) < 2 && !e.altKey) x = W / 2 - r0.w / 2;   // притягивается к середине страницы
      rect = { x, y, w: r0.w, h: r0.h };
    } else {
      let { x, y, w, h } = r0;
      if (d.h.includes('e')) w = Math.max(10, r0.w + dx);
      if (d.h.includes('s')) h = Math.max(5, r0.h + dy);
      if (d.h.includes('w')) { w = Math.max(10, r0.w - dx); x = r0.x + r0.w - w; }
      if (d.h.includes('n')) { h = Math.max(5, r0.h - dy); y = r0.y + r0.h - h; }
      x = Math.max(0, x); y = Math.max(0, y); w = Math.min(w, W - x); h = Math.min(h, H - y);
      rect = { x, y, w, h };
    }
    patchText({ rect }, true);
  });
  const endDrag = () => {
    if (!drag) return;
    const d = drag;
    drag = null;
    d.el?.classList.remove('drag', 'moving');
    if (d.moved) { dragged = true; setTimeout(() => { dragged = false; }); if (store.pending()) store.commit(store.get().project); render(); }
  };
  root.addEventListener('pointerup', endDrag);
  root.addEventListener('pointercancel', endDrag);

  // правка текста на месте: двойной щелчок или Enter
  const startEdit = (id) => {
    ui.editText = id;
    render();
    const ta = root.querySelector('.tedit');
    if (ta) { ta.focus(); ta.select(); }
  };
  root.addEventListener('dblclick', (e) => {
    const tb = e.target.closest('.tbox[data-text]');
    if (tb) { store.patch({ sel: tb.dataset.text }); startEdit(tb.dataset.text); }
  });
  root.addEventListener('focusout', (e) => {
    if (e.target.matches?.('[data-snap-name]') && ui.snaps.edit === e.target.dataset.snapName) return void snapRename(e.target);
    if (!e.target.matches?.('.tedit')) return;
    ui.editText = null;
    if (store.pending()) store.commit(store.get().project);
    render();
  });

  // «как в Word»: квадратики подсвечиваются от угла до наведённого, внизу подпись «строк × столбцов»
  root.addEventListener('pointerover', (e) => {
    const g = e.target.closest?.('.gp');
    if (!g) return;
    const box = g.closest('.gridpick');
    const R = Number(g.dataset.r); const C = Number(g.dataset.c);
    box.querySelectorAll('.gp').forEach((x) => x.classList.toggle('on', Number(x.dataset.r) <= R && Number(x.dataset.c) <= C));
    box.querySelector('.gp-label').textContent = `${R} × ${C}`;
  });
  root.addEventListener('pointerout', (e) => {
    const box = e.target.closest?.('.gridpick');
    if (!box || box.contains(e.relatedTarget)) return;
    box.querySelectorAll('.gp.on').forEach((x) => x.classList.remove('on'));
    const l = box.querySelector('.gp-label');
    l.textContent = l.dataset.def;
  });

  let wheelTimer = 0;
  root.addEventListener('wheel', (e) => {
    if (!e.target.closest('.cell.cropping')) return;
    e.preventDefault();
    const s = store.get();
    const c = selectedCell();
    if (!c) return;
    const cur = focusFrame(context().content);
    const z = Math.min(4, Math.max(1, cur.zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1)));
    const r = editContent(s.project, s.cur === COVER ? 'cover' : s.cur, c.id, (ct) => cropContent(ct, { zoom: z, cx: cur.cx, cy: cur.cy }));
    if (!r.ok) return;
    store.preview(r.project); render();
    clearTimeout(wheelTimer);
    wheelTimer = setTimeout(() => { store.commit(store.get().project); render(); }, 250);   // колесо крутят серией: одна запись в истории
  }, { passive: false });

  document.addEventListener('keydown', (e) => {
    if (ui.viewer?.open) return;   // листалка ведёт клавиши сама
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.code === 'KeyS') { e.preventDefault(); return ui.first ? undefined : void homeUi.quickSave(); }
    if (ui.first && e.key === 'Escape' && !ui.dialog && projects.closeMenu()) { e.preventDefault(); return; }
    if (ui.first && (e.key === 'Enter' || e.key === ' ') && e.target.matches?.('.bookcard[data-act], .menu-pop .dd-o')) { e.preventDefault(); return void e.target.click(); }
    if (e.target.matches?.('[data-snap-name]')) {   // переименование снимка: Enter сохраняет, Esc отменяет (§25.4)
      if (e.key === 'Enter') { e.preventDefault(); return void snapRename(e.target); }
      if (e.key === 'Escape') { e.preventDefault(); const id = ui.snaps.edit; ui.snaps.edit = null; ui.focusFid = `sn-n-${id}`; return render(); }
      return;
    }
    if (ui.first && (e.ctrlKey || e.metaKey)) return;
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.code === 'KeyD' && !ui.dialog && !/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && !e.target.isContentEditable) { e.preventDefault(); return dupSpread(); }
    if (ui.preview && !ui.dialog) {
      if (e.key === 'Escape') { e.preventDefault(); ui.preview = false; ui.focusFid = 'preview'; return render(); }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); return go(store.get().cur + (e.key === 'ArrowLeft' ? -1 : 1)); }
    }
    if (ui.dialog?.kind === 'settings' && settings.key(e)) return;
    if (ui.dialog?.kind === 'yd' && ydb.key(e)) return;
    if (e.key === 'Escape' && ui.helpAsk) { e.preventDefault(); ui.helpAsk = null; ui.focusFid = 'help-ctx'; return render(); }
    if (e.key === 'Escape' && ui.saveMenu) { ui.saveMenu = false; return render(); }
    if (e.key === 'Escape' && ui.dialog) return closeDialog();
    if (e.key === 'Escape' && ui.drawer) return closeDrawer();
    if (e.key === 'Escape' && screen.splitLayout(sc()) && context().selCell) { store.patch({ sel: null }); return render(); }
    if (e.key === 'Escape' && ui.swapFrom) { ui.swapFrom = null; return say(null, null); }
    if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft' || e.key === 'ArrowDown' || e.key === 'ArrowUp') && !ui.dialog && e.target.matches?.('[data-act="format-pick"]')) {
      e.preventDefault();   // стрелки только двигают фокус; формат выбирается Enter или пробелом
      const tiles = [...root.querySelectorAll('[data-act="format-pick"]')].filter((b) => b.getAttribute('aria-disabled') !== 'true');
      const i = tiles.indexOf(e.target);
      const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : tiles.length - 1;
      tiles[(i + step) % tiles.length]?.focus();
      return;
    }
    if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft' || e.key === 'ArrowDown' || e.key === 'ArrowUp') && ui.dialog?.kind === 'new' && e.target.matches('[data-act="nb-format"]')) {
      e.preventDefault();
      const ids = formatList(catalog).map((f) => f.id);
      const to = ids[(ids.indexOf(e.target.dataset.v) + (e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : ids.length - 1)) % ids.length];
      ui.dialog.format = to; ui.dialog.layer = layerFor(resolve(to), ui.dialog.layer); ui.focusFid = `nb-format-${to}`;
      return render();
    }
    if (e.key === 'Enter' && ui.dialog?.kind === 'preset' && e.target.matches('[data-prname]')) { e.preventDefault(); return void presetSave(); }
    if (ui.dd && !ui.dialog) {
      if (e.key === 'Escape') { e.preventDefault(); ui.dd = false; ui.focusFid = 'dd-t-style'; return render(); }
      if (e.target.closest?.('.dd-l')) {
        const items = [...root.querySelectorAll('.dd-l .dd-o:not([aria-disabled="true"])')];
        const i = items.indexOf(e.target.closest('.dd-o'));
        if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.dd-o')) { e.preventDefault(); return void e.target.click(); }
        if (e.key === 'Delete' && e.target.matches('.dd-o[data-act="preset-apply"]')) { e.preventDefault(); return presetDelete(e.target.dataset.v); }
        if (e.key === 'ArrowRight' && e.target.matches('.dd-o') && e.target.querySelector('.dd-x')) { e.preventDefault(); return void e.target.querySelector('.dd-x').focus(); }
        if (e.key === 'ArrowLeft' && e.target.matches('.dd-x')) { e.preventDefault(); return void e.target.closest('.dd-o').focus(); }
        const to = moveIndex(e.key, i, items.length);
        if (to != null) { e.preventDefault(); return void items[to].focus(); }
        if (e.key === 'Tab') { ui.dd = false; return render(); }
      }
    }
    if (e.key === 'ArrowDown' && !ui.dialog && !ui.dd && e.target.matches?.('[data-fid="dd-t-style"]')) { e.preventDefault(); return ddToggle(); }
    if (e.key === 'Enter' && ui.dialog?.kind === 'mylayout' && e.target.matches('[data-myname]')) { e.preventDefault(); return void mySave(); }
    if (e.key === 'Enter' && ui.dialog?.kind === 'new' && e.target.matches('[data-nb]')) { e.preventDefault(); return void createBook(); }
    if (e.key === 'Tab' && ui.dialog) {
      const f = [...root.querySelectorAll('.dialog button:not([aria-disabled="true"]), .dialog [tabindex="0"]')];
      if (!f.length) return;
      const i = f.indexOf(document.activeElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
      return;
    }
    const mv = e.altKey && !e.ctrlKey && !e.metaKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight') ? e.target.closest?.('.film .thumb[data-sort]') : null;
    if (mv) {
      e.preventDefault();
      if (reorder.active() || !canReorder()) return;
      const n = store.get().project.spreads.length; const from = Number(mv.dataset.go); const to = from + (e.key === 'ArrowLeft' ? -1 : 1);
      if (to < 0 || to >= n) return say('info', to < 0 ? 'Это первый разворот' : 'Это последний разворот');
      return void reorderSpread(from, to, (a, b) => `Разворот ${a + 1} теперь на месте ${b + 1} из ${n}`);
    }
    const typing = e.target.matches?.('input,textarea,select');
    if (!typing && !e.target.isContentEditable && isHelpKey(e) && !ui.dialog) { e.preventDefault(); return openKeys(); }
    if (sc().tv && !ui.first && !typing && !e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && /^Arrow(Left|Right|Up|Down)$/.test(e.key) && document.activeElement?.matches?.('button,[role=tab],.cell,.thumb,[tabindex="0"]') && root.contains(document.activeElement)) {
      // «ТВ»: стрелки переводят фокус между блоками (рейка, холст, лента, правая панель), ЛОГИКА §60.6
      const els = [...root.querySelectorAll('button:not([disabled]):not([aria-disabled="true"]),[role=tab],.cell,.thumb,[tabindex="0"]')].filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; });
      const items = els.map((el, id) => { const r = el.getBoundingClientRect(); return { id, x: r.left, y: r.top, w: r.width, h: r.height }; });
      const to = screen.nextFocus(items, els.indexOf(document.activeElement), e.key.slice(5).toLowerCase());
      if (to !== null) { e.preventDefault(); els[to].focus(); els[to].scrollIntoView?.({ block: 'nearest', inline: 'nearest' }); return; }
    }
    if (e.code === 'KeyF' && !typing && !e.ctrlKey && !e.metaKey && !e.altKey && !ui.dialog && !ui.first && !ui.preview && !isNarrow()) { ui.only = !ui.only; ui.crop = false; return render(); }   // «Только холст» (§60.7)
    if (typing) { if (e.key === 'Escape' && e.target.matches('[data-field]')) { store.cancelPreview(); render(); e.target.blur(); } return; }
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.code === 'KeyZ') { e.preventDefault(); ui.banner = null; ui.crop = false; store.undo(); return render(); }
    if ((e.ctrlKey || e.metaKey) && (e.code === 'KeyY' || (e.shiftKey && e.code === 'KeyZ'))) { e.preventDefault(); ui.banner = null; ui.crop = false; store.redo(); return render(); }
    const s = store.get();
    if (e.key === 'Escape' && (s.sel || ui.crop)) { if (ui.crop) ui.crop = false; else store.patch({ sel: null }); return render(); }
    if ((e.key === 'Delete' || e.key === 'Backspace') && s.sel) {
      e.preventDefault();
      const cx = context();
      if (cx.selText && cx.selText.role === 'text') { const r = removeSpreadText(s.project, atOf(s), cx.selText.id); store.patch({ sel: null }); return void apply(r); }
      if (cx.selCell) return clearSelected();
      return;
    }
    if (e.key === 'Enter' && s.sel && !e.target.matches?.('button') && context().selText && !context().selText.vertical) { e.preventDefault(); return startEdit(s.sel); }
    if (e.key === 'Enter' && s.sel && !e.target.matches?.('button')) { if (selectedCell() && !isNarrow()) { e.preventDefault(); ui.crop = true; return render(); } }
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('.cell[data-cell]')) { e.preventDefault(); store.patch({ sel: e.target.dataset.cell }); return render(); }
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('.tbox[data-text]')) { e.preventDefault(); store.patch({ sel: e.target.dataset.text }); ui.ltab = 'text'; return render(); }
    const cx = context();
    if (cx.selText && !cx.selText.vertical && e.key.startsWith('Arrow')) {
      e.preventDefault();
      const d = e.shiftKey ? 5 : 1;
      const r = cx.selText.rect;
      const patch = e.key === 'ArrowLeft' ? { x: r.x - d } : e.key === 'ArrowRight' ? { x: r.x + d } : e.key === 'ArrowUp' ? { y: r.y - d } : { y: r.y + d };
      return patchText({ rect: { ...r, ...patch } });
    }
    if (!s.sel && e.key === 'ArrowLeft') go(s.cur - 1);
    if (!s.sel && e.key === 'ArrowRight') go(s.cur + 1);
  });

  let raf = 0;
  const again = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { root.classList.toggle('narrow', isNarrow()); paneApply(); panePlace(); paint(); placePill(); fitTop(); }); };
  window.addEventListener('resize', () => { render(); });
  new ResizeObserver(again).observe(root);

  // Ссылку #book= вставили в уже открытое приложение: страница не перезагружается, поэтому слушаем сами (ЛОГИКА §20.4).
  let linkBusy = false;
  window.addEventListener('hashchange', async () => {
    const yd = parseYdHash(location.hash);
    const link = yd ?? parseBookHash(location.hash);
    if (!link) return;
    if (linkBusy || ui.viewer?.open || print.busy() || ui.dialog?.phase === 'run') {
      history.replaceState(null, '', location.pathname + location.search);
      return say('warn', 'Сейчас идёт другая работа. Закончите её и откройте ссылку ещё раз');
    }
    linkBusy = true;
    try { if (yd) openYdLink(yd); else await openBookLink(link); } finally { linkBusy = false; }
  });

  /* ---------- перенос разворотов в ленте (ЛОГИКА §21) ---------- */
  const canReorder = () => store.get().project.spreads.length > 1 && !ui.viewer?.open && !ui.dialog && !ui.crop && !ui.editText && !print.busy() && !linkBusy && !persist.info().readOnly;
  // Перенос с места from на место to. Сообщение: text(from, to).
  function reorderSpread(from, to, text) {
    if (!canReorder()) return false;
    const s = store.get();
    const r = moveSpread(s.project, from, to);
    if (!r.ok) return false;
    store.commit(r.project);
    if (store.get().project !== r.project) return false;   // правка не принята (только чтение)
    store.patch({ cur: to, sel: null });
    ui.crop = false; ui.swapFrom = null; ui.focusFid = `go-${to}`;
    ui.banner = { kind: 'info', text: text(from, to), undo: true };
    render();
    return true;
  }
  const reorder = createReorder({
    root, canStart: canReorder, edgeHtml: { l: ic('back'), r: ic('forward') },
    onDrop: (from, to) => reorderSpread(from, to, (a, b) => `Разворот ${a + 1} перенесён на место ${b + 1}`),
  });

  window.__app = { store, lib, ui, profile, render, fonts, context, checks, layoutOf, persist, print, exporter, tour, home, homeUi };   // для проверки в браузере
  try {
    const st = await persist.start(location.hash);
    if (st.how === 'link') history.replaceState(null, '', location.pathname + location.search);
    if (st.how === 'link' && st.ok === false) ui.first = true, ui.dialog = { kind: 'openerr', text: st.message };
    else if (st.how === 'link') { const miss = missingPhotos(); ui.banner = { kind: miss ? 'warn' : 'ok', text: `Книга открыта по ссылке${miss ? `. Не найдено ${miss} фото` : ''}`, ...(miss ? { action: { act: 'add-photos', label: 'Указать папку' } } : {}) }; }
    else if (st.how === 'first') { ui.first = true; if (st.corrupt) ui.dialog = { kind: 'openerr', text: st.corrupt }; }
    else if (st.how === 'recent' && missingPhotos()) ui.banner = { kind: 'warn', text: `Книга открыта из браузера. Не найдено ${missingPhotos()} фото`, action: { act: 'add-photos', label: 'Указать папку' } };
    if (location.hash === '#/projects') { ui.first = true; ui.banner = null; }   // адрес страницы проектов: открыта она, а не последняя книга (ЛОГИКА §51.11.3)
    // Ссылки #book= и #yd= читаем до projects.boot(): без книг он заменяет адрес на #/projects, и ссылка терялась (ЛОГИКА §56).
    const bookLink = st.how === 'link' ? null : parseBookHash(location.hash);
    const ydLink = st.how === 'link' ? null : parseYdHash(location.hash);
    projects.boot();
    if (bookLink) { render(); await openBookLink(bookLink); }
    if (ydLink) { render(); openYdLink(ydLink); }
  } catch (e) { console.error(e); }
  ui.booted = true;
  render();
}

boot().catch((e) => { document.body.innerHTML = `<pre style="padding:16px">Не удалось запустить: ${esc(e.message)}</pre>`; console.error(e); });
