import test from 'node:test';
import assert from 'node:assert/strict';
import { profile } from './helpers.js';
import { createProject, moveSpread, validateProject } from '../src/core/project.js';
import { createStore } from '../src/ui/store.js';

const make = () => createProject(profile, { now: '2026-11-13T00:00:00.000Z', id: 'p1' }).project;
const ids = (p) => p.spreads.map((s) => s.id);

test('moveSpread: разворот 5 встаёт на место 2, остальные сдвигаются, набор тот же', () => {
  const p = make();
  const before = ids(p);
  const r = moveSpread(p, 4, 1);
  assert.equal(r.ok, true);
  const after = ids(r.project);
  assert.deepEqual(after, [before[0], before[4], before[1], before[2], before[3], ...before.slice(5)]);
  assert.deepEqual([...after].sort(), [...before].sort());
  assert.deepEqual(validateProject(r.project, profile), { ok: true, errors: [] });
});

test('moveSpread: вправо, в конец и в начало', () => {
  const p = make();
  const b = ids(p);
  assert.deepEqual(ids(moveSpread(p, 0, 15).project), [...b.slice(1), b[0]]);
  assert.deepEqual(ids(moveSpread(p, 15, 0).project), [b[15], ...b.slice(0, 15)]);
  assert.deepEqual(ids(moveSpread(p, 2, 3).project).slice(2, 4), [b[3], b[2]]);
});

test('moveSpread: содержимое, корешок, обложка и исходный проект не меняются', () => {
  const p = make();
  const snap = structuredClone(p);
  const r = moveSpread(p, 3, 7);
  assert.deepEqual(p, snap, 'исходный проект не тронут');
  assert.deepEqual(r.project.cover, p.cover);
  assert.deepEqual(r.project.book, p.book);
  assert.equal(r.project.spreads.length, p.spreads.length);
  assert.deepEqual(r.project.spreads[7], p.spreads[3]);
});

test('moveSpread: те же места и места вне границ — отказ без изменений', () => {
  const p = make();
  assert.equal(moveSpread(p, 3, 3).ok, false);
  for (const [a, b] of [[-1, 0], [0, 16], [16, 0], [0.5, 1], [NaN, 1], [0, undefined]]) assert.equal(moveSpread(p, a, b).ok, false);
});

test('перенос: один шаг отмены возвращает порядок, повтор — снова переносит', () => {
  const p = make();
  const store = createStore(p);
  const b = ids(p);
  store.commit(moveSpread(p, 4, 1).project);
  assert.equal(ids(store.get().project)[1], b[4]);
  store.undo();
  assert.deepEqual(ids(store.get().project), b);
  store.redo();
  assert.equal(ids(store.get().project)[1], b[4]);
});

import { duplicateSpread } from '../src/core/project.js';
import { addTextAt, setAwareFold, placePhoto } from '../src/core/edit.js';

test('duplicateSpread: копия после оригинала, новые id, тексты и «осознанно» переехали', () => {
  let p = make();
  const r1 = addTextAt(p, profile, 1, { text: 'Привет' }, '2026-11-13T00:00:00.000Z');
  p = setAwareFold(r1.project, 1, r1.id, true, '2026-11-13T00:00:00.000Z').project;
  const n = p.spreads.length;
  const r = duplicateSpread(p, profile, 1);
  assert.equal(r.ok, true);
  assert.equal(r.project.spreads.length, n + 1);
  assert.equal(r.index, 2);
  const [a, b] = [r.project.spreads[1], r.project.spreads[2]];
  assert.notEqual(a.id, b.id);
  assert.equal(b.texts[0].text, 'Привет');
  assert.notEqual(b.texts[0].id, a.texts[0].id);
  assert.deepEqual(b.awareFold, [b.texts[0].id]);
  assert.deepEqual(a.awareFold, [a.texts[0].id]);
  assert.equal(p.spreads.length, n, 'исходный проект не изменён');
  assert.equal(new Set(r.project.spreads.map((s) => s.id)).size, n + 1);
});

test('duplicateSpread: нет такого разворота и предел числа разворотов', () => {
  const p = make();
  assert.equal(duplicateSpread(p, profile, 99).ok, false);
  assert.equal(duplicateSpread(p, profile, -1).ok, false);
  let q = p, guard = 0;
  while (guard++ < 200) { const r = duplicateSpread(q, profile, 0); if (!r.ok) { assert.ok(r.message); return; } q = r.project; }
  assert.fail('предел не достигнут');
});
