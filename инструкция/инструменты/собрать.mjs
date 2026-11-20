// Карта + темы → одна страница сборка/инструкция.html (читается в браузере, печатается в PDF).
// Запуск: node инструкция/инструменты/собрать.mjs
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, load } from './читать.mjs';

const { map, dict, topics, errors } = load();
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const inline = (s, ctx) => esc(s)
  .replace(/`([^`]+)`/g, '<code>$1</code>')
  .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
  .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, text, id) => {
    if (!ctx.num.has(id)) throw new Error(`Ссылка на несуществующую тему: ${id}`);
    return `<a href="#${id}">${text}</a>`;
  });

function md(body, ctx) {
  const out = [];
  const lines = body.split(/\r?\n/);
  let i = 0;
  while (i < lines.length) {
    const l = lines[i];
    if (!l.trim()) { i++; continue; }
    if (l.startsWith('## ')) { out.push(`<h3>${inline(l.slice(3), ctx)}</h3>`); i++; continue; }
    if (l.startsWith('|')) {
      const rows = [];
      while (i < lines.length && lines[i].startsWith('|')) { rows.push(lines[i]); i++; }
      const cells = (r) => r.replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
      const head = cells(rows[0]); const body2 = rows.slice(2).map(cells);
      out.push(`<div class="tw"><table><thead><tr>${head.map((c) => `<th>${inline(c, ctx)}</th>`).join('')}</tr></thead><tbody>${body2.map((r) => `<tr>${r.map((c) => `<td>${inline(c, ctx)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);
      continue;
    }
    if (/^\d+\.\s/.test(l)) {
      const items = [];
      while (i < lines.length && /^\d+\.\s/.test(lines[i])) { items.push(lines[i].replace(/^\d+\.\s/, '')); i++; }
      out.push(`<ol>${items.map((x) => `<li>${inline(x, ctx)}</li>`).join('')}</ol>`);
      continue;
    }
    if (/^-\s/.test(l)) {
      const items = [];
      while (i < lines.length && /^-\s/.test(lines[i])) { items.push(lines[i].slice(2)); i++; }
      out.push(`<ul>${items.map((x) => `<li>${inline(x, ctx)}</li>`).join('')}</ul>`);
      continue;
    }
    const para = [];
    while (i < lines.length && lines[i].trim() && !/^(##\s|\||\d+\.\s|-\s)/.test(lines[i])) { para.push(lines[i]); i++; }
    out.push(`<p>${para.map((x) => inline(x, ctx)).join('<br>')}</p>`);
  }
  return out.join('\n');
}

// Номера считает сборка: в файлах их нет
const num = new Map();
map.chapters.forEach((ch, ci) => ch.темы.forEach((t, ti) => num.set(t.id, `${ci}.${ti + 1}`)));
const ctx = { num };

const toc = map.chapters.map((ch, ci) => `<li><a href="#ch${ci}">${ci}. ${esc(ch.название)}</a><ol>${ch.темы.map((t) => `<li><a href="#${t.id}">${num.get(t.id)} ${esc(topics.get(t.id)?.meta['название'] ?? t.id)}</a></li>`).join('')}</ol></li>`).join('');

const body = map.chapters.map((ch, ci) => `<section class="ch"><h2 id="ch${ci}">${ci}. ${esc(ch.название)}</h2>${ch.темы.map((t) => {
  const tp = topics.get(t.id);
  return `<article id="${t.id}"><h3 class="tt">${num.get(t.id)} ${esc(tp.meta['название'])}</h3>${md(tp.body, ctx)}</article>`;
}).join('')}</section>`).join('');

const gl = Object.entries(dict).sort(([a], [b]) => a.localeCompare(b, 'ru'))
  .map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('');

const css = `:root{--bg:#fff;--fg:#1a1c20;--mut:#5b6068;--line:#d9dce1;--acc:#3E63DD;--code:#f1f2f4}
@media (prefers-color-scheme:dark){:root{--bg:#16181c;--fg:#e6e8ec;--mut:#9aa0aa;--line:#2c3036;--acc:#9EB1FF;--code:#22252a}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.6 system-ui,'Segoe UI',sans-serif}
main{max-width:46rem;margin:0 auto;padding:1rem}
h1{font-size:1.8rem;margin:1.5rem 0 .5rem}h2{font-size:1.4rem;margin:3rem 0 1rem;padding-top:1rem;border-top:2px solid var(--line)}
.tt{font-size:1.15rem;margin:2rem 0 .5rem}h3{font-size:1.05rem;margin:1.2rem 0 .3rem}
a{color:var(--acc)}code{background:var(--code);padding:0 .3em;border-radius:4px}
.tw{overflow-x:auto}table{border-collapse:collapse;margin:.6rem 0;width:100%}th,td{border:1px solid var(--line);padding:.35rem .6rem;text-align:left;vertical-align:top}th{background:var(--code)}
ol,ul{padding-left:1.4rem}li{margin:.2rem 0}nav ol{list-style:none;padding-left:1rem}nav>ol{padding-left:0}nav>ol>li{margin:.5rem 0}
dt{font-weight:600;margin-top:.6rem}dd{margin:0;color:var(--mut)}small{color:var(--mut)}
@media print{body{font-size:11pt}h2{break-before:page}article{break-inside:avoid-page}a{color:inherit;text-decoration:none}}`;

const html = `<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Инструкция: конструктор фотокниг</title><style>${css}</style></head><body><main>
<h1>Инструкция: конструктор фотокниг</h1><small>Собрано из тем автоматически. Номера ставит сборка.</small>
<nav aria-label="Содержание"><ol>${toc}<li><a href="#slovar">Приложение. Словарь</a></li></ol></nav>
${body}
<section class="ch"><h2 id="slovar">Приложение. Словарь</h2><dl>${gl}</dl></section>
</main></body></html>`;

fs.mkdirSync(path.join(ROOT, 'сборка'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'сборка', 'инструкция.html'), html, 'utf8');
console.log(`Собрано: ${num.size} тем, ${map.chapters.length} глав → инструкция/сборка/инструкция.html`);
