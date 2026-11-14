import test from 'node:test';
import assert from 'node:assert/strict';
import { dhash, distance, similar, seriesOf, similarOrder, similarNote } from '../src/core/similar.js';

const ramp = (f) => Array.from({ length: 72 }, (_, i) => f(i % 9, i >> 3));

test('dhash: возрастающая строка даёт все единицы, убывающая — нули; короткий ввод — null', () => {
  assert.deepEqual(dhash(ramp((c) => c)), [0xffffffff, 0xffffffff]);
  assert.deepEqual(dhash(ramp((c) => -c)), [0, 0]);
  assert.equal(dhash([1, 2, 3]), null);
  assert.equal(dhash(null), null);
});

test('distance: число различающихся битов, 0..64', () => {
  assert.equal(distance([0, 0], [0, 0]), 0);
  assert.equal(distance([0xffffffff, 0xffffffff], [0, 0]), 64);
  assert.equal(distance([1, 0x80000000], [0, 0]), 2);
});

test('похожи: расстояние ≤10 и пропорции в пределах 15%; вертикальный с горизонтальным — нет', () => {
  const a = [0, 0];
  const near = [0x3ff, 0];       // 10 бит
  const far = [0x7ff, 0];        // 11 бит
  assert.equal(similar(a, near, 300, 200, 300, 200), true);
  assert.equal(similar(a, far, 300, 200, 300, 200), false);
  assert.equal(similar(a, a, 300, 200, 200, 300), false);
  assert.equal(similar(a, a, 300, 200, 300, 200 * 1.15), true);
  assert.equal(similar(a, a, 300, 200, 300, 200 * 1.2), false);
  assert.equal(similar(a, undefined, 300, 200, 300, 200), false);
});

const P = (id, w = 300, h = 200) => ({ id, w, h });

test('серии: сравнение с опорным кадром, а не цепочкой; одиночки не в серии', () => {
  // шаг 6 бит между соседями: 0→6→12. Цепочкой склеилось бы всё, с опорным — третий уходит в новую серию.
  const prints = new Map([['a', [0, 0]], ['b', [0x3f, 0]], ['c', [0xfff, 0]], ['d', [0xffffffff, 0xffffffff]]]);
  const list = ['a', 'b', 'c', 'd'].map((id) => P(id));
  assert.deepEqual(seriesOf(list, prints), [['a', 'b']]);
});

test('серии: кадр без отпечатка одиночный; разные пропорции не склеиваются', () => {
  const prints = new Map([['a', [0, 0]], ['b', [0, 0]], ['v', [0, 0]]]);
  const list = [P('a'), P('x'), P('b'), P('v', 200, 300)];
  assert.deepEqual(seriesOf(list, prints), [['a', 'b']]);
});

test('порядок: серия встаёт на место раннего кадра, одиночные на местах', () => {
  const list = ['a', 'b', 'c', 'd', 'e'].map((id) => P(id));
  const out = similarOrder(list, [['a', 'c', 'e']]).map((p) => p.id);
  assert.deepEqual(out, ['a', 'c', 'e', 'b', 'd']);
  assert.deepEqual(similarOrder(list, []).map((p) => p.id), ['a', 'b', 'c', 'd', 'e']);
  assert.deepEqual(similarOrder(list, [['b', 'c'], ['d', 'e']]).map((p) => p.id), ['a', 'b', 'c', 'd', 'e']);
});

test('строка итога', () => {
  assert.equal(similarNote([]), 'Похожих кадров не нашлось');
  assert.equal(similarNote([['a', 'b', 'c', 'd'], ['e', 'f']]), 'Серий: 2 · кадров в них: 6');
});
