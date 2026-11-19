// Окно «Экспорт книги» (ЛОГИКА §43): JPG, PNG, PDF, WebP, вся книга или один разворот, полный размер или «для экрана».
// «Для печати» (printdlg.js, §10) не затрагивается. Решения — core/exportplan.js; здесь шаги, запись и разметка.

import { exportJobs, needsWarning, scopeNote, exportOutcome, FORMATS, FORMAT_INFO, QUALITY } from '../core/exportplan.js';
import { buildPdf } from '../core/pdf.js';
import { baseName, rawNameOf, writeReason } from '../core/printplan.js';
import { devExportNote } from '../core/rawdev.js';
import { esc, ic, tip } from './html.js';
import { canEncode } from './exporter.js';

export function createExport({ profile, store, exporter, layoutOf, refresh, closeDialog, shell }) {
  let x = null;   // состояние окна; null — закрыто

  const project = () => store.get().project;
  const cur = () => store.get().cur;
  const webpOk = (() => { let v; return () => (v ??= canEncode('image/webp')); })();
  const dirOk = () => 'showDirectoryPicker' in window;
  const plan = () => exportJobs(project(), profile, { scope: x.scope, cur: cur(), format: x.fmt, size: x.size });

  const fresh = () => ({ scope: 'all', fmt: 'jpg', size: 'full', phase: 'form', k: 0, total: 0, result: null, stop: false, conflict: null });

  const open = (o = {}) => { x = { ...fresh(), ...o }; };
  const close = () => { x = null; };
  const busy = () => x?.phase === 'run';

  async function write(dir, name, bytes) {
    const fh = await dir.getFileHandle(name, { create: true });
    const w = await fh.createWritable();
    try { await w.write(bytes); await w.close(); } catch (e) { try { await w.abort(); } catch { /* закрыт */ } throw e; }
  }

  // Без выбора папки (Firefox, Safari): файлы скачиваются по одному.
  function download(name, bytes, mime) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([bytes], { type: mime }));
    a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  }

  // Куда писать (в жесте нажатия): { dir, folder } | { handle } | { download: true } | null — отменили.
  async function pickTarget(r) {
    const pdf = x.fmt === 'pdf';
    const single = pdf || r.jobs.length === 1;
    const name = pdf ? r.pdfName : r.jobs[0].name;
    try {
      if (single && 'showSaveFilePicker' in window) {
        const ext = pdf ? 'pdf' : x.fmt;
        const handle = await window.showSaveFilePicker({ suggestedName: name, id: 'fotokniga-export', types: [{ description: FORMAT_INFO[pdf ? 'pdf' : x.fmt].label, accept: { [FORMAT_INFO[pdf ? 'pdf' : x.fmt].mime]: [`.${ext}`] } }] });
        return { handle };
      }
      if (!single && dirOk()) {
        const root = await window.showDirectoryPicker({ mode: 'readwrite', id: 'fotokniga-export' });
        const folder = `${baseName(rawNameOf(project()), profile)}_${x.size === 'screen' ? 'экран' : 'полный'}`;
        const dir = await root.getDirectoryHandle(folder, { create: true });
        const existing = new Set();
        for await (const [n, h] of dir.entries()) if (h.kind === 'file') existing.add(n);
        return { dir, folder, existing };
      }
    } catch (e) {
      if (e?.name === 'AbortError') return null;
      x.result = { code: writeReason(e) === 'space' ? 'space' : 'access', done: 0, total: r.jobs.length };
      return null;
    }
    return { download: true };
  }

  async function start(conflictChoice) {
    const r = plan();
    if (!r.ok) { x.result = { code: 'write', name: '', done: 0, total: 0 }; return refresh(); }
    const info = FORMAT_INFO[x.fmt];
    if (x.fmt === 'webp' && !webpOk()) { x.result = { code: 'format', label: 'WebP' }; return refresh(); }
    const target = x.target ?? await pickTarget(r);
    if (!target) return refresh();
    x.target = target;
    if (target.existing?.size && !conflictChoice) {
      const names = r.jobs.map((j) => j.name).filter((n) => target.existing.has(n));
      if (names.length) { x.phase = 'conflict'; x.conflict = names.length; return refresh(); }
    }
    const replace = conflictChoice !== 'skip';
    Object.assign(x, { phase: 'run', k: 0, total: r.jobs.length, stop: false, result: null });
    refresh();
    exporter.takeDevFails();
    const pdf = x.fmt === 'pdf';
    const pages = [];
    let done = 0;
    let out = null;
    const opts = x.fmt === 'png' ? { mime: 'image/png' } : x.fmt === 'webp' ? { mime: 'image/webp', quality: QUALITY[x.size].webp }
      : { mime: 'image/jpeg', quality: QUALITY[x.size].jpg, noCheck: true };
    try {
      for (const [i, job] of r.jobs.entries()) {
        if (x.stop) { out = { code: 'cancel', done, k: i + 1, pdf }; break; }
        x.k = i + 1; refresh();
        const { bytes } = await exporter.render(job, layoutOf(job.index), opts);
        if (pdf) pages.push({ jpeg: bytes, width: job.width, height: job.height, wMm: job.wMm, hMm: job.hMm });
        else if (target.dir) {
          if (replace || !target.existing.has(job.name)) await write(target.dir, job.name, bytes);
        } else if (target.handle) {
          const w = await target.handle.createWritable();
          try { await w.write(bytes); await w.close(); } catch (e) { try { await w.abort(); } catch { /* закрыт */ } throw e; }
        } else download(job.name, bytes, info.mime);
        done++;
      }
      if (!out && pdf) {
        const file = buildPdf(pages, { title: baseName(rawNameOf(project()), profile) });
        if (target.handle) {
          const w = await target.handle.createWritable();
          try { await w.write(file); await w.close(); } catch (e) { try { await w.abort(); } catch { /* закрыт */ } throw e; }
        } else download(r.pdfName, file, 'application/pdf');
      }
      if (!out) out = { code: 'ok', done, total: r.jobs.length, pdf, file: pdf ? (target.handle?.name ?? r.pdfName) : (target.handle?.name ?? r.jobs[0].name), folder: target.dir ? `«${target.folder}»` : '' };
    } catch (e) {
      const job = r.jobs[x.k - 1];
      out = e?.code && ['font', 'photo', 'memory', 'size', 'format'].includes(e.code)
        ? { code: e.code === 'size' ? 'write' : e.code, index: job?.index ?? 0, name: job?.name, photo: e.photo, font: e.font, label: 'WebP', done, total: r.jobs.length, pdf }
        : { code: writeReason(e) === 'cancel' ? 'write' : writeReason(e), name: job?.name ?? '', done, total: r.jobs.length, pdf };
    }
    exporter.release();
    if (out) out.devNote = devExportNote(exporter.takeDevFails());
    x.phase = 'done'; x.result = out; x.target = null;
    refresh();
  }

  // ---------- разметка ----------
  const tile = (f) => {
    const info = FORMAT_INFO[f];
    const na = f === 'webp' && !webpOk();
    return `<button class="btn choice" data-act="ex-fmt" data-v="${f}" data-fid="ex-fmt-${f}" aria-pressed="${x.fmt === f}"${na ? ' aria-disabled="true"' + tip('export-webp-na') : tip(info.tip)} style="flex-direction:column;align-items:flex-start;height:auto;min-width:0;padding:var(--s3)"><span class="t"><b>${info.label}</b></span><span class="hint" style="white-space:normal;text-align:left">${na ? 'Этот браузер не умеет WebP' : info.sub}</span></button>`;
  };
  const seg = (act, label, tk, items, val) => `<div class="field"><span class="lbl">${label}</span></div><div class="seg" role="group" aria-label="${label}" style="align-self:stretch">${items.map(([k, l]) => `<button data-act="${act}" data-v="${k}" data-fid="${act}-${k}" style="flex:1" aria-pressed="${k === val}"${tip(tk, 'top')}>${l}</button>`).join('')}</div>`;
  const banner = (kind, text) => `<div class="banner ${kind}">${ic(kind === 'ok' ? 'check' : 'warn')}<span class="t">${esc(text)}</span></div>`;

  function html() {
    if (!x) return '';
    const r = plan();
    if (x.phase === 'run') {
      const pc = x.total ? Math.round(((x.k - 1) / x.total) * 100) : 0;
      return shell('Экспорт…', `<div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pc}"><i style="width:${pc}%"></i></div><p style="margin:0">Лист ${x.k} из ${x.total}</p>${Object.keys(project().devs ?? {}).length ? '<span class="hint">Фото из NEF проявляются в полном размере: около 6 секунд на кадр</span>' : ''}`, `<button class="btn" data-act="ex-stop" data-fid="ex-stop"${x.stop ? ' aria-disabled="true"' : ''}>${x.stop ? 'Останавливаю…' : 'Остановить'}</button>`, true, false);
    }
    if (x.phase === 'conflict') {
      return shell('Сохранить: для экрана', banner('warn', `В папке уже есть такие файлы (${x.conflict}). Заменить их или пропустить?`), `<button class="btn" data-act="ex-back" data-fid="ex-back">Отмена</button><button class="btn" data-act="ex-skip" data-fid="ex-skip">Пропустить</button><button class="btn primary" data-act="ex-replace" data-fid="ex-replace" data-primary>Заменить</button>`, true);
    }
    if (x.phase === 'done') {
      const o = exportOutcome(x.result);
      return shell('Сохранить: для экрана', banner(o.kind, o.text) + (x.result?.devNote ? banner('warn', x.result.devNote) : ''), `<button class="btn primary" data-act="dlg-cancel" data-fid="dlg-ok" data-primary>Готово</button>`, true);
    }
    const fail = x.result ? banner('bad', exportOutcome(x.result).text) : '';
    const warn = needsWarning(x.fmt, x.size) ? banner('warn', 'Фабрика принимает только JPG 300 dpi. Для заказа печати выберите «Для печати» в окне «Сохранить…»') : '';
    const body = `${seg('ex-scope', 'Что', 'export-scope', [['all', 'Вся книга'], ['one', 'Этот разворот']], x.scope)}<span class="hint">${esc(scopeNote(project(), x.scope, cur()))}</span>
      <div class="field"><span class="lbl">Формат</span></div><div style="display:grid;grid-template-columns:1fr 1fr;gap:var(--s2)">${FORMATS.map(tile).join('')}</div>
      ${seg('ex-size', 'Размер', 'export-size', [['full', 'Полный, 300 dpi'], ['screen', 'Для экрана, 2400 px']], x.size)}${warn}${fail}`;
    return shell('Сохранить: для экрана', body, `<button class="btn" data-act="dlg-cancel" data-fid="dlg-cancel2">Отмена</button><button class="btn primary" data-act="ex-save" data-fid="ex-save" data-primary${r.ok ? '' : ' aria-disabled="true"'}>${ic('download')}Сохранить</button>`, true);
  }

  function act(a, d) {
    if (!x) return;
    switch (a) {
      case 'ex-scope': x.scope = d.v; x.result = null; break;
      case 'ex-fmt': if (d.v === 'webp' && !webpOk()) return; x.fmt = d.v; x.result = null; break;
      case 'ex-size': x.size = d.v; x.result = null; break;
      case 'ex-save': if (!plan().ok) return; x.target = null; return void start();
      case 'ex-stop': x.stop = true; break;
      case 'ex-replace': return void start('replace');
      case 'ex-skip': return void start('skip');
      case 'ex-back': x.phase = 'form'; x.target = null; break;
      default: return;
    }
    refresh();
  }

  return { open, close, busy, html, act, active: () => !!x };
}
