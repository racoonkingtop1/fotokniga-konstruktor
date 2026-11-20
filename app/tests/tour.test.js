import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import {
  TOUR_KEY, TIP_MAX, STEPS_DESKTOP, STEPS_PHONE, stepsFor, storageWorks, readTour, writeTour, shouldAsk,
  advance, keyAction, endValue, layoutStep, placePop,
} from '../src/core/tour.js';
import { createStore } from '../src/ui/store.js';
import { buildSample } from '../src/core/sample.js';
import { profile } from './helpers.js';

const require = createRequire(import.meta.url);
const TIPS = require('../../design/tips.js');
const md = readFileSync(new URL('../../ЛОГИКА_этап1.md', import.meta.url), 'utf8');

// Хранилище браузера: исправное, пустое или запрещённое.
const mem = (init = {}) => { const m = { ...init }; return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: (k) => { delete m[k]; }, m }; };
const broken = { getItem() { throw new Error('нет'); }, setItem() { throw new Error('нет'); }, removeItem() { throw new Error('нет'); } };
const readonlyStore = { getItem: () => null, setItem() { throw new Error('quota'); }, removeItem() {} };

test('вопрос: один раз — без записи в хранилище спрашиваем, с записью нет', () => {
  assert.equal(shouldAsk({ storage: mem() }), true);
  assert.equal(shouldAsk({ storage: mem({ [TOUR_KEY]: 'done' }) }), false);
  assert.equal(shouldAsk({ storage: mem({ [TOUR_KEY]: 'skipped' }) }), false);
});

test('вопрос: чужое значение записи не считается ответом, но вопрос повторится', () => {
  assert.equal(readTour(mem({ [TOUR_KEY]: 'что-то' })), null);
  assert.equal(shouldAsk({ storage: mem({ [TOUR_KEY]: 'что-то' }) }), true);
});

test('вопрос: не на главной, не при открытом окне, не во время тура, не дважды за сеанс', () => {
  const storage = mem();
  assert.equal(shouldAsk({ storage, first: true }), false);
  assert.equal(shouldAsk({ storage, busy: true }), false);
  assert.equal(shouldAsk({ storage, tourOn: true }), false);
  assert.equal(shouldAsk({ storage, asked: true }), false);
});

test('вопрос: хранилище недоступно или не пишет — не спрашиваем сами', () => {
  assert.equal(storageWorks(broken), false);
  assert.equal(storageWorks(readonlyStore), false);
  assert.equal(shouldAsk({ storage: broken }), false);
  assert.equal(shouldAsk({ storage: readonlyStore }), false);
  assert.equal(storageWorks(mem()), true);
});

test('проба хранилища не оставляет следов', () => {
  const s = mem();
  storageWorks(s);
  assert.deepEqual(s.m, {});
});

test('запись: «Не сейчас» и «Пропустить» = skipped, «Готово» = done', () => {
  assert.equal(endValue('done'), 'done');
  assert.equal(endValue('skip'), 'skipped');
  assert.equal(endValue('anything'), 'skipped');
  const s = mem();
  assert.equal(writeTour(s, endValue('skip')), true);
  assert.equal(readTour(s), 'skipped');
  assert.equal(writeTour(s, endValue('done')), true);
  assert.equal(readTour(s), 'done');
});

test('запись: странное значение не пишется; запрет записи не ломает тур', () => {
  const s = mem();
  assert.equal(writeTour(s, 'maybe'), false);
  assert.deepEqual(s.m, {});
  assert.equal(writeTour(broken, 'done'), false);
  assert.equal(readTour(broken), null);
});

test('счётчик: вперёд до последнего шага, дальше конец; назад не уходит ниже первого', () => {
  const n = STEPS_DESKTOP.length;
  assert.equal(n, 6);
  let i = 0;
  for (let k = 1; k < n; k++) { const r = advance(i, n, 1); assert.deepEqual(r, { end: null, i: k }); i = r.i; }
  assert.deepEqual(advance(i, n, 1), { end: 'done', i: n - 1 });
  assert.deepEqual(advance(0, n, -1), { end: null, i: 0 });
  assert.deepEqual(advance(3, n, -1), { end: null, i: 2 });
});

test('счётчик: на телефоне четыре шага, набор зависит от ширины', () => {
  assert.equal(STEPS_PHONE.length, 4);
  assert.equal(stepsFor(true), STEPS_PHONE);
  assert.equal(stepsFor(false), STEPS_DESKTOP);
  assert.deepEqual(advance(3, 4, 1), { end: 'done', i: 3 });
});

