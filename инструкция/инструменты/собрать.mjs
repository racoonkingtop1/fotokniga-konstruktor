// Карта + темы → app/help/index.html: страница инструкции внутри приложения (ЛОГИКА §57). Читается без сети, печатается в PDF.
// Запуск: node инструкция/инструменты/собрать.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROOT, PROJECT, load } from './читать.mjs';

export function build() {
const { map, dict, topics, errors } = load();
const relSrc = fs.readFileSync(path.join(PROJECT, 'app', 'src', 'core', 'releases.js'), 'utf8');
const VERSION = relSrc.match(/v:\s*'([^']+)'/)[1];
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const inline = (s, ctx) => esc(s)
  .replace(/`([^`]+)`/g, '<code>$1</code>')
  .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
  .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, text, id) => {
    if (!ctx.num.has(id)) throw new Error(`Ссылка на несуществующую тему: ${id}`);
    return `<a href="#${id}">${text}</a>`;
  });

const B64 = (p) => fs.readFileSync(p).toString('base64');
const callouts = fs.existsSync(path.join(ROOT, 'экраны', 'выноски.json')) ? JSON.parse(fs.readFileSync(path.join(ROOT, 'экраны', 'выноски.json'), 'utf8')) : {};
function figure(alt, kind, name, ctx) {
  const n = (ctx.figs = (ctx.figs ?? 0) + 1);
  if (kind === 'схема') {
    const svg = fs.readFileSync(path.join(ROOT, 'экраны', 'схемы', name + '.svg'), 'utf8').replace(/^<\?xml[^>]*>\s*/, '');
    return `<figure class="fg">${svg}<figcaption>Схема ${n}. ${esc(alt)}</figcaption></figure>`;
  }
  const file = path.join(ROOT, 'экраны', 'снимки', name + '.png');
  const c = callouts[name];
  const dots = c ? c.точки.map((p) => `<span class="dot" style="left:${p.x * 100}%;top:${p.y * 100}%">${p.n}</span>`).join('') : '';
  const legend = c ? `<ol class="lg">${c.точки.map((p) => `<li value="${p.n}">${esc(p.текст)}</li>`).join('')}</ol>` : '';
  return `<figure class="fg"><div class="im"><img src="data:image/png;base64,${B64(file)}" alt="${esc(alt)}" loading="lazy">${dots}</div><figcaption>Рисунок ${n}. ${esc(alt)}</figcaption>${legend}</figure>`;
}

function md(body, ctx) {
  const out = [];
  const lines = body.split(/\r?\n/);
  let i = 0;
  while (i < lines.length) {
    const l = lines[i];
    if (!l.trim()) { i++; continue; }
    const fig = l.match(/^!\[([^\]]*)\]\((снимок|схема):([^)]+)\)\s*$/);
    if (fig) { out.push(figure(fig[1], fig[2], fig[3], ctx)); i++; continue; }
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
  ctx.figs = 0;
  return `<article id="${t.id}"><h3 class="tt">${num.get(t.id)} ${esc(tp.meta['название'])}</h3>${md(tp.body, ctx)}</article>`;
}).join('')}</section>`).join('');

const gl = Object.entries(dict).sort(([a], [b]) => a.localeCompare(b, 'ru'))
  .map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('');

const css = `:root{--bg:#fff;--fg:#1a1c20;--mut:#5b6068;--line:#d9dce1;--acc:#3E63DD;--code:#f1f2f4}
@media (prefers-color-scheme:dark){:root{--bg:#16181c;--fg:#e6e8ec;--mut:#9aa0aa;--line:#2c3036;--acc:#9EB1FF;--code:#22252a}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.6 system-ui,'Segoe UI',sans-serif}
main{max-width:46rem;margin:0 auto;padding:1rem}
@media (max-width:999px){nav ol ol{display:none}nav{padding:0 1rem}}
@media (min-width:1000px){body{display:grid;grid-template-columns:19rem 1fr}nav{position:sticky;top:0;align-self:start;max-height:100vh;overflow:auto;padding:1rem;border-right:1px solid var(--line)}body>main{margin:0;max-width:50rem;padding:1rem 2rem}}
h1{font-size:1.8rem;margin:1.5rem 0 .5rem}h2{font-size:1.4rem;margin:3rem 0 1rem;padding-top:1rem;border-top:2px solid var(--line)}
.tt{font-size:1.15rem;margin:2rem 0 .5rem}h3{font-size:1.05rem;margin:1.2rem 0 .3rem}
a{color:var(--acc)}code{background:var(--code);padding:0 .3em;border-radius:4px}
.tw{overflow-x:auto}table{border-collapse:collapse;margin:.6rem 0;width:100%}th,td{border:1px solid var(--line);padding:.35rem .6rem;text-align:left;vertical-align:top}th{background:var(--code)}
ol,ul{padding-left:1.4rem}li{margin:.2rem 0}nav ol{list-style:none;padding-left:1rem}nav>ol{padding-left:0}nav>ol>li{margin:.5rem 0}
.fg{margin:1rem 0}.fg svg{width:100%;height:auto;display:block;max-width:40rem}.fg figcaption{color:var(--mut);font-size:.9rem;margin:.3rem 0}
.im{position:relative;display:inline-block;max-width:100%;border:1px solid var(--line);border-radius:6px;overflow:hidden}.im img{display:block;max-width:100%;height:auto}
.dot{position:absolute;transform:translate(-50%,-50%);width:1.5rem;height:1.5rem;border-radius:50%;background:var(--acc);color:var(--bg);font-weight:700;font-size:.85rem;display:grid;place-items:center;box-shadow:0 0 0 2px var(--bg)}
.lg{margin:.3rem 0;font-size:.95rem}
dt{font-weight:600;margin-top:.6rem}dd{margin:0;color:var(--mut)}small{color:var(--mut)}
@media print{body{font-size:11pt}h2{break-before:page}article{break-inside:avoid-page}a{color:inherit;text-decoration:none}}`;

const html = `<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Инструкция · версия ${VERSION}</title><style>${css}</style></head><body>
<nav aria-label="Содержание"><ol>${toc}<li><a href="#slovar">Приложение. Словарь</a></li></ol></nav><main>
<h1>Инструкция: конструктор фотокниг</h1><small>Версия приложения ${VERSION}. Страница собрана из тем автоматически.</small>
${body}
<section class="ch"><h2 id="slovar">Приложение. Словарь</h2><dl>${gl}</dl></section>
</main></body></html>`;

return { html, topics: num.size, chapters: map.chapters.length, version: VERSION };
}

const OUT = path.join(PROJECT, 'app', 'help', 'index.html');
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  try {
    const r = build();
    fs.mkdirSync(path.dirname(OUT), { recursive: true });
    fs.writeFileSync(OUT, r.html, 'utf8');
    console.log(`Собрано: ${r.topics} тем, ${r.chapters} глав → app/help/index.html (версия ${r.version})`);
  } catch (e) { console.error(e.message); process.exit(1); }
}
