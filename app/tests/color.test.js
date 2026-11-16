import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KEYS, RANGES, normalize, isNeutral, validateColor, channelTables, applyColor, histogram } from '../src/core/color.js';

const px = (r, g, b) => new Uint8ClampedArray([r, g, b, 200]);
const one = (v, r, g, b) => Array.from(applyColor(px(r, g, b), v));

test('ноль = без изменений: пустая запись и нули не обрабатываются', () => {
  assert.ok(isNeutral({})); assert.ok(isNeutral({ temp: 0, exp: 0 })); assert.ok(isNeutral(undefined));
  assert.deepEqual(normalize({ temp: 0, tint: 5, foo: 9 }), { tint: 5 });
  const d = new Uint8ClampedArray(Array.from({ length: 4000 }, (_, i) => (i * 37) % 256));
  const before = Array.from(d);
  applyColor(d, {}); assert.deepEqual(Array.from(d), before);
  applyColor(d, { sat: 0 }); assert.deepEqual(Array.from(d), before);
});

test('границы: чёрный и белый на месте при любых значениях, значения 0…255, альфа цела', () => {
  for (const k of ['temp', 'tint', 'con', 'hi', 'sh', 'vib', 'sat']) {
    for (const x of [-100, 100]) {
      const d = new Uint8ClampedArray([0, 0, 0, 77, 255, 255, 255, 77]);
      applyColor(d, { [k]: x });
      assert.equal(d[3], 77); assert.equal(d[7], 77);
      assert.ok(d.every((n) => n >= 0 && n <= 255));
    }
  }
  assert.deepEqual(one({ con: 100, hi: 100, sh: -100 }, 0, 0, 0).slice(0, 3), [0, 0, 0]);
  assert.deepEqual(one({ con: -100, hi: -100, sh: 100 }, 255, 255, 255).slice(0, 3), [255, 255, 255]);
});

test('монотонность: таблицы каналов не убывают для крайних и смешанных значений', () => {
  const vals = [-100, -50, 0, 50, 100];
  for (const con of vals) for (const hi of vals) for (const sh of vals) for (const exp of [-2, 0, 2]) {
    for (const T of channelTables({ con, hi, sh, exp, temp: 100, tint: -100 })) {
      for (let i = 1; i < 256; i++) assert.ok(T[i] >= T[i - 1], `con ${con} hi ${hi} sh ${sh} exp ${exp} i ${i}`);
    }
  }
});

test('направления: экспозиция светлит, температура греет, оттенок розовит, контраст растягивает', () => {
  assert.ok(one({ exp: 1 }, 100, 100, 100)[0] > 100);
  assert.ok(one({ exp: -1 }, 100, 100, 100)[0] < 100);
  const warm = one({ temp: 100 }, 120, 120, 120); assert.ok(warm[0] > 120 && warm[2] < 120);
  const cold = one({ temp: -100 }, 120, 120, 120); assert.ok(cold[0] < 120 && cold[2] > 120);
  const pink = one({ tint: 100 }, 120, 120, 120); assert.ok(pink[1] < 120);
  assert.ok(one({ con: 100 }, 192, 192, 192)[0] > 192 && one({ con: 100 }, 64, 64, 64)[0] < 64);
  assert.ok(one({ sh: 100 }, 50, 50, 50)[0] > 50); assert.ok(one({ sh: -100 }, 50, 50, 50)[0] < 50);
  assert.ok(one({ hi: -100 }, 200, 200, 200)[0] < 200); assert.ok(one({ hi: 100 }, 200, 200, 200)[0] > 200);
});

test('баланс белого почти не меняет яркость серого', () => {
  const lum = (a) => 0.299 * a[0] + 0.587 * a[1] + 0.114 * a[2];
  for (const k of ['temp', 'tint']) for (const x of [-100, 100]) assert.ok(Math.abs(lum(one({ [k]: x }, 128, 128, 128)) - 128) < 12, `${k} ${x}`);
});

test('насыщенность: −100 даёт серый, серый не меняется; красочность сильнее у тусклых цветов', () => {
  const g = one({ sat: -100 }, 200, 80, 40); assert.ok(Math.max(...g.slice(0, 3)) - Math.min(...g.slice(0, 3)) <= 1);
  assert.deepEqual(one({ sat: 100 }, 90, 90, 90).slice(0, 3), [90, 90, 90]);
  assert.deepEqual(one({ vib: 100 }, 90, 90, 90).slice(0, 3), [90, 90, 90]);
  const chroma = (a) => Math.max(...a.slice(0, 3)) - Math.min(...a.slice(0, 3));
  const dull = one({ vib: 100 }, 130, 120, 110); const vivid = one({ vib: 100 }, 250, 20, 20);
  assert.ok(chroma(dull) / 20 > chroma(vivid) / 230, 'тусклый цвет растёт сильнее яркого');
});

test('проверка записи: неизвестный ключ, число вне диапазона, нецелое', () => {
  assert.deepEqual(validateColor({ temp: 10, exp: 0.5 }), []);
  assert.equal(validateColor({ foo: 1 })[0].message, 'неизвестный ползунок');
  assert.equal(validateColor({ temp: 101 })[0].message, 'число вне диапазона');
  assert.equal(validateColor({ exp: 2.5 })[0].message, 'число вне диапазона');
  assert.equal(validateColor({ temp: 1.5 })[0].message, 'число вне диапазона');
  assert.equal(validateColor({ temp: 'a' })[0].message, 'число вне диапазона');
  assert.equal(validateColor([1, 2])[0].message, 'запись цвета не объект');
  assert.deepEqual([...KEYS].sort(), Object.keys(RANGES).sort());
});