test('клавиши: Enter и → вперёд, ← назад, Esc выход, остальные не нужны', () => {
  assert.equal(keyAction('Enter'), 'next');
  assert.equal(keyAction('ArrowRight'), 'next');
  assert.equal(keyAction('ArrowLeft'), 'prev');
  assert.equal(keyAction('Escape'), 'skip');
  assert.equal(keyAction('a'), null);
  assert.equal(keyAction('Tab'), null);
});

test('шаги: заголовки, подсказки до 100 знаков, у последнего шага «Готово»', () => {
  for (const set of [STEPS_DESKTOP, STEPS_PHONE]) {
    for (const s of set) {
      assert.ok(s.t && s.items.length >= 1 && s.items.length <= 4, s.t);
      for (const x of s.items) assert.ok(x.t.length <= TIP_MAX, `${x.t.length}: ${x.t}`);
    }
    assert.equal(set.filter((s) => s.last).length, 1);
    assert.equal(set.at(-1).last, true);
  }
});

test('шаги: заголовки на компьютере совпадают с таблицей §24.3', () => {
  const sec = md.slice(md.indexOf('### 24.3'), md.indexOf('### 24.4'));
  STEPS_DESKTOP.forEach((s, k) => assert.ok(sec.includes(`| ${k + 1} | ${s.t} |`), `§24.3: ${s.t}`));
});

const R = (x, y, w, h) => ({ x, y, w, h });

test('цели: несколько блоков — вырезы с номерами, номер = пункт в окошке', () => {
  const rects = { '.rail .head .btn': R(10, 10, 30, 30), '.rail .ph .mark': R(10, 100, 20, 20), '[data-tour=auto]': R(10, 500, 200, 30) };
  const lay = layoutStep(STEPS_DESKTOP[0], (sel) => rects[sel] ?? null);
  assert.equal(lay.boxes.length, 3);
  assert.deepEqual(lay.marks.map((m) => m.n), [1, 2, 3]);
  assert.deepEqual(lay.listed.map((x) => x.n), [1, 2, 3]);
});

test('цели: один блок на шаге — без номера', () => {
  const lay = layoutStep({ t: 'Один', items: [{ t: 'Только одна цель', target: '[data-tour=help]' }] }, () => R(900, 10, 32, 32));
  assert.equal(lay.boxes.length, 1);
  assert.deepEqual(lay.marks, []);
  assert.equal(lay.listed[0].n, null);
});

test('цели: общий вырез шага (вкладки) — без номеров, значки в списке остаются', () => {
  const lay = layoutStep(STEPS_DESKTOP[2], (sel) => (sel === '.ltabs' ? R(0, 0, 200, 44) : null));
  assert.equal(lay.boxes.length, 1);
  assert.deepEqual(lay.marks, []);
  assert.deepEqual(lay.listed.map((x) => x.icon), ['layout', 'text', 'bg', 'book']);
});

test('нет цели: подсказка остаётся без номера и выреза, шаг не пропускается', () => {
  const rects = { '.main .spread': R(300, 80, 800, 400) };   // правой панели нет
  const lay = layoutStep(STEPS_DESKTOP[1], (sel) => rects[sel] ?? null);
  assert.equal(lay.boxes.length, 1);
  assert.equal(lay.listed.length, 2);
  assert.equal(lay.listed[1].gone, true);
  assert.equal(lay.listed[1].n, null);
  assert.equal(lay.listed[0].n, 1);
});

test('нет ни одной цели: окошко по центру без выреза', () => {
  const lay = layoutStep(STEPS_DESKTOP[4], () => null);
  assert.equal(lay.boxes.length, 0);
  assert.equal(lay.listed.length, 4);
  const p = placePop(lay.boxes, { w: 340, h: 200 }, { w: 1440, h: 900 });
  assert.deepEqual(p, { left: 550, top: 350, side: 'center' });
});

const V = { w: 1440, h: 900 }, P = { w: 340, h: 220 };
const inside = (p) => p.left >= 8 && p.top >= 8 && p.left + P.w <= V.w - 8 && p.top + P.h <= V.h - 8;
const overlaps = (p, r) => p.left < r.x + r.w && p.left + P.w > r.x && p.top < r.y + r.h && p.top + P.h > r.y;

test('окошко: рядом с целью с заказанной стороны, в пределах экрана, цель не закрывает', () => {
  const r = R(20, 100, 40, 40);
  const p = placePop([r], P, V, 'right');
  assert.equal(p.side, 'right');
  assert.ok(inside(p) && !overlaps(p, r));
  const q = placePop([R(600, 20, 200, 40)], P, V, 'bottom');
  assert.equal(q.side, 'bottom');
  assert.ok(inside(q));
});

