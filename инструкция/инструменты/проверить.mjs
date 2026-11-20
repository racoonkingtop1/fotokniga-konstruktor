// Проверки целостности инструкции. Запуск: node инструкция/инструменты/проверить.mjs
// Ошибка (красное) → код выхода 1. Замечание (жёлтое) → показывается, выход 0.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, PROJECT, load } from './читать.mjs';

const { map, dict, topics, files, errors } = load();
const err = [...errors];
const warn = [];

const read = (p) => fs.readFileSync(p, 'utf8');
const walkJs = (d, acc = []) => {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) { if (e.name !== 'vendor' && e.name !== 'tests') walkJs(p, acc); } else if (/\.(js|html)$/.test(e.name)) acc.push(p);
  }
  return acc;
};

// 1. Карта ↔ файлы
const inMap = new Set();
for (const ch of map.chapters) for (const t of ch.темы) {
  inMap.add(t.id);
  if (!topics.has(t.id)) err.push(`карта: тема ${t.id} без файла`);
  else if (topics.get(t.id).rel !== t.файл) err.push(`карта: ${t.id} указывает на ${t.файл}, файл лежит в ${topics.get(t.id).rel}`);
}
for (const id of topics.keys()) if (!inMap.has(id)) err.push(`тема ${id} не включена в карту`);

// 2. Шапка, словарь, источники
const logic = read(path.join(PROJECT, 'ЛОГИКА_этап1.md'));
const heads = new Set();
for (const m of logic.matchAll(/^#{2,4}\s+§?(\d+(?:\.\d+)*)[.\s]/gm)) heads.add(m[1]);
const KINDS = new Set(['задача', 'концепция', 'справка', 'если-не-так']);
for (const [id, t] of topics) {
  const m = t.meta;
  for (const k of ['вид', 'название', 'источники', 'проверено']) if (!m[k] || (Array.isArray(m[k]) && !m[k].length)) err.push(`${id}: нет поля «${k}»`);
  if (m['вид'] && !KINDS.has(m['вид'])) err.push(`${id}: вид «${m['вид']}» не из списка`);
  for (const term of m['термины'] ?? []) if (!(term in dict)) err.push(`${id}: термин «${term}» не в словаре`);
  for (const s of m['источники'] ?? []) {
    const mm = s.match(/^ЛОГИКА §(\d+(?:\.\d+)*)$/);
    if (mm && !heads.has(mm[1])) err.push(`${id}: источник «${s}» не найден в ЛОГИКА_этап1.md`);
  }
}

// 3. Ссылки между темами
for (const [id, t] of topics) {
  for (const m of t.body.matchAll(/\]\(([^):]+)\)/g)) if (!topics.has(m[1])) err.push(`${id}: ссылка на несуществующую тему ${m[1]}`);
}

// 3б. Рисунки: файл есть; снимок не старше правок в приложении
const newest = (d) => { let m = 0; for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); m = Math.max(m, e.isDirectory() ? (e.name === 'vendor' ? 0 : newest(p)) : fs.statSync(p).mtimeMs); } return m; };
const appNewest = Math.max(newest(path.join(PROJECT, 'app', 'src')), newest(path.join(PROJECT, 'design')), fs.statSync(path.join(PROJECT, 'app', 'app.css')).mtimeMs);
const used = new Set();
for (const [id, t] of topics) {
  for (const m of t.body.matchAll(/^!\[[^\]]*\]\((снимок|схема):([^)]+)\)\s*$/gm)) {
    const f = path.join(ROOT, 'экраны', m[1] === 'снимок' ? 'снимки' : 'схемы', m[2] + (m[1] === 'снимок' ? '.png' : '.svg'));
    used.add(f);
    if (!fs.existsSync(f)) { err.push(`${id}: нет рисунка ${m[1]}:${m[2]}`); continue; }
    if (m[1] === 'снимок' && fs.statSync(f).mtimeMs < appNewest) warn.push(`${id}: снимок ${m[2]} старше правок в приложении, пересними (снять.mjs)`);
  }
}
for (const f of fs.readdirSync(path.join(ROOT, 'экраны', 'снимки'))) if (!used.has(path.join(ROOT, 'экраны', 'снимки', f))) warn.push(`снимок ${f} не используется ни в одной теме`);
for (const f of fs.readdirSync(path.join(ROOT, 'экраны', 'схемы'))) if (!used.has(path.join(ROOT, 'экраны', 'схемы', f))) warn.push(`схема ${f} не используется ни в одной теме`);

// 4. Язык (ЯЗЫК.md, раздел 3)
const BAD = ['стоит отметить', 'важно понимать', 'давайте разберёмся', 'в современном мире', 'интуитивн', 'бесшовн', 'легко и быстро', 'мощный', 'таким образом', 'в заключение', 'подводя итог', 'осуществить', 'в рамках', 'данный ', 'не просто'];
for (const [id, t] of topics) {
  const low = t.body.toLowerCase();
  for (const w of BAD) if (low.includes(w)) warn.push(`${id}: оборот «${w.trim()}» (ЯЗЫК.md)`);
  if (/[\u{1F300}-\u{1FAFF}]/u.test(t.body)) warn.push(`${id}: эмодзи`);
  // шаг длиннее двух предложений
  for (const line of t.body.split(/\r?\n/)) {
    if (!/^\d+\.\s/.test(line)) continue;
    const sentences = line.replace(/^\d+\.\s/, '').replace(/«[^»]*»/g, 'X').split(/[.!?](?:\s|$)/).filter((x) => x.trim());
    if (sentences.length > 2) warn.push(`${id}: шаг длиннее двух предложений: «${line.slice(0, 60)}…»`);
  }
}

// 5. Названия на экране: каждое «…» должно встретиться в приложении, в подсказках или хотя бы в логике
const appText = [...walkJs(path.join(PROJECT, 'app', 'src')), path.join(PROJECT, 'design', 'tips.js'), path.join(PROJECT, 'app', 'index.html')].map(read).join('\n').toLowerCase();
const logicLow = logic.toLowerCase();
const seen = new Set();
const norm = (s) => s.replace(/[….]+$/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
for (const [id, t] of topics) {
  for (const m of t.body.matchAll(/«([^»]{2,80})»/g)) {
    const q = norm(m[1]);
    const key = id + '|' + q;
    if (seen.has(key)) continue; seen.add(key);
    if (appText.includes(q)) continue;
    if (logicLow.includes(q)) warn.push(`${id}: «${m[1]}» есть только в логике, в приложении не найдено`);
    else err.push(`${id}: «${m[1]}» нет ни в приложении, ни в логике`);
  }
}

const c = (n) => (n ? '\x1b[31m' : '\x1b[32m');
console.log(`Тем: ${topics.size}, глав: ${map.chapters.length}, файлов: ${files.length}`);
for (const w of warn) console.log('\x1b[33mзамечание\x1b[0m', w);
for (const e of err) console.log('\x1b[31mошибка\x1b[0m', e);
console.log(`${c(err.length)}Ошибок: ${err.length}\x1b[0m, замечаний: ${warn.length}`);
process.exit(err.length ? 1 : 0);