test('гистограмма: считает каналы и отсечение', () => {
  const d = new Uint8ClampedArray([0, 0, 0, 255, 255, 255, 255, 255, 10, 20, 30, 255, 10, 20, 30, 255]);
  const h = histogram(d);
  assert.equal(h.r[10], 2); assert.equal(h.g[20], 2); assert.equal(h.b[30], 2);
  assert.equal(h.clipLow, 0.25); assert.equal(h.clipHigh, 0.25);
});

import { createProject, validateProject, migrate, setPhotoColor, colorOf, SCHEMA, MIGRATIONS } from '../src/core/project.js';
import { stripUnknown } from '../src/core/savefile.js';
import { profile } from './helpers.js';

test('книга: схема 3, setPhotoColor пишет только ненулевое, пустая запись удаляется, исходник цел', () => {
  assert.equal(SCHEMA, 6); assert.ok(MIGRATIONS[5]);
  const base = { app: 'fotokniga', schema: 5, colors: undefined };
  const p1 = setPhotoColor(base, 'a|1|x', { temp: 10, tint: 0 });
  assert.deepEqual(p1.colors, { 'a|1|x': { temp: 10 } });
  assert.equal(base.colors, undefined);
  assert.deepEqual(colorOf(p1, 'a|1|x'), { temp: 10 });
  const p2 = setPhotoColor(p1, 'a|1|x', { temp: 0 });
  assert.equal('colors' in p2, false);
  assert.equal(colorOf(p2, 'a|1|x'), null);
});

test('книга: старая схема 2 переезжает без изменений данных, новее — только чтение; малая ссылка сохраняет colors', () => {
  const old = { app: 'fotokniga', schema: 2, title: 'x' };
  const m = migrate(old);
  assert.equal(m.ok, true); assert.equal(m.project.schema, 6); assert.equal(m.project.title, 'x');
  assert.equal(migrate({ app: 'fotokniga', schema: 3 }).ok, true);
  assert.equal(migrate({ app: 'fotokniga', schema: 4 }).ok, true);
  assert.equal(migrate({ app: 'fotokniga', schema: 7 }).readOnly, true);
  const kept = stripUnknown({ app: 'fotokniga', schema: 3, colors: { a: { temp: 5 } }, junk: 1, book: {}, spreads: [], cover: {} });
  assert.deepEqual(kept.colors, { a: { temp: 5 } }); assert.equal('junk' in kept, false);
});

test('открытие книги: неверная запись цвета — ошибка с путём, верная проходит', () => {
  const p = createProject(profile, { id: 'p1', now: '2026-11-16T12:00:00Z', spreads: 4 }).project;
  assert.equal(validateProject(p, profile).ok, true);
  assert.equal(validateProject(setPhotoColor(p, 'a', { temp: 20, exp: 0.5 }), profile).ok, true);
  const bad = validateProject({ ...p, colors: { a: { temp: 500 }, b: { zzz: 1 } } }, profile);
  assert.equal(bad.ok, false);
  assert.deepEqual(bad.errors.map((e) => e.path.join('.')).sort(), ['colors.a.temp', 'colors.b.zzz']);
  assert.equal(validateProject({ ...p, colors: [] }, profile).ok, false);
});

import { createStore } from '../src/ui/store.js';
import { spreadLayout } from '../src/core/layout.js';
import { placePhoto, chooseLayout } from '../src/core/edit.js';

test('раскладка: ячейка с фото несёт правку цвета, без правки поля нет', () => {
  let p = chooseLayout(createProject(profile, { id: 'p1', now: '2026-11-16T12:00:00Z', spreads: 1 }).project, profile, 0, 'two-pages', '2026-11-16T12:00:00Z').project;
  const cell = p.spreads[0].grid.cells[0];
  const r = placePhoto(p, 0, cell.id, 'a|1|x');
  assert.ok(r.ok, JSON.stringify(r));
  p = r.project;
  const meta = () => ({ w: 6000, h: 4000 });
  assert.equal(spreadLayout(p, profile, 0, meta).cells[0].color, undefined);
  const withColor = setPhotoColor(p, 'a|1|x', { exp: 0.5 });
  assert.deepEqual(spreadLayout(withColor, profile, 0, meta).cells[0].color, { exp: 0.5 });
});

test('«Отменить» шага цвета оставляет ячейку выбранной, обычные шаги выбор сбрасывают', () => {
  const st = createStore({ a: 1, spreads: [{}] });
  st.patch({ sel: 'c1' });
  st.commit({ a: 2, spreads: [{}] }, { keepSel: true });
  st.patch({ sel: 'c2' });
  st.commit({ a: 3, spreads: [{}] });
  st.undo(); assert.equal(st.get().sel, null);
  st.patch({ sel: 'c2' });
  st.undo(); assert.equal(st.get().sel, 'c1');
  st.redo(); assert.equal(st.get().project.a, 2);
});
