// Окно «Сохранить…» (ЛОГИКА §51.12): выбор пресета, быстрые пункты у стрелки и сценарий «Копия проекта».
// Печать, экран и «Поделиться» живут в своих окнах (printdlg, exportdlg, main); здесь только вход в них.
// Решения — core/savepreset.js; запись копии — второй экземпляр дома (ui/home.js), дом проекта не затрагивается.

import { esc, ic, tip, tipText } from './html.js';
import { PRESETS, DEFAULT_PRESET, presetTitle, copyName, copyDecision, copyScope, copyOutcome, copyFolderOf, DRIVE_TIP } from '../core/savepreset.js';
import { bookFileName, mbText } from '../core/package.js';

const msgOf = (kind, text) => `<div class="banner ${kind}">${ic(kind === 'ok' ? 'check' : kind === 'info' ? 'info' : 'warn')}<span class="t">${esc(text)}</span></div>`;
const cancel = (t = 'Отмена') => `<button class="btn" data-act="dlg-cancel" data-fid="dlg-cancel2">${t}</button>`;

// deps: ui, store, lib, metaOf, render, shell(title, body, foot, wide, close), copyHome (createHome),
//       homeInfo() → { has, name }, homeDir() → дескриптор папки дома | null, canDir(), isNarrow(), openers { print, screen(scope), share, move, snap }
export function createSaveUi({ ui, store, lib, metaOf, render, shell, copyHome, homeInfo, homeDir, canDir, isNarrow, openers, blocked = () => '', snapState = () => ({ dead: true, why: '' }) }) {
  const dlg = (kind) => (ui.dialog?.kind === kind ? ui.dialog : null);
  const project = () => store.get().project;
  const ids = () => ui.photos.map((p) => p.id);
  const homeNote = () => {
    const i = homeInfo();
    return i.has ? `Проект остаётся ${i.kind === 'yandex' ? 'в Яндекс.Диске' : 'в папке'} «${i.name}»: сохранение здесь его не переносит` : 'Проект остаётся в браузере: сохранение здесь его не переносит';
  };
  // Как называется перенос для этого проекта (§51.18.1, п. 2): у проекта в браузере — «Где хранить проект…».
  const moveLabel = () => { const i = homeInfo(); return i.has ? (i.kind === 'yandex' ? 'Скачать на диск…' : 'Перенести в Яндекс.Диск…') : 'Где хранить проект…'; };

  /* ---------- окно: шаг 1, пресет ---------- */
  const tile = (p, sel) => `<button class="btn choice" data-act="sv-pick" data-v="${p.id}" data-fid="sv-${p.id}" aria-pressed="${sel}" style="flex-direction:column;align-items:flex-start;height:auto;padding:var(--s3)"><span class="t" style="display:flex;gap:var(--s2);align-items:center">${ic(p.icon)}<b>${esc(p.title)}</b></span><span class="hint" style="white-space:normal;text-align:left">${esc(p.sub)}</span></button>`;

  function open() {
    if (ui.first || ui.dialog) return;
    ui.saveMenu = false;
    ui.dialog = { kind: 'save', preset: DEFAULT_PRESET };
    render();
  }

  function pickHtml(d) {
    const cols = isNarrow() ? 1 : 2;
    const body = `<div style="display:grid;grid-template-columns:repeat(${cols},1fr);gap:var(--s2)">${PRESETS.map((p) => tile(p, p.id === d.preset)).join('')}</div>`;
    return shell('Печать и экспорт', body, `<span class="hint" style="margin-right:auto">${esc(homeNote())} <button class="btn ghost" data-act="sv-move" data-fid="sv-move">${homeInfo().has ? 'Перенести проект…' : 'Где хранить проект…'}</button></span>${cancel()}<button class="btn primary" data-act="sv-next" data-fid="dlg-ok" data-primary>Далее</button>`, true);
  }

  function go(preset, extra) {
    ui.saveMenu = false;
    if (preset === 'print') return openers.print();
    if (preset === 'screen') return openers.screen(extra?.scope);
    if (preset === 'share') return openers.share();
    return openCopy();
  }

  /* ---------- «Копия проекта» ---------- */
  function openCopy() {
    if (ui.first) return;
    ui.saveMenu = false;
    ui.dialog = { kind: 'copy', phase: 'form', name: copyName(project().title ?? project().name), err: null, stop: false, i: 0, n: 0, parent: null, sub: null };
    render();
  }

  const scope = () => copyScope(ids(), (id) => lib.has(id), (id) => metaOf(id)?.size);

  function copyForm(d) {
    if (!canDir()) {
      return shell(presetTitle('copy'), msgOf('info', 'Этот браузер не пишет в папки. Для обмена используйте файл проекта'),
        `${cancel('Закрыть')}<button class="btn primary" data-act="share-savefile" data-fid="dlg-ok" data-primary>${ic('save')}Сохранить в файл</button>`, true);
    }
    const sc = scope();
    const miss = sc.miss ? msgOf('warn', `Для ${sc.miss} фото нет файлов. В копию они не войдут`) : '';
    const err = d.err ? msgOf(d.err.kind, d.err.text) : '';
    const body = `${err}${miss}<div class="field"><label for="copy-name">Имя папки</label><input class="inp" id="copy-name" value="${esc(d.name)}" maxlength="80" autocomplete="off" data-copy-name data-fid="copy-name" data-autofocus><small class="hint">Внутри выбранной папки появится подпапка «${esc(copyFolderOf(d.name || copyName(project().title)))}»</small></div><dl class="kv"><dt>Что войдёт</dt><dd>Данные проекта и ${sc.ok} фото (≈ ${esc(mbText(sc.bytes))})</dd></dl>${msgOf('info', DRIVE_TIP)}<p class="hint" style="margin:0">${esc(homeNote())}</p>`;
    return shell(presetTitle('copy'), body, `${cancel()}<button class="btn primary" data-act="cp-go" data-fid="dlg-ok" data-primary>${ic('folder')}Выбрать папку и сохранить</button>`, true);
  }

  function copyAsk(d) {
    return shell('Копия уже есть', `${msgOf('info', `В выбранной папке уже есть копия «${d.sub.name}»`)}<p class="hint" style="margin:0">«Обновить» запишет только разницу: новые фото и изменённую книгу. «Сделать новую» создаст рядом другую подпапку</p>`,
      `${cancel()}<button class="btn" data-act="cp-new" data-fid="cp-new">Сделать новую</button><button class="btn primary" data-act="cp-update" data-fid="dlg-ok" data-primary>Обновить существующую копию</button>`, true);
  }

  function copyRun(d) {
    const pc = d.n ? Math.round((100 * (d.i - 1)) / d.n) : 0;
    return shell('Копирую фото…', `<div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pc}"><i style="width:${pc}%"></i></div><p style="margin:0" role="status">Фото ${d.i} из ${d.n}</p>`,
      `<button class="btn" data-act="cp-stop" data-fid="cp-stop">Остановить</button>`, true, false);
  }

  function copyDone(d) {
    const o = d.result;
    return shell(o.kind === 'bad' || d.stopped ? 'Копия не записана' : 'Копия готова', `${msgOf(o.kind, o.text)}<p class="hint" style="margin:0">${esc(homeNote())}</p>`, `<button class="btn primary" data-act="dlg-cancel" data-fid="dlg-ok" data-primary>Закрыть</button>`, true);
  }

  function html(d) {
    if (d.kind === 'save') return pickHtml(d);
    if (d.phase === 'run') return copyRun(d);
    if (d.phase === 'ask') return copyAsk(d);
    if (d.phase === 'done') return copyDone(d);
    return copyForm(d);
  }

  const nameOf = (d) => (d.name.trim() || copyName(project().title));

  async function cpGo() {
    const d = dlg('copy');
    if (!d || d.phase !== 'form') return;
    let parent;
    try { parent = await window.showDirectoryPicker({ mode: 'readwrite', id: 'fotokniga-copy' }); } catch (e) {
      if (e.name === 'AbortError') return;
      d.err = { kind: 'bad', text: 'Нет доступа к папке' }; return render();
    }
    const name = nameOf(d);
    const folder = copyFolderOf(name);
    let sub = null;
    try { sub = await parent.getDirectoryHandle(folder); } catch { sub = null; }
    let isHome = false;
    let pkg = null;
    if (sub) {
      const hd = homeDir();
      try { isHome = !!(hd && await hd.isSameEntry(sub)); } catch { isHome = false; }
      if (!isHome) { const r = await copyHome.attachDir(sub); pkg = r.ok ? { ok: true, book: r.book } : { ok: false }; }
    }
    if (ui.dialog !== d) return;
    const dec = copyDecision({ found: !!sub, isHome, pkg, bookFile: bookFileName(name) });
    d.parent = parent; d.sub = sub; d.err = null;
    if (dec === 'home') { d.err = { kind: 'bad', text: 'Это папка самого проекта, копия в неё не нужна. Выберите другую папку' }; return render(); }
    if (dec === 'ask') { d.phase = 'ask'; return render(); }
    return void write(d, 'create');
  }

  async function write(d, mode) {
    d.phase = 'run'; d.stop = false; d.i = 1; d.n = Math.max(1, scope().ok);
    render();
    const name = nameOf(d);
    const opts = { onProgress: (i, n) => { d.i = i; d.n = n; render(); }, stopped: () => d.stop };
    let r;
    try {
      r = mode === 'update' ? { ...(await copyHome.save(project(), ids(), opts)), folder: d.sub.name } : await copyHome.create(project(), ids(), name, { ...opts, parent: d.parent, remember: false });
    } catch { r = { ok: false, code: 'write' }; }
    if (ui.dialog !== d) return;
    d.phase = 'done'; d.result = copyOutcome(r, mode); d.stopped = r.code === 'stopped';
    render();
  }

  // Действия; true — обработано.
  function act(name, d) {
    switch (name) {
      case 'save-open': open(); return true;
      case 'save-menu': ui.saveMenu = ui.saveMenu === 'save' ? false : 'save'; render(); return true;
      case 'out-menu': ui.saveMenu = ui.saveMenu === 'out' ? false : 'out'; render(); return true;
      case 'sm-snap': ui.saveMenu = false; if (!snapState().dead) openers.snap(); else render(); return true;
      case 'sm-screen-all': if (!ui.dialog) go('screen'); else ui.saveMenu = false; return true;
      case 'sv-pick': if (dlg('save')) { dlg('save').preset = d.v; render(); } return true;
      case 'sv-next': if (dlg('save')) go(dlg('save').preset); return true;
      case 'sm-print': if (!ui.dialog) go('print'); else ui.saveMenu = false; return true;
      case 'sm-screen': if (!ui.dialog) go('screen', { scope: 'one' }); else ui.saveMenu = false; return true;
      case 'sm-share': if (!ui.dialog) go('share'); else ui.saveMenu = false; return true;
      case 'sm-copy': if (!ui.dialog) openCopy(); else ui.saveMenu = false; return true;
      case 'sv-move': ui.dialog = null; openers.move(); return true;
      case 'sm-move': if (!ui.dialog) openers.move(); else ui.saveMenu = false; return true;
      case 'cp-go': void cpGo(); return true;
      case 'cp-new': if (dlg('copy')) void write(dlg('copy'), 'create'); return true;
      case 'cp-update': if (dlg('copy')) void write(dlg('copy'), 'update'); return true;
      case 'cp-stop': if (dlg('copy')) dlg('copy').stop = true; return true;
      default: return false;
    }
  }

  const input = (el) => { if (el.matches('[data-copy-name]') && dlg('copy')) { dlg('copy').name = el.value; return true; } return false; };

  // Меню у стрелок (§54.7): «Сохранить» — про проект, «Печать и экспорт» — результат наружу.
  const mItem = (a, icon, t, sub, off = '') => `<div class="dd-o" role="menuitem" tabindex="0" data-act="${a}" data-fid="${a}"${off ? ` aria-disabled="true" data-tip="${esc(off)}"` : ''}>${ic(icon)}<span class="v">${t}<small>${sub}</small></span></div>`;
  function saveMenuHtml() {
    const sn = snapState();
    return `<div class="menu-pop hub-menu" role="menu" style="top:calc(100% + 4px);right:0">${mItem('sm-snap', 'plus', 'Создать снимок…', 'Запомнить макет, чтобы потом к нему вернуться', sn.dead ? sn.why : '')}${mItem('sm-copy', 'folder', 'Копия проекта…', 'Проект и все фото одной папкой')}<div class="dd-sep"></div>${mItem('sm-move', homeInfo().has && homeInfo().kind === 'yandex' ? 'folder' : 'cloud', moveLabel(), homeInfo().has ? 'Проект переедет, прежняя копия останется' : 'Сейчас только в браузере')}</div>`;
  }
  function outMenuHtml() {
    return `<div class="menu-pop hub-menu" role="menu" style="top:calc(100% + 4px);right:0">${mItem('sm-print', 'print', 'Для печати…', 'JPG 300 dpi, проверки, паспорт')}${mItem('sm-screen-all', 'image', 'Для экрана…', 'JPG, PNG, PDF, WebP')}${mItem('sm-screen', 'image', 'Этот разворот…', 'Один разворот файлом')}${mItem('sm-share', 'share', 'Поделиться…', 'Пакет книги или ссылка на макет')}</div>`;
  }
  const menuHtml = outMenuHtml;
  // Кнопка «Сохранить» со стрелкой: быстрая запись (Ctrl+S) и меню о проекте. quick — подсказка, называющая дом.
  function saveSplitHtml(quick, dot = false) {
    return `<span class="save-split" style="position:relative;display:inline-flex;flex-shrink:0"><span class="split"><button class="btn${dot ? ' has-dot' : ''}" data-act="save-file" data-fid="save-file" data-tour="save"${dot ? ' aria-label="Сохранить, есть несохранённые изменения"' : ''}${tip(quick)}>${ic('save')}Сохранить${dot ? '<span class="udot" aria-hidden="true"></span>' : ''}</button><button class="btn" data-act="save-menu" data-fid="save-menu" aria-haspopup="menu" aria-expanded="${ui.saveMenu === 'save'}" aria-label="${esc(tipText('save-more'))}"${tip('save-more')}>${ic('chev')}</button></span>${ui.saveMenu === 'save' ? saveMenuHtml() : ''}</span>`;
  }
  // Кнопка «Печать и экспорт» со стрелкой.
  function splitHtml() {
    return `<span class="save-split" style="position:relative;display:inline-flex;flex-shrink:0"><span class="split"><button class="btn primary" data-act="save-open" data-fid="save-open" data-tour="print"${blocked() ? ` aria-disabled="true" data-tip="${esc(blocked())}"` : tip('save-as')}>${ic('print')}Печать и экспорт</button><button class="btn primary" data-act="out-menu" data-fid="out-menu" aria-haspopup="menu" aria-expanded="${ui.saveMenu === 'out'}" aria-label="${esc(tipText('save-as-more'))}"${tip('save-as-more')}>${ic('chev')}</button></span>${ui.saveMenu === 'out' ? outMenuHtml() : ''}</span>`;
  }

  return { open, openCopy, html, act, input, splitHtml, saveSplitHtml, menuHtml };
}
