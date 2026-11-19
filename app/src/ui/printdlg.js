// Диалог «Сохранить для печати» (ЛОГИКА §10): что → проблемы → куда → запись. Файлы пишутся по одному.
// Решения — core/printplan.js и core/checks.js; здесь порядок шагов, запись в папку и разметка.

import { printJobs, baseName, zipName, nameNote, rawNameOf, printOutcome, checkSummary, writeReason, remaining } from '../core/printplan.js';
import { setName } from '../core/edit.js';
import { createZip } from '../core/zip.js';
import { passportData, passportHtml, passportLine, passportName } from '../core/passport.js';
import { printGate } from '../core/checks.js';
import { plural } from '../core/plural.js';
import { esc, ic, btn, tip } from './html.js';
import { fsSupported } from './persist.js';

const STEPS = ['Что', 'Проблемы', 'Куда', 'Запись'];
const JOURNAL = 'fotokniga:print';
const NAME_HINT = 'Из названия папки с фото. Можно писать как угодно: в именах файлов пробелы и запрещённые знаки заменятся на «_»';
const NAME_EMPTY = 'Имя пустое: файлы будут называться Фотокнига';
const PICK_TYPES = {
  zip: [{ description: 'ZIP-архив', accept: { 'application/zip': ['.zip'] } }],
  file: [{ description: 'JPG-файл', accept: { 'image/jpeg': ['.jpg'] } }],
};

const stepsHtml = (cur) => `<ol class="steps">${STEPS.map((s, i) => `<li class="${i < cur ? 'done' : i === cur ? 'cur' : ''}"><i></i>${i + 1}. ${s}</li>`).join('')}</ol>`;
const files = (n) => `${n} ${plural(n, 'файл', 'файла', 'файлов')}`;

const journal = {
  read() { try { return JSON.parse(localStorage.getItem(JOURNAL)); } catch { return null; } },
  write(v) { try { localStorage.setItem(JOURNAL, JSON.stringify(v)); } catch { /* журнал — удобство, не условие записи */ } },
  clear() { try { localStorage.removeItem(JOURNAL); } catch { /* то же */ } },
};

