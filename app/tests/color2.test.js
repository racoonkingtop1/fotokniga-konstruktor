// Цветокоррекция, расширение набора (ЛОГИКА §40.9): Белые/Чёрные, Ч/Б, тонирование, Виньетка, Чёткость, стили, «Авто».
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KEYS, validateColor, channelTables, applyColor, STYLES, matchStyle, autoValues, normalize } from '../src/core/color.js';

const gray = (n, v) => { const d = new Uint8ClampedArray(n * 4); for (let i = 0; i < n; i++) { d[i * 4] = v; d[i * 4 + 1] = v; d[i * 4 + 2] = v; d[i * 4 + 3] = 255; } return d; };
const at = (d, i) => Array.from(d.slice(i * 4, i * 4 + 3));

test('новые ключи: 15 имён, bw только 0 или 1, остальные целые −100…+100', () => {
  assert.equal(KEYS.length, 15);
  for (const k of ['wh', 'bl', 'tsh', 'thi', 'cla', 'vig']) { assert.deepEqual(validateColor({ [k]: 100 }), []); assert.equal(validateColor({ [k]: 101 })[0].message, 'число вне диапазона'); assert.equal(validateColor({ [k]: 1.5 })[0].message, 'число вне диапазона'); }
  assert.deepEqual(validateColor({ bw: 1 }), []);
  assert.equal(validateColor({ bw: 2 })[0].message, 'число вне диапазона');
  assert.equal(validateColor({ bw: 0.5 })[0].message, 'число вне диапазона');
});

test('Белые и Чёрные: таблицы монотонны и в 0…255 при крайних и смешанных значениях', () => {
  for (const v of [{ wh: 100 }, { wh: -100 }, { bl: 100 }, { bl: -100 }, { wh: 100, bl: -100, con: 100, sh: 100, hi: -100 }, { wh: -100, bl: 100, con: -100, exp: 2 }]) {
    for (const T of channelTables(v)) for (let i = 1; i < 256; i++) assert.ok(T[i] >= T[i - 1], `${JSON.stringify(v)} i=${i}`);
  }
});

test('Белые и Чёрные: направления', () => {
  const g = (v, i) => channelTables(v)[1][i];
  assert.ok(g({ wh: 100 }, 200) > g({}, 200)); assert.ok(g({ wh: -100 }, 255) < 255); assert.ok(g({ wh: -100 }, 200) < g({}, 200));
  assert.ok(g({ bl: 100 }, 0) > 20);           // матовый чёрный
  assert.ok(g({ bl: -100 }, 30) < g({}, 30)); assert.equal(g({ bl: -100 }, 0), 0);
  assert.equal(g({ wh: 100 }, 0), 0);           // Белые не двигают чёрный
});

test('Ч/Б: серый на выходе, Насыщенность и Красочность не влияют', () => {
  const d = new Uint8ClampedArray([200, 80, 40, 255, 10, 200, 90, 255]);
  const a = applyColor(d.slice(), { bw: 1 }); const b = applyColor(d.slice(), { bw: 1, sat: 100, vib: 100 });
  for (const o of [a, b]) for (let i = 0; i < 2; i++) { assert.equal(o[i * 4], o[i * 4 + 1]); assert.equal(o[i * 4 + 1], o[i * 4 + 2]); }
  assert.deepEqual(Array.from(a), Array.from(b));
});

test('Тон теней и светов: плюс теплит, минус холодит, на серой ступени; после Ч/Б даёт сепию', () => {
  const dark = applyColor(gray(1, 40), { tsh: 100 }); assert.ok(dark[0] > dark[2]);
  const darkC = applyColor(gray(1, 40), { tsh: -100 }); assert.ok(darkC[0] < darkC[2]);
  const light = applyColor(gray(1, 220), { thi: 100 }); assert.ok(light[0] > light[2]);
  const sep = applyColor(new Uint8ClampedArray([120, 90, 60, 255]), { bw: 1, tsh: 40, thi: 30 }); assert.ok(sep[0] > sep[1] && sep[1] > sep[2]);
  assert.deepEqual(Array.from(applyColor(gray(1, 128), { tsh: 0, thi: 0 }).slice(0, 3)), [128, 128, 128]);
});

test('Виньетка: центр не меняется, углы темнее (минус) или светлее (плюс), без размера кадра пропускается', () => {
  const w = 21; const h = 21; const n = w * h;
  const dark = applyColor(gray(n, 128), { vig: -100 }, { w, h });
  assert.deepEqual(at(dark, 10 * w + 10), [128, 128, 128]);
  assert.ok(at(dark, 0)[0] < 100); assert.ok(at(dark, n - 1)[0] < 100);
  const light = applyColor(gray(n, 128), { vig: 100 }, { w, h });
  assert.ok(at(light, 0)[0] > 150);
  const skip = applyColor(gray(n, 128), { vig: -100 });
  assert.deepEqual(at(skip, 0), [128, 128, 128]);
  // симметрия: равноудалённые точки одинаковы
  assert.deepEqual(at(dark, 0), at(dark, n - 1)); assert.deepEqual(at(dark, 5), at(dark, n - 6));
});