test('окошко: нет места с нужной стороны — берётся другая', () => {
  const r = R(1380, 100, 40, 40);   // у правого края
  const p = placePop([r], P, V, 'right');
  assert.notEqual(p.side, 'right');
  assert.ok(inside(p) && !overlaps(p, r));
});

test('окошко: не выходит за экран при любых положениях цели', () => {
  for (const [x, y, w, h] of [[0, 0, 40, 40], [1400, 0, 40, 40], [0, 860, 40, 40], [1400, 860, 40, 40], [700, 450, 40, 40], [0, 0, 1440, 900], [100, 600, 1200, 280]]) {
    for (const side of ['right', 'left', 'top', 'bottom']) assert.ok(inside(placePop([R(x, y, w, h)], P, V, side)), `${x},${y},${w},${h} ${side}`);
  }
});

test('окошко: цель на весь экран — окошко внутри цели, но в пределах экрана', () => {
  const p = placePop([R(0, 0, 1440, 900)], P, V, 'bottom');
  assert.equal(p.side, 'inside');
  assert.ok(inside(p));
});

test('окошко: узкий экран, окошко шире места — не уходит левее поля', () => {
  const p = placePop([R(10, 10, 20, 20)], { w: 340, h: 200 }, { w: 320, h: 600 }, 'bottom');
  assert.ok(p.left >= 8 && p.top >= 8);
});

test('подсказка «tour» есть в tips.js и в таблице §17.3', () => {
  assert.ok(TIPS.tour && TIPS.tour[0]);
  assert.ok(md.includes('| `tour` |') || /\|\s*tour\s*\|/.test(md), 'нет строки tour в §17.3');
});

test('тур ничего не меняет в книге: проект и история отмены те же', () => {
  const store = createStore(buildSample(profile));
  const before = { project: store.get().project, undo: store.canUndo(), redo: store.canRedo() };
  // Весь ход тура на уровне логики: идём вперёд до конца и назад, считаем раскладку на пустой вёрстке.
  let i = 0;
  for (let k = 0; k < 8; k++) { layoutStep(STEPS_DESKTOP[i], () => null); const r = advance(i, 6, 1); if (r.end) break; i = r.i; }
  for (let k = 0; k < 8; k++) i = advance(i, 6, -1).i;
  const after = { project: store.get().project, undo: store.canUndo(), redo: store.canRedo() };
  assert.equal(after.project, before.project);
  assert.deepEqual([after.undo, after.redo], [before.undo, before.redo]);
});

test('окошко: несколько целей — выбирается место, где закрыты не все вырезы', () => {
  const big = R(250, 60, 800, 700), panel = R(1060, 60, 240, 700);   // разворот и панель занимают почти весь экран 1100
  const v = { w: 1320, h: 800 };
  const p = placePop([big, panel], P, v, 'bottom');
  const inV = p.left >= 8 && p.top >= 8 && p.left + P.w <= v.w - 8 && p.top + P.h <= v.h - 8;
  assert.ok(inV);
  assert.ok(!overlaps(p, panel) || !overlaps(p, big), 'окошко закрывает оба выреза');
});

test('окошко: есть угол экрана без вырезов — окошко туда, а не на цель', () => {
  const a = R(0, 0, 1440, 700);   // сверху почти всё, снизу полоса
  const p = placePop([a], P, V, 'bottom');
  assert.ok(!overlaps(p, { x: a.x - 4, y: a.y - 4, w: a.w + 8, h: a.h + 8 }) || p.side === 'inside');
  assert.ok(inside(p));
});

test('§49: в шагах названы новые возможности', () => {
  const all = STEPS_DESKTOP.flatMap((s) => s.items.map((x) => x.t)).join(' | ');
  for (const w of ['Собрать автоматически', 'Одна на разворот', 'потяните, чтобы переставить', 'дублирует', 'Листать книгу', 'поделиться', 'Настройки', 'клавиши', 'RAW', 'Края панелей']) assert.ok(all.includes(w), w);
});

test('§49: у каждой цели с data-tour есть метка в разметке приложения', async () => {
  const { readFileSync } = await import('node:fs');
  const src = ['../src/ui/main.js', '../src/ui/html.js', '../src/ui/savedlg.js'].map((f) => readFileSync(new URL(f, import.meta.url), 'utf8')).join(' | ');
  const names = new Set(STEPS_DESKTOP.flatMap((s) => s.items.map((x) => x.target?.match(/data-tour=(\w+)/)?.[1]).filter(Boolean)));
  assert.ok(names.size >= 7);
  for (const n of names) assert.ok(src.includes(`data-tour="${n}"`) || src.includes(`tour: '${n}'`), `нет метки ${n}`);
});