// cloud: { connected(), root() → «папка» «Печать» в Яндекс.Диске | null, openStorage() } — запись «В Яндекс.Диск» (§51.14.5)
export function createPrint({ profile, store, exporter, layoutOf, checksOf, listHtml, refresh, closeDialog, openChecks, cloud = { connected: () => false, root: () => null, openStorage() {} } }) {
  let p = null;      // состояние диалога; null — закрыт

  const project = () => store.get().project;
  const picked = () => (p.mode === 'all' ? 'all' : [...p.sel].sort((a, b) => a - b));
  const plan = () => printJobs(project(), profile, { spreads: picked(), cover: p.cover, name: p.name });
  // Способ записи: файл всего один — просто файл; иначе то, что выбрано (папкой или ZIP).
  const wayOf = () => { if (p.way === 'cloud') return 'cloud'; const r = plan(); return r.ok && r.jobs.length === 1 ? 'file' : p.way; };
  const whole = () => wayOf() !== 'folder' && wayOf() !== 'cloud';   // ZIP и один файл пишутся целиком: при сбое их нет
  const inScope = (at) => at == null || (at === 'cover' ? p.cover : p.mode === 'all' || p.sel.has(Number(at)));
  const scoped = () => checksOf().filter((it) => inScope(it.where?.at));

  function fresh() {
    const name = rawNameOf(project());
    return { step: 0, mode: 'all', sel: new Set(), cover: true, ack: false, name, way: 'folder', root: null, cloudRoot: false, sub: null, folder: baseName(name, profile), existing: new Set(), conflict: 'skip', run: null, done: [], checks: new Map(), result: null, passport: null, pp: null };
  }

  // ---------- запись ----------
  async function scan() {
    p.existing = new Set();
    if (!p.root) return;
    try {
      const dir = await p.root.getDirectoryHandle(p.folder);
      for await (const [name, h] of dir.entries()) if (h.kind === 'file') p.existing.add(name);
    } catch { /* подпапки ещё нет */ }
  }

  async function pickFolder() {
    try {
      p.root = await window.showDirectoryPicker({ mode: 'readwrite', id: 'fotokniga-print' });
    } catch (e) {
      if (e?.name !== 'AbortError') p.result = { code: 'access', done: p.done.length, total: 0 };
      return refresh();
    }
    p.cloudRoot = false;
    p.folder = baseName(p.name, profile);
    p.result = null;
    await scan();
    refresh();
  }

  // Способ записи: папка, ZIP или Яндекс.Диск. Корень чужого вида сбрасывается, чтобы файлы не ушли не туда.
  async function setWay(v) {
    p.way = v; p.result = null;
    if (v === 'cloud') {
      p.cloudRoot = true; p.root = cloud.connected() ? cloud.root() : null; p.sub = null; p.folder = baseName(p.name, profile);
      refresh();
      await scan();
      return refresh();
    }
    if (p.cloudRoot) { p.cloudRoot = false; p.root = null; p.sub = null; p.existing = new Set(); }
    refresh();
  }

  async function writeFile(dir, name, bytes) {
    for (let attempt = 0; attempt < 2; attempt++) {
      const fh = await dir.getFileHandle(name, { create: true });
      const w = await fh.createWritable();
      try { await w.write(bytes); await w.close(); } catch (e) { try { await w.abort(); } catch { /* закрыт */ } throw e; }
      if ((await fh.getFile()).size === bytes.length) return;
    }
    throw Object.assign(new Error('size'), { code: 'size' });
  }

  // Итог самопроверки (ЛОГИКА §10.2) для printOutcome: problems, unchecked, строка, имена с замечаниями.
  const summaryOf = () => { const c = checkSummary(p.checks.values()); return { problems: c.problems, unchecked: c.unchecked, checkLine: c.line, badNames: c.names }; };

  // Паспорт (ЛОГИКА §27): снимок на момент успешной записи, чтобы позже правка имени его не меняла.
  function snapPassport(way) {
    const r = plan();
    if (!r.ok) return null;
    const jobs = whole() ? r.jobs : r.jobs.filter((j) => p.done.includes(j.name) || p.existing.has(j.name));
    const warnings = scoped().filter((it) => it.level !== 'tip');
    const d = passportData({ project: project(), profile, jobs, checks: p.checks.values(), done: p.done, warnings, at: Date.now() });
    return { data: d, file: passportName(p.name, profile), way };
  }

  async function savePassport() {
    const pass = p.passport;
    if (!pass) return;
    const bytes = new TextEncoder().encode(passportHtml(pass.data));
    p.pp = null;
    try {
      if (pass.way === 'folder' && p.root) {
        await writeFile(p.root, pass.file, bytes);
      } else {
        const h = await window.showSaveFilePicker({ suggestedName: pass.file, types: [{ description: 'Страница HTML', accept: { 'text/html': ['.html'] } }], id: 'fotokniga-passport' });
        const w = await h.createWritable();
        try { await w.write(bytes); await w.close(); } catch (e) { try { await w.abort(); } catch { /* закрыт */ } throw e; }
        pass.file = h.name;
      }
      p.pp = { kind: 'ok', text: `Паспорт сохранён: ${pass.file}` };
    } catch (e) {
      const why = writeReason(e);
      if (why === 'cancel') return refresh();   // окно закрыто без выбора: блок остаётся как был
      const text = { space: 'нет места', access: 'нет доступа' }[why] ?? 'запись отклонена';
      p.pp = { kind: 'bad', text: `Не удалось записать паспорт: ${text}. JPG при этом сохранены` };
    }
    refresh();
  }

  // todo — список заданий; done уже записанные имена (для итога «6 из 17»).
  function failOf(e, job) {
    const out = e?.code && ['font', 'photo', 'memory', 'size', 'zip-size'].includes(e.code)
      ? { code: e.code, index: job.index, name: job.name, photo: e.photo, font: e.font }
      : { code: writeReason(e), name: job.name };
    if (out.code === 'cancel') out.code = 'write';
    return out;
  }

  // Имя проекта записывается в проект, когда нажата «Сохранить» (отмена диалога его не меняет).
  function keepName() {
    const r = setName(project(), p.name);
    if (r.project !== project()) store.commit(r.project);
  }

  // ZIP и один файл: место выбирается окном «Сохранить как» (первое действие — окно должно открыться от нажатия).
  // Файлы пишутся по одному; при остановке и сбое запись отменяется, и готового файла нет.
  async function startWhole(todo, way) {
    const total = todo.length;
    let handle;
    try {
      handle = await window.showSaveFilePicker({ suggestedName: way === 'zip' ? zipName(p.name, profile) : todo[0].name, types: PICK_TYPES[way], id: `fotokniga-print-${way}` });
    } catch (e) {
      p.step = 2;
      if (e?.name !== 'AbortError') p.result = { code: 'access', way, done: 0, total };
      return refresh();
    }
    keepName();
    const isNew = (await handle.getFile()).size === 0;   // окно выбора создаёт пустой файл; при сбое убираем только его, чужой не трогаем
    const run = { stop: false, total, name: todo[0].name };
    p.run = run; p.result = null; p.step = 3; p.done = [];
    refresh();
    const zip = way === 'zip' ? createZip() : null;
    let w = null, written = 0, outcome = null;
    try { w = await handle.createWritable(); } catch (e) { outcome = { code: writeReason(e) === 'space' ? 'space' : 'access' }; }
    for (const job of outcome ? [] : todo) {
      if (run.stop) { outcome = { code: 'cancel' }; break; }
      run.name = job.name;
      refresh();
      await new Promise((r) => setTimeout(r, 30));
      try {
        const { bytes, check } = await exporter.render(job, layoutOf(job.index));
        if (check) p.checks.set(job.name, { name: job.name, ...check });
        for (const chunk of zip ? zip.add(job.name, bytes) : [bytes]) { await w.write(chunk); written += chunk.length; }
        p.done.push(job.name);
      } catch (e) { outcome = failOf(e, job); break; }
    }
    if (!outcome) {
      try {
        if (zip) { const tail = zip.finish(); await w.write(tail); written += tail.length; }
        await w.close(); w = null;
        if ((await handle.getFile()).size !== written) outcome = { code: 'size', name: handle.name };
      } catch (e) { outcome = failOf(e, { name: handle.name, index: -1 }); }
    }
    if (outcome && w) { try { await w.abort(); } catch { /* уже закрыт */ } }
    if (outcome && isNew) { try { await handle.remove?.(); } catch { /* не удалось убрать — останется пустой файл */ } }
    exporter.release();
    p.run = null;
    p.result = { ...(outcome ?? { code: 'ok' }), way, file: handle.name, done: p.done.length, total, ...(outcome ? {} : summaryOf()) };
    p.passport = outcome ? null : snapPassport(way); p.pp = null;
    refresh();
  }

  async function start(todo, total) {
    if (whole()) return startWhole(todo, wayOf());
    keepName();
    const run = { stop: false, total, name: todo[0]?.name ?? '' };
    p.run = run; p.result = null; p.step = 3;
    refresh();
    let outcome = null;
    try {
      p.sub = await p.root.getDirectoryHandle(p.folder, { create: true });
    } catch (e) {
      outcome = { code: writeReason(e) === 'space' ? 'space' : 'access', name: p.folder };
    }
    for (const job of outcome ? [] : todo) {
      if (run.stop) { outcome = { code: 'cancel' }; break; }
      run.name = job.name;
      journal.write({ id: project().id, title: project().title, name: job.name, done: p.done.length, total, folder: p.folder, at: Date.now() });
      refresh();
      await new Promise((r) => setTimeout(r, 30));   // даём экрану показать ход
      try {
        const { bytes, check } = await exporter.render(job, layoutOf(job.index));
        if (check) p.checks.set(job.name, { name: job.name, ...check });
        await writeFile(p.sub, job.name, bytes);
        p.done.push(job.name);
      } catch (e) {
        outcome = failOf(e, job);
        break;
      }
    }
    exporter.release();
    p.run = null;
    p.result = { ...(outcome ?? { code: 'ok' }), way: 'folder', cloud: p.cloudRoot, done: p.done.length, total, folder: p.folder, ...(outcome ? {} : summaryOf()) };
    p.passport = outcome ? null : snapPassport('folder'); p.pp = null;
    journal.clear();   // итог увидел человек; журнал нужен, только если вкладку закрыли посреди записи
    refresh();
  }

  // Что осталось записать: всё выбранное минус уже записанное в этом прогоне и (при «дописать») найденное в папке.
  function todoList() {
    const r = plan();
    if (!r.ok) return r;
    if (whole()) return { ok: true, jobs: r.jobs, all: r.jobs };
    const skip = p.conflict === 'skip' ? new Set([...p.existing, ...p.done]) : new Set(p.done);
    const jobs = r.jobs.filter((j) => !skip.has(j.name));
    return { ok: true, jobs, all: r.jobs };
  }

  // ---------- разметка ----------
  function body() {
    const n = project().spreads.length;
    if (p.step === 0) {
      const chips = p.mode === 'sel'
        ? `<div class="row" style="flex-wrap:wrap;gap:var(--s1)">${Array.from({ length: n }, (_, i) => `<button class="chip" data-act="pt-sp" data-v="${i}" data-fid="pt-sp-${i}" aria-pressed="${p.sel.has(i)}">${i + 1}</button>`).join('')}</div>`
        : '';
      const r = plan();
      const [W, H] = profile.spread.px;
      return `${stepsHtml(0)}<div class="field"><div class="seg" role="group" aria-label="Что сохранять"><button data-act="pt-mode" data-v="all" data-fid="pt-all" aria-pressed="${p.mode === 'all'}">Все развороты (${n})</button><button data-act="pt-mode" data-v="sel" data-fid="pt-sel" aria-pressed="${p.mode === 'sel'}">Выбранные</button></div>${chips}
        <label class="check"><input type="checkbox" data-act="pt-cover" data-fid="pt-cover" ${p.cover ? 'checked' : ''}> Обложка (отдельным файлом)</label></div>
        ${r.ok ? '' : `<div class="banner warn">${ic('warn')}<span class="t">${esc(r.message)}</span></div>`}
        <p class="hint" style="margin:0">JPG, sRGB, 300 dpi, разворот ${W}×${H} px, обложка ${profile.cover.widthPxBySpineMm[String(project().cover.spineMm)] ?? '—'}×${profile.cover.heightPx} px</p>`;
    }
    if (p.step === 1) {
      const items = scoped();
      const g = printGate(items);
      return `${stepsHtml(1)}${listHtml(items)}${g.needsConfirm ? `<label class="check"><input type="checkbox" data-act="pt-ack" data-fid="pt-ack" ${p.ack ? 'checked' : ''}> Я просмотрел список</label>` : ''}`;
    }
    if (p.step === 2) {
      if (!fsSupported()) return `${stepsHtml(2)}<div class="banner bad">${ic('warn')}<span class="t">Нужен Chrome, Edge или Opera на компьютере</span></div>`;
      const t = todoList();
      const way = wayOf();
      const base = baseName(p.name, profile);
      const empty = !p.name.trim();
      const field = `<div class="field"><label>Имя проекта</label><input class="inp" value="${esc(p.name)}" maxlength="60" aria-label="Имя проекта" data-pt-name data-fid="pt-name"><small class="hint">${empty ? NAME_EMPTY : NAME_HINT}</small></div>`;
      const many = t.ok && t.all.length > 1;
      const ways = [['folder', many ? 'Папкой' : 'Файлом на диск', way === 'folder' || way === 'file'], ...(many ? [['zip', 'Одним ZIP-архивом', way === 'zip']] : []), ['cloud', 'В Яндекс.Диск', way === 'cloud']];
      const seg = t.ok ? `<div class="seg" role="group" aria-label="Как сохранить">${ways.map(([v, label, on]) => `<button data-act="pt-way" data-v="${v}" data-fid="pt-way-${v}" aria-pressed="${on}">${label}</button>`).join('')}</div>` : '';
      const note = nameNote(p.name, profile);
      const noteHtml = note ? ` <b>(${esc(note)})</b>` : '';
      const unconfirmed = '<p class="hint" style="margin:0">Имена файлов пока не подтверждены Фабрикой</p>';
      const failed = p.result && p.result.code !== 'ok' ? `<div class="banner bad">${ic('warn')}<span class="t">${esc(printOutcome(p.result).text)}</span></div>` : '';
      let main;
      if (way === 'zip') {
        main = `<p class="hint" style="margin:0">Будет сохранён один архив: ${esc(zipName(p.name, profile))} (${files(t.all.length)} внутри, без сжатия). Место выберете в следующем окне.${noteHtml}</p>`;
      } else if (way === 'file') {
        main = `<p class="hint" style="margin:0">Будет сохранён один файл: ${esc(t.ok ? t.all[0].name : '')}. Место выберете в следующем окне.${noteHtml}</p>`;
      } else {
        const conflicts = p.existing.size && t.ok ? t.all.filter((j) => p.existing.has(j.name)).length : 0;
        const where = way === 'cloud'
          ? (cloud.connected()
            ? `<div class="banner ok">${ic('check')}<span class="t">Яндекс.Диск: файлы лягут в папку «Печать», подпапка «${esc(p.folder)}»</span></div>`
            : `<div class="banner warn" style="flex-wrap:wrap">${ic('warn')}<span class="t" style="flex:1 1 160px">Яндекс.Диск не подключён</span><button class="btn" data-act="pt-connect" data-fid="pt-connect"${tip('storage-connect', 'top')}>Подключить в настройках</button></div>`)
          : p.root
            ? `<div class="banner ok">${ic('check')}<span class="t">Папка «${esc(p.root.name)}»: файлы лягут в подпапку «${esc(p.folder)}»</span></div>`
            : `<p style="margin:0">Выберите папку. В ней создастся подпапка «${esc(base)}».</p>`;
        const conf = conflicts
          ? `<div class="banner warn">${ic('warn')}<span class="t">В подпапке уже есть ${files(conflicts)} с такими именами</span></div><div class="seg" role="group" aria-label="Что делать с ними"><button data-act="pt-conf" data-v="skip" data-fid="pt-skip" aria-pressed="${p.conflict === 'skip'}">Дописать недостающие</button><button data-act="pt-conf" data-v="replace" data-fid="pt-replace" aria-pressed="${p.conflict === 'replace'}">Заменить ${conflicts === t.all.length ? 'все' : files(conflicts)}</button></div>`
          : '';
        const list = t.ok ? `${esc(t.all.slice(0, 2).map((j) => j.name).join(', '))}${t.all.length > 2 ? '…' : ''}` : '';
        main = `${where}${conf}<p class="hint" style="margin:0">Будут сохранены: ${list}${noteHtml}</p>`;
      }
      return `${stepsHtml(2)}${field}${seg}${main}${unconfirmed}${failed}`;
    }
    const r = p.result;
    if (!r) {
      const pc = Math.round(((p.done.length) / Math.max(1, p.run.total)) * 100);
      return `${stepsHtml(3)}<div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pc}"><i style="width:${pc}%"></i></div><p style="margin:0">${esc(p.run.name)} · ${p.done.length + 1} из ${p.run.total}</p>`;
    }
    const o = printOutcome(r);
    const line = r.code === 'ok' && r.checkLine ? `<p class="hint" style="margin:0">${esc(r.checkLine)}</p>` : '';
    return `${stepsHtml(3)}<div class="banner ${o.kind}">${ic(o.kind === 'ok' ? 'check' : 'warn')}<span class="t">${esc(o.text)}</span></div>${line}${passportBlock()}`;
  }

  function passportBlock() {
    const pass = p.result?.code === 'ok' ? p.passport : null;
    if (!pass) return '';
    const note = pass.way === 'folder'
      ? `Паспорт ляжет в папку «${esc(p.root?.name ?? '')}» рядом с подпапкой «${esc(p.folder)}», не внутрь: из подпапки вы грузите файлы.`
      : 'Паспорт сохраняется отдельным файлом; место выберете в следующем окне. В архив он не входит.';
    const msg = p.pp ? `<div class="banner ${p.pp.kind}">${ic(p.pp.kind === 'ok' ? 'check' : 'warn')}<span class="t">${esc(p.pp.text)}</span></div>` : '';
    const again = p.pp?.kind === 'ok';
    return `<div class="field" style="border-top:1px solid var(--line);padding-top:var(--s3);display:flex;flex-direction:column;gap:var(--s2)"><label>Паспорт заказа</label><p class="hint" style="margin:0">${esc(passportLine(pass.data))}</p><p class="hint" style="margin:0">${note}</p>${msg}<div><button class="btn" data-act="pt-passport" data-fid="pt-passport"${tip('passport-save', 'top')}>${ic('save')}${again ? 'Сохранить ещё раз' : 'Сохранить паспорт'}</button></div></div>`;
  }

  function foot() {
    if (p.step === 0) {
      const r = plan();
      return `<button class="btn" data-act="dlg-cancel" data-fid="pt-x">Отмена</button><button class="btn primary${r.ok ? '' : ' disabled'}" data-act="pt-next" data-fid="pt-next" ${r.ok ? 'data-primary' : 'aria-disabled="true"'}>Далее</button>`;
    }
    if (p.step === 1) {
      const g = printGate(scoped());
      const off = !g.canSave || (g.needsConfirm && !p.ack);
      const t = !g.canSave ? tip('next-error', 'top') : g.needsConfirm && !p.ack ? tip('next-warn', 'top') : '';
      return `<button class="btn" data-act="pt-back" data-fid="pt-back">Назад</button><button class="btn primary${off ? ' disabled' : ''}" data-act="pt-next" data-fid="pt-next" ${off ? 'aria-disabled="true"' : 'data-primary'}${off ? t : ''}>Далее</button>`;
    }
    if (p.step === 2) {
      const t = todoList();
      if (whole()) {
        const ok = t.ok && fsSupported();
        return `<button class="btn" data-act="pt-back" data-fid="pt-back">Назад</button><button class="btn primary${ok ? '' : ' disabled'}" data-act="pt-start" data-fid="pt-start" ${ok ? 'data-primary' : 'aria-disabled="true"'}>${wayOf() === 'zip' ? 'Сохранить архив' : 'Сохранить файл'}</button>`;
      }
      const cl = wayOf() === 'cloud';
      const ready = p.root && t.ok && t.jobs.length > 0 && (cl || fsSupported());
      return `<button class="btn" data-act="pt-back" data-fid="pt-back">Назад</button>${cl ? '' : `<button class="btn" data-act="pt-pick" data-fid="pt-pick" ${fsSupported() ? '' : 'aria-disabled="true"'}>${ic('folder')}${p.root ? 'Другая папка' : 'Выбрать папку'}</button>`}<button class="btn primary${ready ? '' : ' disabled'}" data-act="pt-start" data-fid="pt-start" ${ready ? 'data-primary' : 'aria-disabled="true"'}>Сохранить${ready ? ` ${files(t.jobs.length)}` : ''}</button>`;
    }
    if (p.run) return `<button class="btn" data-act="pt-stop" data-fid="pt-stop">Остановить</button>`;
    const o = printOutcome(p.result);
    const more = {
      resume: ['pt-resume', 'Продолжить'], retry: ['pt-resume', 'Повторить'], 'other-folder': ['pt-repick', 'Выбрать папку и продолжить'], 'to-checks': ['pt-checks', 'К списку проблем'],
      connect: ['pt-connect', 'Подключить в настройках'], restart: ['pt-restart', 'Начать заново'], redo: ['pt-redo', p.result?.badNames?.length > 1 ? `Повторить эти (${p.result.badNames.length})` : 'Повторить только этот'], 'restart-place': ['pt-restart', 'Выбрать место и повторить'],
    }[o.action];
    return `<button class="btn" data-act="dlg-cancel" data-fid="pt-x">Закрыть</button>${more ? `<button class="btn primary" data-act="${more[0]}" data-fid="pt-more" data-primary>${more[1]}</button>` : ''}`;
  }

  const api = {
    open() { p = fresh(); journal.clear(); },
    busy: () => !!p?.run,
    html() {
      if (!p) return '';
      if (p.cloudRoot && !p.root && cloud.connected()) { p.root = cloud.root(); void scan().then(refresh); }   // вернулись из «Настроек» после подключения
      const busy = !!p.run;
      const title = busy ? 'Сохранение…' : p.step === 3 && p.result?.code === 'ok' ? 'Сохранено' : p.step === 3 ? 'Сохранение остановлено' : 'Сохранить: для печати';
      return `<div class="scrim"${busy ? '' : ' data-act="dlg-cancel-bg"'}><div class="dialog wide" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="dh"><h3>${esc(title)}</h3>${busy ? '' : btn('close', 'close', { id: 'dlg-cancel' })}</div><div class="db">${body()}</div><div class="df">${foot()}</div></div></div>`;
    },
    // Прерванная запись прошлого сеанса (вкладку закрыли посреди работы).
    interrupted() {
      const j = journal.read();
      return j && j.name ? j : null;
    },
    dismissInterrupted: () => journal.clear(),
    resumeInterrupted() { p = fresh(); p.step = 2; journal.clear(); },
    // Действия диалога. true — обработано.
    async act(name, d, e) {
      if (!p) return false;
      switch (name) {
        case 'pt-mode': p.mode = d.v; break;
        case 'pt-sp': { const i = Number(d.v); p.sel.has(i) ? p.sel.delete(i) : p.sel.add(i); break; }
        case 'pt-cover': p.cover = e.target.checked; break;
        case 'pt-ack': p.ack = e.target.checked; break;
        case 'pt-conf': p.conflict = d.v; break;
        case 'pt-way': await setWay(d.v); return true;
        case 'pt-connect': cloud.openStorage(); return true;
        case 'pt-name': p.name = d.v; p.folder = baseName(p.name, profile); if (p.cloudRoot) { clearTimeout(p.timer); p.timer = setTimeout(() => scan().then(refresh), 500); } else scan().then(refresh); break;
        case 'pt-next': if (p.step === 0) { p.step = 1; p.ack = false; } else if (p.step === 1) { p.step = 2; p.result = null; await scan(); } break;
        case 'pt-back': p.step = Math.max(0, p.step - 1); p.result = null; break;
        case 'pt-pick': await pickFolder(); return true;
        case 'pt-start': {
          const t = todoList();
          if (!t.ok || !t.jobs.length || (!whole() && !p.root)) break;
          p.done = []; p.checks = new Map();
          await start(t.jobs, t.jobs.length);
          return true;
        }
        case 'pt-passport': await savePassport(); return true;
        case 'pt-stop': if (p.run) p.run.stop = true; return true;
        case 'pt-restart': {
          const t = todoList();
          if (t.ok && t.jobs.length) { p.done = []; p.checks = new Map(); await start(t.jobs, t.jobs.length); return true; }
          break;
        }
        case 'pt-resume': {
          if (whole()) return api.act('pt-restart', d, e);
          const t = todoList();
          if (t.ok && t.jobs.length) { await start(t.jobs, p.done.length + t.jobs.length); return true; }
          break;
        }
        case 'pt-redo': {
          const bad = new Set(p.result?.badNames ?? []);
          const all = plan();
          const todo = all.ok ? all.jobs.filter((j) => bad.has(j.name)) : [];
          if (!todo.length) break;
          p.done = p.done.filter((n) => !bad.has(n));
          await start(todo, p.done.length + todo.length);
          return true;
        }
        case 'pt-repick': {
          const before = p.root;
          try { p.root = await window.showDirectoryPicker({ mode: 'readwrite', id: 'fotokniga-print' }); } catch { p.root = before; refresh(); return true; }
          p.cloudRoot = false;
          p.existing = new Set();
          const all = plan();
          const todo = all.ok ? remaining(all.jobs, p.done) : [];
          if (todo.length) { await start(todo, p.done.length + todo.length); return true; }
          break;
        }
        case 'pt-checks': p = null; closeDialog(); openChecks(); return true;
        default: return false;
      }
      refresh();
      return true;
    },
    close() { p = null; },
  };
  return api;
}