test('Виньетка: относительное положение не зависит от размера кадра (экран и печать)', () => {
  const prof = (w, h) => { const d = applyColor(gray(w * h, 200), { vig: -80 }, { w, h }); return [0.25, 0.5, 0.75, 0.95].map((t) => d[(Math.floor(h / 2) * w + Math.floor(t * (w - 1))) * 4]); };
  const a = prof(100, 60); const b = prof(400, 240);
  a.forEach((x, i) => assert.ok(Math.abs(x - b[i]) <= 2, `${i}: ${x} против ${b[i]}`));
});

test('Чёткость: ровное поле не меняется, край усиливается, «не считать» её пропускает, минус смягчает', () => {
  const w = 40; const h = 40; const flat = applyColor(gray(w * h, 128), { cla: 100 }, { w, h });
  assert.ok(Array.from(flat).every((x, i) => (i % 4 === 3 ? x === 255 : Math.abs(x - 128) <= 1)));
  const edge = () => { const d = gray(w * h, 100); for (let y = 0; y < h; y++) for (let x = 20; x < w; x++) { const i = (y * w + x) * 4; d[i] = d[i + 1] = d[i + 2] = 160; } return d; };
  const base = edge(); const sharp = applyColor(edge(), { cla: 100 }, { w, h }); const soft = applyColor(edge(), { cla: -100 }, { w, h });
  const row = 20 * w;
  assert.ok(sharp[(row + 21) * 4] > base[(row + 21) * 4]);   // светлая сторона у края светлее
  assert.ok(sharp[(row + 18) * 4] < base[(row + 18) * 4]);   // тёмная сторона у края темнее
  assert.ok(soft[(row + 21) * 4] < base[(row + 21) * 4]);
  const skipped = applyColor(edge(), { cla: 100 }, { w, h, skipClarity: true });
  assert.deepEqual(Array.from(skipped), Array.from(base));
  assert.ok(Array.from(sharp).every((x) => x >= 0 && x <= 255));
});

test('стили: 8 штук, значения проходят проверку, плитка находится по точному совпадению', () => {
  assert.equal(STYLES.length, 8); assert.equal(new Set(STYLES.map((s) => s.id)).size, 8);
  for (const s of STYLES) { assert.deepEqual(validateColor(s.v), [], s.id); assert.equal(matchStyle(s.v), s.id); assert.equal(matchStyle({ ...s.v, temp: (s.v.temp ?? 0) + 1 }), null); }
  assert.equal(matchStyle({}), null);
  assert.deepEqual(normalize(STYLES.find((s) => s.id === 'sepia').v), { bw: 1, tsh: 50, thi: 40, con: 10, bl: 15 });
});

test('«Авто»: тёмный кадр светлеет, края к цели 245 и 8, значения в допустимых пределах, остальное не трогает', () => {
  const ramp = (lo, hi) => { const n = 4096; const d = new Uint8ClampedArray(n * 4); for (let i = 0; i < n; i++) { const v = Math.round(lo + (hi - lo) * (i / (n - 1))); d.set([v, v, v, 255], i * 4); } return d; };
  const dark = autoValues(ramp(5, 120)); assert.ok(dark.exp > 0);
  const flatBright = autoValues(ramp(120, 255)); assert.ok((flatBright.exp ?? 0) <= 0);
  for (const [lo, hi] of [[20, 230], [0, 255], [5, 120], [60, 200]]) {
    const v = autoValues(ramp(lo, hi));
    assert.ok(Math.abs(v.exp ?? 0) <= 1.0001); assert.ok(Math.abs(v.wh ?? 0) <= 60); assert.ok(Math.abs(v.bl ?? 0) <= 60);
    assert.deepEqual(Object.keys(v).filter((k) => !['exp', 'wh', 'bl'].includes(k)), []);
    assert.deepEqual(validateColor(v), []);
  }
  const out = applyColor(ramp(20, 230), autoValues(ramp(20, 230)));
  const ys = Array.from({ length: out.length / 4 }, (_, i) => out[i * 4]).sort((a, b) => a - b);
  const p995 = ys[Math.floor(ys.length * 0.995)]; const p005 = ys[Math.floor(ys.length * 0.005)];
  assert.ok(p995 >= 235 && p995 <= 250, `p99.5 = ${p995}`); assert.ok(p005 >= 3 && p005 <= 15, `p0.5 = ${p005}`);
  assert.deepEqual(autoValues(new Uint8ClampedArray(0)), {});
});

test('нулевые новые поля не обрабатываются: массив не меняется', () => {
  const d = gray(100, 77); const before = Array.from(d);
  applyColor(d, { wh: 0, bl: 0, tsh: 0, thi: 0, cla: 0, vig: 0, bw: 0 }, { w: 10, h: 10 }); assert.deepEqual(Array.from(d), before);
});
