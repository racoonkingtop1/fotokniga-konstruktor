// Окно «Настройки» (ЛОГИКА §48): пресеты цвета и пороги проверок. Значения человека и компьютера, в книгу не пишутся.
// Решения — core/settings.js и core/presets.js; здесь состояние окна, шаги и разметка.

import { esc, ic, tip, seg, plural } from './html.js';
import { keysBodyHtml } from './keys.js';
import { CURRENT } from '../core/releases.js';
import { SIZES, SIZE_LABEL } from '../core/screen.js';
import { setField as setSetting, checkField, resetSection, isDefaultSection, writeSettings, RANGES } from '../core/settings.js';
import { freeLine, usedLine, clearedText, cacheLine, bytesText } from '../core/storages.js';
import { CAPS_GB, capBytes, readCapGb, writeCapGb } from '../core/photocache.js';
import { writePresets, renamePreset, replacePreset, unreplacePreset, movePreset, removePreset, restorePreset, exportPresets, importPresets, newPresetId, PRESETS_MAX, NAME_MAX, IMPORT_MAX_BYTES } from '../core/presets.js';

const FILE_NAME = 'fotokniga-presets.json';
const STORE_FAIL = 'Браузер не даёт сохранить настройки. Они действуют только в этом окне';
const NOT_FILE = 'Это не файл пресетов. Ничего не добавлено';

// Поля раздела «Проверка книги»: подпись, пояснение под полем.
const NUM = {
  darkY: ['Почти чёрным считается пиксель с яркостью не больше', 'из 255 · по умолчанию 20 · допустимо 5…60'],
  darkShare: ['Предупреждать, если таких пикселей не меньше, %', 'по умолчанию 50 · допустимо 10…90, шаг 5'],
  dpiGood: ['«Хорошо» от', 'по умолчанию 200 · допустимо 150…300, шаг 10'],
  dpiMedium: ['«Среднее» от', 'по умолчанию 150 · от 100, меньше «Хорошо» минимум на 10'],
  dpiBlurry: ['Ниже — заметно размыто', 'по умолчанию 100 · от 50, меньше «Среднее» минимум на 10'],
};

