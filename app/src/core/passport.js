// Паспорт заказа (ЛОГИКА §27): страница-итог одним файлом .html после сохранения JPG.
// Чистые функции: состав и разметка. Запись на диск и кнопка — в ui/printdlg.js.
// Только факты проекта и профиля: без путей, имени пользователя компьютера, миниатюр и фото.

import { checkSummary, baseName } from './printplan.js';
import { plural } from './plural.js';

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const escHtml = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);

const pad2 = (n) => String(n).padStart(2, '0');
// 14.11.2026, 18:20 — по местному времени человека.
export function stampText(ms) {
  const d = new Date(ms);
  return `${pad2(d.getDate())}.${pad2(d.getMonth() + 1)}.${d.getFullYear()}, ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

export const passportName = (raw, profile) => `${baseName(raw, profile)}_паспорт.html`;

const mb = (bytes) => `${(bytes / 1048576).toFixed(1).replace('.', ',')} МБ`;
const filesWord = (n) => `${n} ${plural(n, 'файл', 'файла', 'файлов')}`;
const spreadsWord = (n) => `${n} ${plural(n, 'разворот', 'разворота', 'разворотов')}`;

// Что известно о приёме: только то, что есть в фактах (§10.1, §27.2).
export const ACCEPT_LINES = [
  'JPG, sRGB, 300 dpi; PDF Фабрика не принимает',
  'Имена файлов Фабрикой пока не подтверждены',
  'Лимит размера файла Фабрикой пока не подтверждён',
];

// Данные паспорта.
// in: { project, profile, jobs, checks: [{name,size,issues,unchecked}], done: [имена], warnings: [{text}], at }
export function passportData({ project, profile, jobs, checks = [], done = null, warnings = [], at = Date.now() }) {
  const list = [...checks];
  const byName = new Map(list.map((c) => [c.name, c]));
  const sum = checkSummary(list);
  const bad = new Map(sum.problems.map((x) => [x.name, x.text]));
  const skipped = new Set(sum.unchecked);
  const doneSet = done ? new Set(done) : null;
  const rows = jobs.map((j) => {
    const c = byName.get(j.name);
    let status = 'проверен';
    if (bad.has(j.name)) status = `замечание: ${bad.get(j.name)}`;
    else if (skipped.has(j.name)) status = 'не проверен: не хватило памяти';
    else if (!c) status = doneSet && !doneSet.has(j.name) ? 'записан раньше, не проверен' : 'не проверен';
    return {
      name: j.name,
      what: j.kind === 'cover' ? 'обложка' : `разворот ${j.index + 1}`,
      px: `${j.width}×${j.height}`,
      size: c ? mb(c.size) : '—',
      status,
    };
  });
  const [W, H] = profile.spread.px;
  const spine = project.cover?.spineMm;
  const coverPx = profile.cover?.widthPxBySpineMm?.[String(spine)];
  return {
    title: project.title ?? '',
    name: baseName(project.name ?? project.title ?? '', profile),
    at: stampText(at),
    format: profile.label ?? profile.format ?? '',
    spreads: project.spreads.length,
    spine,
    spreadPx: `${W}×${H}`,
    coverPx: coverPx ? `${coverPx}×${profile.cover.heightPx}` : '',
    hasCover: jobs.some((j) => j.kind === 'cover'),
    hasSpreads: jobs.some((j) => j.kind === 'spread'),
    rows,
    unchecked: sum.unchecked.length,
    warnings: warnings.map((w) => w.text),
  };
}

// Две строки сводки для блока на шаге «Запись».
export function passportLine(d) {
  const parts = [`Книга ${d.format}`, spreadsWord(d.spreads)];
  if (d.spine != null) parts.push(`корешок ${d.spine} мм`);
  parts.push(filesWord(d.rows.length));
  if (d.unchecked) parts.push(`не проверено: ${d.unchecked}`);
  parts.push(d.warnings.length ? `предупреждений: ${d.warnings.length}` : 'предупреждений нет');
  return parts.join(' · ');
}

const CSS = `body{font:14px/1.45 Arial,Helvetica,sans-serif;color:#111;background:#fff;margin:0}
main{max-width:760px;margin:0 auto;padding:32px 40px}
.s{font-size:12px;color:#666}
h1{font-size:24px;margin:4px 0 2px}
h2{font-size:15px;margin:20px 0 6px}
p,ul{margin:0}ul{padding-left:20px}
table{width:100%;border-collapse:collapse;font-size:13px}
th,td{text-align:left;padding:4px 8px 4px 0;border-bottom:1px solid #ddd;vertical-align:top}
th{border-bottom:1px solid #999}
@media print{@page{size:A4;margin:15mm}main{padding:0;max-width:none}h2{break-after:avoid}tr{break-inside:avoid}}`;

// Страница: стили внутри, скриптов нет, шрифт системный, светлая, под печать A4.
export function passportHtml(d) {
  const e = escHtml;
  const sizes = [];
  if (d.hasSpreads) sizes.push(`Разворот ${d.spreadPx} px`);
  if (d.hasCover && d.coverPx) sizes.push(`обложка ${d.coverPx} px`);
  sizes.push('300 dpi', 'sRGB');
  const head = `Формат ${e(d.format)} · ${e(spreadsWord(d.spreads))}${d.spine != null ? ` · корешок ${e(d.spine)} мм` : ''}`;
  const rows = d.rows.map((r) => `<tr><td>${e(r.name)}</td><td>${e(r.what)}</td><td>${e(r.px)} · ${e(r.size)}</td><td>${e(r.status)}</td></tr>`).join('');
  const warn = d.warnings.length ? `<ul>${d.warnings.map((w) => `<li>${e(w)}</li>`).join('')}</ul>` : '<p>Предупреждений нет</p>';
  return `<!doctype html>
<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Паспорт заказа: ${e(d.title)}</title><style>${CSS}</style></head>
<body><main>
<div class="s">Паспорт заказа · ${e(d.at)}</div>
<h1>${e(d.title)}</h1>
<p class="s">Имя проекта: ${e(d.name)}${d.unchecked ? ` · Не проверено: ${d.unchecked}` : ''}</p>
<h2>Книга</h2>
<p>${head}<br>${sizes.map(e).join(' · ')}</p>
<h2>Файлы (${d.rows.length})</h2>
<table><tr><th>Имя</th><th>Что это</th><th>Размер</th><th>Проверка</th></tr>${rows}</table>
<h2>Предупреждения</h2>
${warn}
<h2>Что известно о приёме</h2>
<ul>${ACCEPT_LINES.map((l) => `<li>${e(l)}</li>`).join('')}</ul>
</main></body></html>
`;
}
