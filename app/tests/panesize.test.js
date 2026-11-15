// §38.1: размеры блоков экрана
import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitize, effective, limitDrag, load, save, KEY, DEFAULTS, LIMITS, MIN_MAIN, mainWidth } from '../src/ui/panesize.js';

const mem = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k), m }; };

test('умолчания равны токенам дизайн-системы', () => {
  assert.deepEqual(DEFAULTS, { panel: 296, props: 256, film: 122 });
  for (const k of Object.keys(LIMITS)) assert.equal(LIMITS[k][2], DEFAULTS[k]);
});

test('сохранённое: число вне пределов, мусор и нечисло — по умолчанию', () => {
  assert.deepEqual(sanitize({ panel: 300.4, props: 9999, film: 'x' }), { panel: 300, props: 256, film: 122 });
  assert.deepEqual(sanitize(null), DEFAULTS);
  assert.deepEqual(sanitize('{}'), DEFAULTS);
  assert.deepEqual(sanitize({ panel: NaN, props: -5 }), DEFAULTS);
});

test('перетаскивание: свои мин и макс, упор помечается', () => {
  const s = { ...DEFAULTS };
  assert.deepEqual(limitDrag('panel', 100, s, 1600), { value: 240, atMin: true, atMax: false });
  assert.deepEqual(limitDrag('panel', 900, s, 1600), { value: 420, atMin: false, atMax: true });
  assert.equal(limitDrag('film', 500, s, 1440).value, 220);
  assert.equal(limitDrag('film', 10, s, 1440).value, 100);
  assert.equal(limitDrag('props', 301.6, s, 1600).value, 302);
});

test('перетаскивание: холст между панелями не уже 480 px', () => {
  const s = { panel: 300, props: 300, film: 122 };
  const r = limitDrag('panel', 420, s, 1100);       // 1100 − 16 − 300 − 480 = 304
  assert.equal(r.value, 304);
  assert.equal(r.atMax, true);
  assert.ok(mainWidth({ ...s, panel: r.value }, 1100) >= MIN_MAIN);
  const tight = limitDrag('props', 400, { panel: 420, props: 220, film: 122 }, 1041);   // места нет совсем: остаётся минимум блока
  assert.equal(tight.value, 220);
});

test('узкое окно: сохранённые широкие панели временно заменяются умолчаниями, хранимое не трогаем', () => {
  const saved = { panel: 420, props: 400, film: 150 };
  const e = effective(saved, 1100);
  assert.equal(e.panel, 296);
  assert.equal(e.props, 256);
  assert.equal(e.film, 150, 'лента не зависит от ширины');
  assert.deepEqual(effective(saved, 1600), { panel: 420, props: 400, film: 150 });
  assert.deepEqual(saved, { panel: 420, props: 400, film: 150 });
});

test('хранилище: пишется разница с умолчаниями, всё по умолчанию — ключ убирается', () => {
  const st = mem();
  assert.equal(save(st, { ...DEFAULTS, panel: 340 }), true);
  assert.equal(st.m.get(KEY), '{"panel":340}');
  assert.deepEqual(load(st), { ...DEFAULTS, panel: 340 });
  save(st, { ...DEFAULTS });
  assert.equal(st.m.has(KEY), false);
});

test('хранилище недоступно или битое: без ошибки, умолчания', () => {
  const broken = { getItem() { throw new Error('нет доступа'); }, setItem() { throw new Error('нет'); }, removeItem() { throw new Error('нет'); } };
  assert.deepEqual(load(broken), DEFAULTS);
  assert.equal(save(broken, { ...DEFAULTS, film: 150 }), false);
  const st = mem(); st.setItem(KEY, '{не json');
  assert.deepEqual(load(st), DEFAULTS);
  assert.ok(!JSON.stringify([...st.m.values()]).includes('project'), 'в ключе нет данных проекта');
});