// deps: { ui, storage, render, shell, readOnly(), source() → { photo, label } | null, valuesOf(photo) → значения цвета | null, summary(values) → { count, text } }
// onConnected() — Диск подключён: дом проекта в облаке перечитывается сам (§51.14.4)
// outbox — очередь отправки (§51.17.1); sendNow() — «Отправить сейчас» для открытого проекта; openId() — номер открытой книги | null
// onAutoChange() — настройка автосохранения изменилась: таймер переставляется сразу (§55.1)
// openYd() — окно «Из Яндекс.Диска…» изнутри проекта (§51.17.2, §51.18.3)
// cache() → кеш фото | null (нет OPFS); projectsSize() → { ok, bytes, count, over } | { ok:false, message } — «Занято проектами» (§51.16.4)
export function createSettings({ narrow = () => false, tourOff = () => false, ui, storage, render, shell, readOnly, source, valuesOf, summary, cloud, onConnected = () => {}, cache = () => null, projectsSize = null, outbox = null, sendNow = async () => {}, openId = () => null, openYd = () => {}, onAutoChange = () => {}, view = null }) {   // view: { size(), set(v) → сохранено?, info() → { k, cls, zoom } } — «Размер интерфейса» (§60.6)
  const dlg = () => (ui.dialog?.kind === 'settings' ? ui.dialog : null);
  const say = (d, kind, text, action = null) => { d.msg = text ? { kind, text, action } : null; };

  // opts.tab — сразу на этот раздел; opts.back — окно, в которое вернуться после «Готово» и после входа в Яндекс.Диск (§51.14.4).
  function open({ tab, back } = {}) {
    if (tab) ui.setTab = tab;
    ui.dialog = { kind: 'settings', back: back ?? null, drop: false, tab: ui.setTab ?? 'presets', src: source(), msg: null, res: null, edit: null, editName: '', editErr: null, raw: {}, errs: {}, cacheSt: null, used: null };
    ui.focusFid = `settings-tab-${ui.dialog.tab}`;
    render();
    if (ui.dialog.tab === 'storage') void loadStorage(ui.dialog);
  }

  // Кеш и «Занято проектами» читаются при входе в раздел (§51.16.4); окно могло закрыться — тогда результат не нужен.
  async function readCache(d) {
    const c = cache();
    if (!c) { d.cacheSt = null; return; }
    try { d.cacheSt = await c.status(); } catch { d.cacheSt = null; }
  }
  async function loadUsed(d) {
    if (!projectsSize || !ui.cloud.connected || ui.cloud.expired) { d.used = null; return; }
    d.used = { phase: 'run' }; render();
    const r = await projectsSize();
    if (dlg() !== d) return;
    d.used = r.ok ? { phase: 'ok', ...r } : { phase: 'bad', message: r.message };
    render();
  }
  async function loadStorage(d) {
    await readCache(d);
    if (dlg() !== d) return;
    render();
    await loadUsed(d);
  }

  // Запись настроек и пресетов; «не получилось» — полоса в окне, значения живут в памяти страницы (§48.4).
  const saveSettings = () => { ui.setStoreFail = !writeSettings(storage, ui.settings); };
  function commitList(list) {
    ui.presets = list;
    const ok = writePresets(storage, list);
    ui.presetErr = ok ? null : 'Браузер не даёт сохранить пресет. Он пока живёт только в этом окне';
  }
  const nameOf = (id) => ui.presets.find((x) => x.id === id)?.name ?? '';
  const rowFid = (id, k) => `set-${k}-${id}`;

  /* ---------- действия ---------- */
  function applyField(d, key, raw) {
    const r = checkField(ui.settings, key, raw);
    d.raw[key] = typeof raw === 'string' ? raw : String(raw);
    if (!r.ok) { d.errs[key] = r.message; return render(); }
    delete d.errs[key]; delete d.raw[key];
    d.msg = null;
    ui.settings = setSetting(ui.settings, key, r.value).settings;
    saveSettings();
    if (key === 'autoSaveMin') onAutoChange();
    render();
  }

  function act(name, data = {}) {
    const d = dlg();
    if (!d) return false;
    const ro = readOnly();
    const id = data.v;
    switch (name) {
      case 'settings-tab': ui.setTab = data.v; d.tab = data.v; d.edit = null; d.msg = null; d.res = null; ui.focusFid = `settings-tab-${data.v}`; render(); if (data.v === 'storage') void loadStorage(d); return true;
      case 'set-size': {
        if (!view || !SIZES.includes(data.v)) return true;
        const saved = view.set(data.v);
        say(d, saved ? null : 'warn', saved ? null : 'Браузер не даёт сохранить размер. Он действует только до перезагрузки');
        ui.focusFid = `set-size-${data.v}`; render(); return true;
      }
      case 'cache-clear': void clearCache(d); return true;
      case 'queue-send': void sendNow().then(() => { if (dlg() === d) render(); }); return true;
      case 'cache-cap': void setCap(d, Number(data.v)); return true;
      case 'cache-used-retry': void loadUsed(d); return true;
      case 'cloud-go': { const el = document.getElementById('yd-token'); const v = el?.value ?? ''; if (el) el.value = ''; if (ui.cloud.phase !== 'check') void cloud.connect(v).then(() => { if (!ui.cloud.connected || ui.cloud.expired) return; onConnected(); if (ui.dialog === d && d.back) { ui.dialog = d.back; ui.banner = { kind: 'ok', text: 'Яндекс.Диск подключён' }; render(); } }); return true; }
      case 'cloud-check': void cloud.refresh(); return true;
      case 'cloud-browse': ui.dialog = null; render(); openYd(); return true;
      case 'cloud-drop': d.drop = true; ui.focusFid = 'cloud-drop-no'; render(); return true;
      case 'cloud-drop-no': d.drop = false; ui.focusFid = 'cloud-drop'; render(); return true;
      case 'cloud-drop-ok': d.drop = false; void cloud.disconnect(); return true;
      case 'set-flag': {
        const r = setSetting(ui.settings, 'keepExpWb', !ui.settings.keepExpWb);
        ui.settings = r.settings; saveSettings(); d.msg = null; render(); return true;
      }
      case 'set-helpask': {
        const r = setSetting(ui.settings, 'helpAsk', !ui.settings.helpAsk);
        ui.settings = r.settings; saveSettings(); d.msg = null; render(); return true;
      }
      case 'set-autosave': {
        if (ro) return true;
        const r = setSetting(ui.settings, 'autoSave', !ui.settings.autoSave);
        ui.settings = r.settings; saveSettings(); d.msg = null; onAutoChange(); render(); return true;
      }
      case 'set-reset': {
        const sec = data.v; if (isDefaultSection(ui.settings, sec)) return true;
        d.undo = { settings: ui.settings };
        ui.settings = resetSection(ui.settings, sec); d.raw = {}; d.errs = {}; saveSettings(); if (sec === 'autosave') onAutoChange();
        say(d, 'ok', 'Значения возвращены', { act: 'set-reset-undo', label: 'Отменить' }); render(); return true;
      }
      case 'set-reset-undo': if (d.undo) { ui.settings = d.undo.settings; d.undo = null; d.raw = {}; d.errs = {}; saveSettings(); onAutoChange(); say(d, 'info', 'Прежние значения возвращены'); render(); } return true;
      case 'set-up': case 'set-down': {
        if (ro) return true;
        const r = movePreset(ui.presets, id, name === 'set-up' ? -1 : 1);
        if (!r.ok) return true;
        commitList(r.list); say(d, null, ''); ui.focusFid = rowFid(id, name === 'set-up' ? 'up' : 'down');
        if (name === 'set-up' && r.list[0].id === id) ui.focusFid = rowFid(id, 'down');
        if (name === 'set-down' && r.list.at(-1).id === id) ui.focusFid = rowFid(id, 'up');
        render(); return true;
      }
      case 'set-rename': if (!ro) { d.edit = id; d.editName = nameOf(id); d.editErr = null; d.msg = null; ui.focusFid = 'set-name'; render(); } return true;
      case 'set-rename-cancel': d.edit = null; ui.focusFid = rowFid(id ?? d.lastEdit, 'rename'); render(); return true;
      case 'set-rename-ok': {
        const edit = d.edit; if (!edit) return true;
        const r = renamePreset(ui.presets, edit, d.editName);
        if (!r.ok) { d.editErr = r.message; ui.focusFid = 'set-name'; render(); return true; }
        commitList(r.list); d.edit = null; d.editErr = null; say(d, 'ok', `Пресет «${r.item.name}» переименован`); ui.focusFid = rowFid(edit, 'rename'); render(); return true;
      }
      case 'set-replace': {
        if (ro) return true;
        const vals = d.src ? valuesOf(d.src.photo) : null;
        if (!vals) { d.src = null; render(); return true; }
        const r = replacePreset(ui.presets, id, vals);
        if (!r.ok) { say(d, 'warn', r.message); render(); return true; }
        commitList(r.list); d.undo = { before: r.before };
        say(d, 'ok', `Пресет «${r.item.name}» заменён значениями фото`, { act: 'set-unreplace', label: 'Вернуть' }); render(); return true;
      }
      case 'set-unreplace': {
        const u = d.undo?.before; d.undo = null; if (!u) return true;
        const r = unreplacePreset(ui.presets, u);
        if (!r.ok) say(d, 'warn', r.message); else { commitList(r.list); say(d, 'info', `Пресет «${u.name}» возвращён к прежним значениям`); }
        render(); return true;
      }
      case 'set-del': {
        if (ro) return true;
        const r = removePreset(ui.presets, id); if (!r.ok) return true;
        commitList(r.list); d.undo = { item: r.item, index: r.index }; d.edit = null;
        say(d, 'ok', `Пресет «${r.item.name}» удалён`, { act: 'set-restore', label: 'Вернуть' });
        ui.focusFid = ui.presets.length ? 'set-export' : 'set-import'; render(); return true;
      }
      case 'set-restore': {
        const u = d.undo; d.undo = null; if (!u?.item) return true;
        const r = restorePreset(ui.presets, u.item, u.index);
        if (!r.ok) say(d, 'warn', r.message); else { commitList(r.list); say(d, 'info', `Пресет «${u.item.name}» возвращён`); }
        render(); return true;
      }
      case 'set-export': {
        if (!ui.presets.length) return true;
        const url = URL.createObjectURL(new Blob([exportPresets(ui.presets)], { type: 'application/json' }));
        const a = document.createElement('a'); a.href = url; a.download = FILE_NAME; a.click();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
        say(d, 'info', `Файл ${FILE_NAME} отправлен на скачивание`); d.res = null; render(); return true;
      }
      case 'set-import': {
        if (ro) return true;
        const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json,application/json';
        inp.addEventListener('change', () => void readFile(inp.files?.[0]));
        inp.click(); return true;
      }
      default: return false;
    }
  }

  async function clearCache(d) {
    const c = cache(); if (!c) return;
    let r;
    try { r = await c.clear(); } catch { say(d, 'warn', 'Не удалось очистить кеш'); return render(); }
    await readCache(d);
    if (dlg() !== d) return;
    say(d, r.removed > 0 ? 'ok' : 'info', clearedText(r));
    render();
  }
  async function setCap(d, gb) {
    const c = cache();
    if (!CAPS_GB.includes(gb)) return;
    const saved = writeCapGb(storage, gb);
    if (c) { try { await c.setCap(capBytes(gb)); } catch { /* вытеснение не вышло: потолок всё равно запомнен */ } }
    await readCache(d);
    if (dlg() !== d) return;
    say(d, saved ? null : 'warn', saved ? '' : 'Браузер не даёт запомнить потолок. Он действует, пока открыта вкладка');
    render();
  }

  async function readFile(file) {
    const d = dlg(); if (!d || !file) return;
    d.res = null;
    let r;
    if (file.size > IMPORT_MAX_BYTES) r = { ok: false, message: NOT_FILE };
    else {
      let text = '';
      try { text = await file.text(); } catch { text = ''; }
      r = importPresets(ui.presets, text, newPresetId);
    }
    if (!dlg()) return;
    if (!r.ok) say(d, 'bad', NOT_FILE);
    else { commitList(r.list); d.msg = null; d.res = r.text; }
    render();
  }

  // Ввод в поля: число применяется, как только допустимо; недопустимое остаётся красным (§48.3).
  function input(el) {
    const d = dlg(); if (!d) return false;
    if (el.matches('[data-yd-token]')) { document.getElementById('yd-go')?.setAttribute('aria-disabled', el.value.trim() ? 'false' : 'true'); return true; }
    if (el.matches('[data-set-name]')) { d.editName = el.value; d.editErr = null; return true; }
    if (el.matches('[data-set]')) { applyField(d, el.dataset.set, el.value); return true; }
    return false;
  }
  // Стрелки в числовом поле: шаг вверх и вниз.
  function key(e) {
    const d = dlg(); if (!d) return false;
    if (e.target.matches?.('[data-set-name]')) {
      if (e.key === 'Enter') { e.preventDefault(); act('set-rename-ok'); return true; }
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); const id = d.edit; d.edit = null; ui.focusFid = rowFid(id, 'rename'); render(); return true; }
      return false;
    }
    if (e.target.matches?.('[data-set]') && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      e.preventDefault();
      const k = e.target.dataset.set; const now = Number(String(e.target.value).replace(/\s+/g, ''));
      const base = Number.isFinite(now) ? now : ui.settings[k];
      const step = e.key === 'ArrowUp' ? RANGES[k].step : -RANGES[k].step;
      applyField(d, k, String(base + step)); return true;
    }
    return false;
  }

  /* ---------- разметка ---------- */
  const banner = (kind, text, action) => `<div class="banner ${kind}" role="status">${ic(kind === 'ok' ? 'check' : kind === 'bad' || kind === 'warn' ? 'warn' : 'info')}<span class="t">${esc(text)}</span>${action ? `<button class="btn" data-act="${action.act}" data-fid="set-msg-act">${esc(action.label)}</button>` : ''}</div>`;

  function row(p, i, n, d, ro, canReplace) {
    if (d.edit === p.id) {
      return `<li style="flex-wrap:wrap"><span class="tx"><input class="inp${d.editErr ? ' err' : ''}" id="set-name" value="${esc(d.editName)}" maxlength="${NAME_MAX}" autocomplete="off" data-set-name data-fid="set-name" aria-label="Название пресета"${d.editErr ? ' aria-invalid="true"' : ''} style="width:100%"><span class="hint${d.editErr ? ' err' : ''}"${d.editErr ? ' role="alert"' : ''}>${esc(d.editErr ?? `До ${NAME_MAX} знаков. Enter сохраняет, Esc отменяет`)}</span></span><button class="btn primary" data-act="set-rename-ok" data-fid="set-rename-ok">Сохранить</button><button class="btn" data-act="set-rename-cancel" data-v="${esc(p.id)}" data-fid="set-rename-cancel">Отмена</button></li>`;
    }
    const sm = summary(p.v);
    const off = (c) => (c ? ' aria-disabled="true"' : '');
    const b = (k, act, label, icon, t, c, cls = '') => `<button class="btn ${cls}" data-act="${act}" data-v="${esc(p.id)}" data-fid="${rowFid(p.id, k)}"${icon ? ` aria-label="${esc(label)}"` : ''}${tip(t)}${off(c)}>${icon ? ic(icon) : label}</button>`;
    return `<li><span class="tx"><b>${esc(p.name)}</b><br><span class="hint" style="display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${sm.count} ${plural(sm.count, 'значение', 'значения', 'значений')} · ${esc(sm.text)}</span></span>${b('up', 'set-up', 'Выше', 'up', 'set-up', ro || i === 0, 'icon ghost')}${b('down', 'set-down', 'Ниже', 'chev', 'set-down', ro || i === n - 1, 'icon ghost')}${b('rename', 'set-rename', 'Переименовать', '', 'set-rename', ro)}${b('replace', 'set-replace', 'Заменить значениями фото', '', 'set-replace', ro || !canReplace)}${b('del', 'set-del', `Удалить пресет «${p.name}»`, 'trash', 'preset-del', ro, 'danger icon')}</li>`;
  }

  function presetsTab(d) {
    const ro = readOnly(); const list = ui.presets;
    const vals = d.src ? valuesOf(d.src.photo) : null;
    const canReplace = !!vals;
    const srcLine = ro ? 'Книга только для чтения: пресеты не меняются'
      : canReplace ? `Источник для «Заменить значениями фото»: ${d.src.label}`
        : 'Выберите в книге фото с правками цвета, чтобы заменить им пресет';
    const rows = list.length
      ? `<ul class="list">${list.map((p, i) => row(p, i, list.length, d, ro, canReplace)).join('')}</ul>`
      : `<div class="banner info">${ic('info')}<span class="t">Своих пресетов пока нет. Настройте цвет у фото и сохраните его в блоке «Цвет»: «Стиль» → «Сохранить как пресет…»</span></div>`;
    return `<span class="hint">${esc(srcLine)}</span><div class="field"><span class="lbl">Мои пресеты · ${list.length} из ${PRESETS_MAX}</span></div>${rows}
      <div class="row" style="flex-wrap:wrap"><button class="btn" data-act="set-export" data-fid="set-export"${tip('set-export')}${list.length ? '' : ' aria-disabled="true"'}>${ic('download')}Сохранить в файл</button><button class="btn" data-act="set-import" data-fid="set-import"${tip('set-import')}${ro ? ' aria-disabled="true"' : ''}>${ic('folder')}Загрузить из файла</button></div>
      ${d.res ? `<span class="hint" role="status">${esc(d.res)}</span>` : ''}
      <label class="check"${tip('set-keep')}><input type="checkbox" data-act="set-flag" data-fid="set-flag"${ui.settings.keepExpWb ? ' checked' : ''}>При применении пресета не менять экспозицию и баланс белого</label>
      <span class="hint">Экспозиция, температура и оттенок остаются как были: они зависят от конкретного кадра. Готовых стилей это не касается</span>`;
  }

  function num(d, k) {
    const [label, hint] = NUM[k]; const err = d.errs[k];
    const val = d.raw[k] ?? String(ui.settings[k]);
    return `<div class="field"><label for="set-${k}">${esc(label)}</label><div class="row"><input class="inp${err ? ' err' : ''}" id="set-${k}" inputmode="numeric" autocomplete="off" value="${esc(val)}" style="width:88px" data-set="${k}" data-fid="set-${k}"${err ? ' aria-invalid="true"' : ''} aria-describedby="set-${k}-h"><span class="hint">${esc(hint)}</span></div><span class="hint${err ? ' err' : ''}" id="set-${k}-h"${err ? ' role="alert"' : ''}>${err ? esc(err) : ''}</span></div>`;
  }

  function checkTab(d) {
    const head = (t, k) => `<div class="field"><span class="lbl" style="font-size:var(--fs-sm);color:var(--text)"${tip(k)}>${t}</span></div>`;
    return `${head('Темно для печати', 'set-dark')}${num(d, 'darkY')}${num(d, 'darkShare')}${head('Качество фото, dpi', 'set-dpi')}${num(d, 'dpiGood')}${num(d, 'dpiMedium')}${num(d, 'dpiBlurry')}
      <span class="hint">Стандартные значения подобраны для печати Фабрики. Меняйте после пробной печати: проверка книги будет считаться по вашим числам. В файл книги числа не пишутся: на другом компьютере предупреждения могут отличаться</span>
      <div class="row"><button class="btn" data-act="set-reset" data-v="check" data-fid="set-reset"${tip('set-reset')}${isDefaultSection(ui.settings, 'check') && !Object.keys(d.errs).length ? ' aria-disabled="true"' : ''}>Вернуть по умолчанию</button></div>`;
  }

  // Раздел «Вид» (§60.6): размер интерфейса. «Крупный» и «ТВ» на ширине до 1040 не применяются; без поддержки zoom действует «Авто».
  function viewTab() {
    const cur = view ? view.size() : 'auto', inf = view ? view.info() : { k: 1, zoom: true };
    const k = String(inf.k).replace('.', ',');
    const now = !inf.zoom ? 'Этот браузер не умеет масштабировать интерфейс: размер остаётся обычным'
      : inf.k > 1 ? `Сейчас интерфейс увеличен в ${k} раза от обычного` : cur !== 'auto' && !inf.wide ? 'Окно уже 1040 px: размер «Крупный» и «ТВ» здесь не применяется' : 'Сейчас обычный размер';
    return `<div class="field"><span class="lbl" style="font-size:var(--fs-sm);color:var(--text)"${tip('set-size')}>Размер интерфейса</span></div>
      ${seg('set-size', cur, [['auto', SIZE_LABEL.auto], ['large', SIZE_LABEL.large], ['tv', SIZE_LABEL.tv]], 'Размер интерфейса', { stretch: true })}
      <span class="hint">«Авто» растит интерфейс на больших мониторах и 4K. «Крупный» — ещё на четверть. «ТВ» — в полтора раза, крупные кнопки и толстая рамка фокуса. Подключили телевизор? Выберите «ТВ»</span>
      <span class="hint" role="status">${esc(now)}</span>`;
  }

  // Блок «Автосохранение» (§55.1): переключатель и число минут; кеш браузера от него не зависит.
  function autoBlock(d) {
    const ro = readOnly(); const on = ui.settings.autoSave; const err = d.errs.autoSaveMin;
    const val = d.raw.autoSaveMin ?? String(ui.settings.autoSaveMin);
    const off = ro ? ' aria-disabled="true"' : '';
    const hint = ro ? 'Книга открыта только для чтения: сохранять нечего' : 'Проект записывается туда, где он лежит: в папку или в Яндекс.Диск. Кеш браузера пишется всегда, поэтому правки не пропадут, даже если закрыть вкладку';
    const dis = ro || !on;
    return `<div class="field"><span class="lbl" style="font-size:var(--fs-sm);color:var(--text)"${tip('set-autosave')}>Автосохранение</span></div>
      <label class="check"${off}><input type="checkbox" data-act="set-autosave" data-fid="set-autosave"${on && !ro ? ' checked' : ''}${ro ? ' disabled' : ''}>Сохранять проект автоматически</label>
      <div class="field"><label for="set-autoSaveMin">Каждые, минут</label><div class="row"><input class="inp${err ? ' err' : ''}" id="set-autoSaveMin" inputmode="numeric" autocomplete="off" value="${esc(val)}" style="width:88px" data-set="autoSaveMin" data-fid="set-autoSaveMin"${dis ? ' disabled' : ''}${err ? ' aria-invalid="true"' : ''} aria-describedby="set-autoSaveMin-h"><span class="hint">от 1 до 60 · по умолчанию 2</span></div><span class="hint${err ? ' err' : ''}" id="set-autoSaveMin-h"${err ? ' role="alert"' : ''}>${err ? esc(err) : ''}</span></div>
      <span class="hint">${esc(hint)}</span>
      <div class="row"><button class="btn" data-act="set-reset" data-v="autosave" data-fid="set-reset"${tip('set-reset')}${ro || (isDefaultSection(ui.settings, 'autosave') && !Object.keys(d.errs).length) ? ' aria-disabled="true"' : ''}>Вернуть по умолчанию</button></div>
      <hr style="border:0;border-top:1px solid var(--line);width:100%">`;
  }

  // Раздел «Хранилища» (§51.13.3): автосохранение и подключение Яндекс.Диска токеном.
  const storageTab = (d) => autoBlock(d) + storageConn(d);
  function storageConn(d) {
    const c = ui.cloud;
    const row = (title, sub, extra = '') => `<div class="storrow">${ic('cloud')}<div class="tx"><b>${esc(title)}</b><small>${esc(sub)}</small></div>${extra}</div>`;
    if (c.phase === 'check') return `<div class="bar"><i style="width:100%;opacity:.4"></i></div><p style="margin:0" role="status">Проверяю токен…</p>`;
    const fail = c.storeFail ? banner('warn', 'Браузер не даёт сохранить токен. Подключение пропадёт после закрытия вкладки') : '';
    if (c.connected && !c.expired) {
      if (d.drop) return `${banner('warn', 'Токен будет стёрт из этого браузера. Проекты в Яндекс.Диске останутся, но открыть их отсюда будет нельзя, пока вы не подключитесь снова')}<span class="hint">Сам токен мы отозвать не можем: его отзывают на id.yandex.ru → «Доступ к данным»</span><div class="row"><button class="btn" data-act="cloud-drop-no" data-fid="cloud-drop-no">Отмена</button><button class="btn danger" data-act="cloud-drop-ok" data-fid="cloud-drop-ok">Отключить</button></div>`;
      const u = d.used;
      const usedText = !u ? '—' : u.phase === 'run' ? 'Считаю…' : u.phase === 'ok' ? usedLine(u) : '—';
      const kv = [['Владелец', c.user || '—'], ['Свободно', c.total ? freeLine(c.total, c.used) : '—'], ['Папка', 'app:/ (папка приложения)'], ['Занято проектами', usedText], ['Кеш фото на этом компьютере', cacheText(d)], ['Не отправлено', outbox ? outbox.summary() : 'Всё отправлено']];
      const bad = u?.phase === 'bad' ? banner('warn', u.message, { act: 'cache-used-retry', label: 'Повторить' }) : '';
      return `${fail}${c.err ? banner('warn', c.err) : ''}${c.note ? banner('ok', c.note) : ''}${bad}${queueBanner()}${overBanner(d)}${row('Яндекс.Диск', 'Подключено · папка приложения', '<span class="badge ok txt">Подключено</span>')}<dl class="kv">${kv.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>${queueList()}${capField()}
        <div class="row" style="flex-wrap:wrap">${clearBtn(d)}<button class="btn" data-act="cloud-browse" data-fid="cloud-browse">Проекты в Яндекс.Диске…</button><button class="btn" data-act="cloud-check" data-fid="cloud-check">Проверить связь</button><button class="btn danger" data-act="cloud-drop" data-fid="cloud-drop">Отключить</button></div>`;
    }
    const head = c.expired ? banner('bad', `${c.err || 'Нужно войти в Яндекс.Диск снова'}${outbox?.count() ? '. Правки ждут в очереди и не потеряются' : ''}`) : (c.err ? banner('bad', c.err) : '');
    const left = d.cacheSt?.count ? `<dl class="kv"><dt>Кеш фото на этом компьютере</dt><dd>${esc(cacheText(d))}</dd></dl><div class="row">${clearBtn(d)}</div>` : '';   // Диск отключён, кеш остался (§51.16.1, п. 9)
    return `${fail}${head}${queueList()}${row(c.expired ? 'Яндекс.Диск: вход истёк' : 'Яндекс.Диск не подключён', 'Доступ только к папке приложения. Остальной диск мы не видим')}
      <ol class="hint" style="margin:0;padding-left:var(--s5);display:flex;flex-direction:column;gap:var(--s1)"><li>Откройте oauth.yandex.ru и создайте приложение с правом «Доступ к папке приложения»</li><li>Получите для него токен</li><li>Вставьте токен сюда: вы вводите его сами, мы его не показываем</li></ol>
      <div class="field"><label for="yd-token">Токен</label><div class="row"><input class="inp${c.err ? ' err' : ''}" id="yd-token" type="password" autocomplete="off" spellcheck="false" placeholder="Вставьте токен" data-yd-token data-fid="yd-token" style="flex:1"><button class="btn primary" id="yd-go" data-act="cloud-go" data-fid="cloud-go" aria-disabled="true">Подключить</button></div></div>${left}`;
  }

  // Очередь отправки (§51.17.1): баннер и список проектов; «Отправить сейчас» — у открытого проекта, у остальных подсказка.
  const queueBanner = () => {
    const n = outbox?.count() ?? 0;
    return n ? banner('warn', `Не отправлено: ${outbox.summary()}. ${n === 1 ? 'Он лежит в этом браузере и уйдёт' : 'Они лежат в этом браузере и уйдут'}, когда появится связь`) : '';
  };
  const queueList = () => {
    const rows = outbox?.rows() ?? [];
    if (!rows.length) return '';
    const open = openId();
    return `<ul class="list" style="gap:var(--s2)">${rows.map((r) => `<li class="storrow">${ic('book')}<div class="tx"><b>${esc(r.title)}</b><small>${esc(r.text)}${r.id === open ? ' · открыт сейчас' : ''}</small></div><span class="badge warn txt">Не отправлено</span>${r.id === open ? `<button class="btn" data-act="queue-send" data-fid="queue-send"${tip('yd-send')}>Отправить сейчас</button>` : '<span class="hint">Откройте проект, чтобы отправить</span>'}</li>`).join('')}</ul>`;
  };

  // Кеш фото: «1,2 из 3 ГБ»; браузер кеш не даёт — так и пишем.
  const cacheText = (d) => (!cache() ? 'недоступен в этом браузере' : d.cacheSt ? cacheLine(d.cacheSt.total, d.cacheSt.cap) : '—');
  const overBanner = (d) => (d.cacheSt?.over ? banner('warn', `Открытая книга занимает ${bytesText(d.cacheSt.kept)}, это больше потолка в ${bytesText(d.cacheSt.cap)}. Её фото остаются в кеше, остальное вытеснено`) : '');
  const capField = () => (cache() ? `<div class="field"><span class="lbl">Потолок кеша</span>${seg('cache-cap', String(readCapGb(storage)), CAPS_GB.map((g) => [String(g), `${g} ГБ`, 'cache-cap']), 'Потолок кеша')}</div>` : '');
  const clearBtn = (d) => (cache() ? `<button class="btn" data-act="cache-clear" data-fid="cache-clear"${tip('cache-clear')}>Очистить кеш</button>` : '');

  // «О приложении» (§54.8): клавиши (на телефоне без них), обучение заново, версия и «Что нового».
  function aboutTab() {
    const keys = narrow() ? '' : `<div class="field"><span class="lbl">Горячие клавиши</span></div><div class="keys" style="max-height:340px;overflow:auto;padding-right:var(--s2)">${keysBodyHtml()}</div>`;
    const tour = `<div class="storrow">${ic('q')}<div class="tx"><b>Обучение</b><small>Короткий показ: где что лежит. Книга при этом не меняется</small></div><button class="btn" data-act="tour-start" data-fid="tour-start"${tourOff() ? ' aria-disabled="true"' : ''}${tip('tour')}>Показать заново</button></div>`;
    const ver = `<div class="storrow">${ic('info')}<div class="tx"><b>Версия ${esc(CURRENT)}</b><small>Что изменилось в каждой версии</small></div><button class="btn" data-act="news-open" data-fid="news-open"${tip('version')}>Что нового</button></div>`;
    const help = `<div class="storrow">${ic('book')}<div class="tx"><b>Инструкция</b><small>Все возможности с картинками. Откроется в новой вкладке</small></div><button class="btn" data-act="help-open" data-fid="help-open"${tip('help')}>Открыть</button></div>`;
    const ask = `<div class="storrow">${ic('q')}<div class="tx"><b>Спрашивать перед переходом к инструкции</b><small>Когда нажимаете «?» у окна. Если выключить, инструкция откроется сразу</small></div><label class="check"><input type="checkbox" data-act="set-helpask" data-fid="set-helpask" aria-label="Спрашивать перед переходом к инструкции"${ui.settings.helpAsk ? ' checked' : ''}></label></div>`;
    return `${keys}${help}${ask}${tour}${ver}`;
  }

  function html() {
    const d = dlg(); if (!d) return '';
    const fail = ui.setStoreFail || ui.presetErr;
    const body = `${seg('settings-tab', d.tab, [['presets', 'Пресеты цвета'], ['check', 'Проверка книги'], ['view', 'Вид'], ['storage', 'Хранилища'], ['about', 'О приложении']], 'Раздел настроек', { stretch: true })}
      ${fail ? banner('bad', STORE_FAIL) : ''}${d.msg ? banner(d.msg.kind, d.msg.text, d.msg.action) : ''}
      ${d.tab === 'check' ? checkTab(d) : d.tab === 'view' ? viewTab() : d.tab === 'storage' ? storageTab(d) : d.tab === 'about' ? aboutTab() : presetsTab(d)}`;
    return shell('Настройки', body, '<button class="btn primary" data-act="dlg-cancel" data-fid="dlg-ok" data-primary>Готово</button>', true);
  }

  return { open, act, input, key, html };
}
