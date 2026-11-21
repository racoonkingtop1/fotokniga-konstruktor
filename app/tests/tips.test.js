import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const TIPS = require('../../design/tips.js');
const { placeTip } = require('../../design/tooltip.js');
const md = readFileSync(new URL('../../ЛОГИКА_этап1.md', import.meta.url), 'utf8');
const canvas = readFileSync(new URL('../../design/canvas.js', import.meta.url), 'utf8');

const V = { w: 1440, h: 900 };
const R = (left, top, w = 32, h = 32) => ({ left, top, right: left + w, bottom: top + h, width: w, height: h });
const S = { w: 200, h: 40 };

test('подсказка: по умолчанию под элементом, по центру', () => {
  const p = placeTip(R(600, 100), S, V);
  assert.equal(p.side, 'bottom');
  assert.equal(p.top, 100 + 32 + 8);
  assert.equal(p.left, 600 + 16 - 100);
});

test('подсказка: у нижнего края переворачивается наверх, у верхнего — вниз', () => {
  assert.equal(placeTip(R(600, 880), S, V).side, 'top');
  assert.equal(placeTip(R(600, 880), S, V).top, 880 - 8 - 40);
  assert.equal(placeTip(R(600, 4), S, V, 'top').side, 'bottom');
});

test('подсказка: просили сверху и место есть — сверху', () => {
  const p = placeTip(R(600, 500), S, V, 'top');
  assert.equal(p.side, 'top');
  assert.equal(p.top, 500 - 8 - 40);
});

test('подсказка: от краёв окна не ближе 8 пикселей', () => {
  assert.equal(placeTip(R(0, 100), S, V).left, 8);
  assert.equal(placeTip(R(1420, 100), S, V).left, 1440 - 200 - 8);
  assert.ok(placeTip(R(10, 2, 20, 20), { w: 200, h: 3000 }, V).top >= 8);
});

test('подсказка: узкий экран 320 — вся внутри окна', () => {
  const v = { w: 320, h: 640 };
  for (const x of [0, 100, 288]) {
    const p = placeTip(R(x, 300), { w: 260, h: 60 }, v);
    assert.ok(p.left >= 8 && p.left + 260 <= 320 - 8, String(p.left));
  }
});

const rows = [...md.slice(md.indexOf('<!-- tips:start -->'), md.indexOf('<!-- tips:end -->')).matchAll(/^\| `([\w-]+)` \| (.+?) \| (.+) \|$/gm)];

test('каталог подсказок: таблица в логике §17.3 совпадает с design/tips.js (ключ, где, текст)', () => {
  const inMd = new Map(rows.map((m) => [m[1], [m[2], m[3]]]));
  assert.equal(inMd.size, rows.length, 'ключи в таблице не повторяются');
  assert.deepEqual([...inMd.keys()].sort(), Object.keys(TIPS).sort());
  for (const [k, [text, key, where]] of Object.entries(TIPS)) {
    assert.deepEqual(inMd.get(k), [where, key ? `${text} · ${key}` : text], k);
  }
});

test('каталог подсказок: короткие, без «Нажмите», сочетания только из договорённых', () => {
  const allowed = new Set(['', 'Ctrl+Z', 'Ctrl+Y', 'Ctrl+S', 'Ctrl+D', 'Enter', 'Delete', 'Esc', 'Home', 'End', '←', '→', 'Пробел', '?', 'F']);
  for (const [k, [text, key]] of Object.entries(TIPS)) {
    assert.ok(text.length <= 90, `${k}: ${text.length} знаков`);
    assert.ok(!/нажмите/i.test(text), k);
    assert.ok(allowed.has(key), `${k}: сочетание ${key}`);
    assert.ok(!text.includes('"'), `${k}: кавычки ломают разметку`);
  }
});

test('холст: каждый ключ каталога где-то использован, а используемые ключи существуют', () => {
  const used = new Set([...canvas.matchAll(/(?:tip|help|btn|lblh)\(\s*(?:'[\w-]+'\s*,\s*)?'([\w-]+)'/g)].map((m) => m[1]));
  for (const m of canvas.matchAll(/\['(?:tab-\w+)'\]|'(tab-\w+)'/g)) if (m[1]) used.add(m[1]);
  for (const k of ['lv-error', 'lv-warn', 'lv-tip', 'q-good', 'q-mid', 'q-low', 'q-blur', 'save-state', 'save-state-file', 'save-state-err', 'dot-warn', 'dot-bad',
    // ключи, которые холст собирает из шаблона (дом проекта, ЛОГИКА §51)
    'save-quick-folder', 'save-quick-browser', 'save-quick-cloud', 'save-quick-download', 'save-state-folder', 'save-state-access', 'save-state-cloud',
    ]) used.add(k);
  const missing = Object.keys(TIPS).filter((k) => !used.has(k) && !canvas.includes(`'${k}'`) && !canvas.includes(`"${k}"`));
  assert.deepEqual(missing, [], 'ключи каталога, которых нет на холсте');
  for (const m of canvas.matchAll(/\btip\('([\w-]+)'/g)) assert.ok(TIPS[m[1]], `на холсте нет в каталоге: ${m[1]}`);
});
