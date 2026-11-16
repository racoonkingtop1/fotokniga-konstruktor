// Окно «Настройки» (ЛОГИКА §48): пресеты цвета и пороги проверок. Значения человека и компьютера, в книгу не пишутся.
// Решения — core/settings.js и core/presets.js; здесь состояние окна, шаги и разметка.

import { esc, ic, tip, seg, plural } from './html.js';
import { setField as setSetting, checkField, resetSection, isDefaultSection, writeSettings, RANGES } from '../core/settings.js';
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
export function createSettings({ ui, storage, render, shell, readOnly, source, valuesOf, summary }) {
  const dlg = () => (ui.dialog?.kind === 'settings' ? ui.dialog : null);
  const say = (d, kind, text, action = null) => { d.msg = text ? { kind, text, action } : null; };

  function open() {
    ui.dialog = { kind: 'settings', tab: ui.setTab ?? 'presets', src: source(), msg: null, res: null, edit: null, editName: '', editErr: null, raw: {}, errs: {} };
    ui.focusFid = `settings-tab-${ui.dialog.tab}`;
    render();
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
    render();
  }

  function act(name, data = {}) {
    const d = dlg();
    if (!d) return false;
    const ro = readOnly();
    const id = data.v;
    switch (name) {
      case 'settings-tab': ui.setTab = data.v; d.tab = data.v; d.edit = null; d.msg = null; d.res = null; ui.focusFid = `settings-tab-${data.v}`; render(); return true;
      case 'set-flag': {
        const r = setSetting(ui.settings, 'keepExpWb', !ui.settings.keepExpWb);
        ui.settings = r.settings; saveSettings(); d.msg = null; render(); return true;
      }
      case 'set-reset': {
        const sec = data.v; if (isDefaultSection(ui.settings, sec)) return true;
        d.undo = { settings: ui.settings };
        ui.settings = resetSection(ui.settings, sec); d.raw = {}; d.errs = {}; saveSettings();
        say(d, 'ok', 'Значения возвращены', { act: 'set-reset-undo', label: 'Отменить' }); render(); return true;
      }
      case 'set-reset-undo': if (d.undo) { ui.settings = d.undo.settings; d.undo = null; d.raw = {}; d.errs = {}; saveSettings(); say(d, 'info', 'Прежние значения возвращены'); render(); } return true;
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

  function html() {
    const d = dlg(); if (!d) return '';
    const fail = ui.setStoreFail || ui.presetErr;
    const body = `${seg('settings-tab', d.tab, [['presets', 'Пресеты цвета'], ['check', 'Проверка книги']], 'Раздел настроек', { stretch: true })}
      ${fail ? banner('bad', STORE_FAIL) : ''}${d.msg ? banner(d.msg.kind, d.msg.text, d.msg.action) : ''}
      ${d.tab === 'check' ? checkTab(d) : presetsTab(d)}`;
    return shell('Настройки', body, '<button class="btn primary" data-act="dlg-cancel" data-fid="dlg-ok" data-primary>Готово</button>', true);
  }

  return { open, act, input, key, html };
}
