// Окно «Из Яндекс.Диска» (ЛОГИКА §51.17.2): проекты папки приложения — открыть, переименовать, удалить, создать из текущей книги.
// Решения — core/ydbrowse.js; здесь состояние окна, реестр этого браузера и разметка.

import { esc, ic, tip } from './html.js';
import { listProjects, renameProject, deleteProject, itemMeta, listError } from '../core/ydbrowse.js';
import { whenText } from '../core/savefile.js';
import { bytesText, yhomeKey } from '../core/storages.js';

const APP_FOLDER = 'Конструктор фотокниг';

// deps: ui, idb, cloud { connected(), ready(), client(), expire(), openStorage(back) }, render, shell(title, body, foot, wide, close),
//       say(kind, text), openProject(folder) — открыть проект из облака (ui/projects.js), openId() — номер открытой книги | null,
//       moveOpen(folder, already) — «Скачать на диск» (§51.18.3): открыть проект и показать окно переноса; already — проект уже открыт
//       createFromBook() — «Где хранить проект?» с выбранным Яндекс.Диском, recent() → список «Недавних»
export function createYdBrowse({ ui, idb, cloud, render, shell, say, openProject, moveOpen = async () => {}, openId = () => null, createFromBook = () => {}, recent = async () => [] }) {
  const dlg = () => (ui.dialog?.kind === 'yd' ? ui.dialog : null);
  const word = (n, a, b, c) => { const m10 = n % 10, m100 = n % 100; return m10 === 1 && m100 !== 11 ? a : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? b : c; };

  // Какие папки Диска уже привязаны к проектам этого браузера (запись yhome): такой проект удалить нельзя.
  async function homesOf() {
    const out = new Map();
    for (const r of await recent()) { const h = await idb.getHandle(yhomeKey(r.id)); if (h?.folder) out.set(h.folder, r.id); }
    return out;
  }

  async function load(d) {
    d.phase = 'load'; d.err = null; d.items = []; render();
    const y = cloud.client();
    if (!y) { d.phase = 'off'; return render(); }
    try { d.homes = await homesOf(); } catch { d.homes = new Map(); }
    const r = await listProjects({ y, onProgress: (items) => { if (dlg() === d && d.mode === 'list') { d.items = items; render(); } } });
    if (dlg() !== d) return;
    if (!r.ok) { if (r.code === 'auth') cloud.expire(); d.phase = 'err'; d.err = listError(r.code); return render(); }
    d.items = r.items; d.more = r.more; d.folders = r.folders; d.phase = 'ok'; render();
  }

  async function open() {
    await cloud.ready();
    const d = { kind: 'yd', mode: 'list', phase: cloud.connected() ? 'load' : 'off', items: [], more: false, folders: [], homes: new Map(), err: null, row: null, name: '', busy: false };
    ui.dialog = d; ui.focusFid = 'dlg-ok';
    render();
    if (d.phase === 'load') await load(d);
  }

  const item = (d, folder) => d.items.find((x) => x.folder === folder);
  const isOpen = (it) => it.ok && openId() === it.id;
  const back = (d) => { d.mode = 'list'; d.row = null; d.err = null; d.busy = false; ui.focusFid = 'dlg-ok'; render(); };

  /* ---------- действия ---------- */
  function rename(d, folder) {
    const it = item(d, folder);
    if (!it?.ok || isOpen(it)) return;
    d.mode = 'rename'; d.row = folder; d.name = it.title; d.err = null; ui.focusFid = 'ydb-name'; render();
  }
  async function renameGo(d) {
    if (d.mode !== 'rename' || d.busy) return;
    const it = item(d, d.row);
    const y = cloud.client();
    if (!it || !y) return;
    d.busy = true; d.err = null; render();
    const r = await renameProject({ y, folder: d.row, title: d.name, folders: d.folders });
    if (dlg() !== d) return;
    d.busy = false;
    if (!r.ok) {
      if (r.code === 'auth') cloud.expire();
      d.err = { kind: r.partial ? 'warn' : 'bad', text: r.message };
      if (r.partial) { d.mode = 'list'; d.row = null; say('warn', r.message); void load(d); return; }
      return render();
    }
    await syncRegistry(it.id, r.title, r.folder);
    d.mode = 'list'; d.row = null; ui.focusFid = 'dlg-ok';
    say('ok', `Проект переименован: «${r.title}»${r.moved ? `, папка «${r.folder}»` : ''}`);
    void load(d);
  }
  // Этот браузер знает проект: название и папка в его записях обновляются, иначе при открытии вернулось бы старое название.
  async function syncRegistry(id, title, folder) {
    try {
      const a = await idb.getAutosave(id);
      if (a.ok && a.value) await idb.putAutosave({ ...a.value, title, project: { ...a.value.project, title } });
      const all = await idb.allRecent();
      const rec = (all.ok ? all.value : []).find((x) => x.id === id);
      if (rec) await idb.putRecent({ ...rec, title });
      const h = await idb.getHandle(yhomeKey(id));
      if (h?.folder) await idb.putHandle(yhomeKey(id), { ...h, folder });
    } catch { /* записи браузера не обновились: при следующем сохранении название всё равно придёт из книги */ }
  }

  function del(d, folder) {
    const it = item(d, folder);
    if (!it || (it.ok && isOpen(it))) return;
    d.mode = 'delete'; d.row = folder; d.err = null; d.blocked = d.homes.has(folder); ui.focusFid = d.blocked ? 'dlg-ok' : 'ydb-del-ok'; render();
  }
  async function delGo(d) {
    if (d.mode !== 'delete' || d.busy || d.blocked) return;
    const y = cloud.client();
    if (!y) return;
    const it = item(d, d.row);
    d.busy = true; d.err = null; render();
    const r = await deleteProject({ y, folder: d.row });
    if (dlg() !== d) return;
    d.busy = false;
    if (!r.ok) { if (r.code === 'auth') cloud.expire(); d.err = { kind: 'bad', text: `${r.message}. Проект остался на месте` }; return render(); }
    const name = it?.ok ? it.title : d.row;
    d.mode = 'list'; d.row = null; ui.focusFid = 'dlg-ok';
    say('ok', `Проект «${name}» убран в корзину Яндекс.Диска`);
    void load(d);
  }
  async function downloadGo(d, folder) {
    const it = item(d, folder);
    if (!it?.ok) return;
    ui.dialog = null; render();
    await moveOpen(folder, isOpen(it));
  }
  async function openGo(d, folder) {
    const it = item(d, folder);
    if (!it?.ok || isOpen(it)) return;
    ui.dialog = null; render();
    await openProject(folder);
  }

  function act(name, data = {}) {
    const d = dlg();
    if (!d) return false;
    switch (name) {
      case 'ydb-retry': void load(d); return true;
      case 'ydb-open': void openGo(d, data.folder); return true;
      case 'ydb-download': void downloadGo(d, data.folder); return true;
      case 'ydb-rename': rename(d, data.folder); return true;
      case 'ydb-rename-ok': void renameGo(d); return true;
      case 'ydb-del': del(d, data.folder); return true;
      case 'ydb-del-ok': void delGo(d); return true;
      case 'ydb-back': back(d); return true;
      case 'ydb-create': ui.dialog = null; render(); createFromBook(); return true;
      case 'ydb-connect': cloud.openStorage(ui.dialog); return true;
      default: return false;
    }
  }
  function input(el) {
    const d = dlg();
    if (!d || !el.matches('[data-ydb-name]')) return false;
    d.name = el.value; d.err = null;
    return true;
  }
  // Enter в поле названия переименовывает, Esc — назад к списку.
  function key(e) {
    const d = dlg();
    if (!d || !e.target.matches?.('[data-ydb-name]')) return false;
    if (e.key === 'Enter') { e.preventDefault(); void renameGo(d); return true; }
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); back(d); return true; }
    return false;
  }

  /* ---------- разметка ---------- */
  const ban = (kind, text, action = '') => `<div class="banner ${kind}" role="status">${ic(kind === 'ok' ? 'check' : kind === 'info' ? 'info' : 'warn')}<span class="t">${esc(text)}</span>${action}</div>`;
  const close = '<button class="btn primary" data-act="dlg-cancel" data-fid="dlg-ok" data-primary>Закрыть</button>';
  const top = () => {
    const c = ui.cloud;
    return `<div class="row" style="align-items:center"><span class="hint">Яндекс.Диск ›</span><b>${APP_FOLDER}</b><span class="sp"></span>${c.total ? `<span class="hint">Свободно ${esc(bytesText(Math.max(0, c.total - c.used)))}</span>` : ''}</div>`;
  };
  const off = (on) => (on ? ' disabled" aria-disabled="true' : '');

  function row(d, it) {
    if (!it.ok) return `<li class="storrow">${ic('book')}<div class="tx"><b>${esc(it.folder)}</b><small>Не удалось прочитать</small></div><span class="badge warn txt">Не открыть</span></li>`;
    const now = isOpen(it);
    const f = esc(it.folder);
    const acts = `<button class="btn${off(now)}" data-act="ydb-open" data-folder="${f}" data-fid="ydb-o-${f}">${now ? 'Открыт' : 'Открыть'}</button>`
      + `<button class="btn" data-act="ydb-download" data-folder="${f}" data-fid="ydb-m-${f}">Скачать на диск</button>`
      + `<button class="btn${off(now)}" data-act="ydb-rename" data-folder="${f}" data-fid="ydb-r-${f}"${tip(now ? 'yd-rename-busy' : 'yd-rename')}>Переименовать</button>`
      + `<button class="btn icon ghost${off(now)}" data-act="ydb-del" data-folder="${f}" data-fid="ydb-d-${f}" aria-label="Удалить проект «${esc(it.title)}»"${tip('yd-delete')}>${ic('trash')}</button>`;
    return `<li class="storrow wrap">${ic('book')}<div class="tx"><b>${esc(it.title)}</b><small>${esc(itemMeta(it, whenText))}</small></div>${now ? '<span class="badge info txt">Открыт сейчас</span>' : ''}<div class="acts">${acts}</div></li>`;
  }

  function listHtml(d) {
    const title = 'Из Яндекс.Диска';
    if (d.phase === 'off') return shell(title, ban('info', 'Яндекс.Диск не подключён. Его подключают в «Настройках»', '<button class="btn primary" data-act="ydb-connect" data-fid="ydb-connect">Подключить в настройках</button>'), close, true);
    if (d.phase === 'err') return shell(title, ban('warn', d.err, '<button class="btn" data-act="ydb-retry" data-fid="ydb-retry">Повторить</button>'), close, true);
    if (d.phase === 'ok' && !d.items.length) return shell(title, ban('info', 'В Яндекс.Диске проектов нет. Первый появится после «Сохранить…» → «В Яндекс.Диске»'), close, true);
    const wait = d.phase === 'load' ? `<p class="hint" style="margin:0" role="status">Читаю проекты…${d.items.length ? ` найдено ${d.items.length}` : ''}</p>` : '';
    const more = d.more ? `<p class="hint" style="margin:0">Показаны первые ${d.items.length} ${word(d.items.length, 'проект', 'проекта', 'проектов')}</p>` : '';
    const create = openId() ? `<button class="btn" data-act="ydb-create" data-fid="ydb-create">${ic('plus')}Создать проект из текущей книги</button>` : '';
    return shell(title, `${top()}${wait}<ul class="list" style="gap:var(--s2)">${d.items.map((it) => row(d, it)).join('')}</ul>${more}`, `${create}${close}`, true);
  }

  function renameHtml(d) {
    const err = d.err ? ban(d.err.kind, d.err.text) : '';
    const body = `${err}<div class="field"><label for="ydb-name">Новое название</label><input class="inp" id="ydb-name" data-ydb-name data-fid="ydb-name" value="${esc(d.name)}" maxlength="80" autocomplete="off" aria-label="Новое название"></div><p class="hint" style="margin:0">Изменится название книги и имя папки в Яндекс.Диске. Имя занято — добавим _2</p>`;
    return shell('Переименовать проект', body, `<button class="btn" data-act="ydb-back" data-fid="dlg-cancel2"${d.busy ? ' aria-disabled="true"' : ''}>Отмена</button><button class="btn primary${d.busy ? ' disabled' : ''}" data-act="ydb-rename-ok" data-fid="dlg-ok" data-primary${d.busy ? ' aria-disabled="true"' : ''}>${d.busy ? 'Переименовываю…' : 'Переименовать'}</button>`, true);
  }

  function deleteHtml(d) {
    const it = item(d, d.row);
    if (d.blocked) return shell('Удалить проект', ban('warn', `Проект «${it?.ok ? it.title : d.row}» привязан к этому браузеру: у него дом «Яндекс.Диск». Сначала выберите другой дом, иначе книга останется без места`), `<button class="btn primary" data-act="ydb-back" data-fid="dlg-ok" data-primary>Понятно</button>`, true);
    const err = d.err ? ban(d.err.kind, d.err.text) : '';
    return shell('Удалить проект', `${err}${ban('warn', `Проект «${it?.ok ? it.title : d.row}» уйдёт в корзину Яндекс.Диска. Оттуда его можно вернуть в течение 30 дней`)}`, `<button class="btn" data-act="ydb-back" data-fid="dlg-cancel2"${d.busy ? ' aria-disabled="true"' : ''}>Отмена</button><button class="btn danger${d.busy ? ' disabled' : ''}" data-act="ydb-del-ok" data-fid="ydb-del-ok" data-primary${d.busy ? ' aria-disabled="true"' : ''}>${d.busy ? 'Убираю…' : 'В корзину'}</button>`, true);
  }

  const html = (d) => (d.mode === 'rename' ? renameHtml(d) : d.mode === 'delete' ? deleteHtml(d) : listHtml(d));

  return { open, act, input, key, html };
}
