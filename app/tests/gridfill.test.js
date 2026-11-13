import test from 'node:test';
import assert from 'node:assert/strict';
import { profile, CTX_PAGES, CTX_SPREAD } from './helpers.js';
import { createProject } from '../src/core/project.js';
import { chooseLayout, placePhoto, fillGrid, mergeCellsAt, moveBorderAt, removeCellAt } from '../src/core/edit.js';
import { validateGrid, cellRects, emptyGrid, fillRegion, compact, PAGE_REGIONS } from '../src/core/grid.js';

const NOW = '2026-10-27T12:00:00Z';
const fresh = (layout = 'four', o = {}) => chooseLayout(createProject(profile, { id: 'p', now: NOW, ...o }).project, profile, 0, layout, NOW).project;
const grid = (p) => p.spreads[0].grid;
const area = { x: 0, y: 0, w: 608, h: 203 };
// ячейки покрывают область без дыр и наложений: сумма площадей = площадь области
const covered = (g) => cellRects(g, area, 0).reduce((s, r) => s + r.w * r.h, 0);
const foldIndex = (g) => g.cols.findIndex((_, i, a) => Math.abs(a.slice(0, i).reduce((s, x) => s + x, 0) - 0.5) < 1e-6);

test('любое число строк и столбцов на каждой странице: 3×4 → по 12 ячеек на странице, всего 24, сгиб на месте', () => {
  const r = fillGrid(fresh(), profile, 0, 'all', 3, 4, NOW);
  assert.ok(r.ok);
  const g = grid(r.project);
  assert.equal(g.cells.length, 24);
  assert.deepEqual(validateGrid(g, CTX_PAGES), []);
  assert.ok(Math.abs(covered(g) - 608 * 203) < 1e-6);
  assert.equal(g.cols.length, 8);
  assert.equal(g.rows.length, 3);
});

test('разные сетки на левой и правой странице: 3 строки слева и 2×2 справа, без дыр', () => {
  let p = fillGrid(fresh('two-pages'), profile, 0, 'left', 3, 1, NOW).project;
  p = fillGrid(p, profile, 0, 'right', 2, 2, NOW).project;
  const g = grid(p);
  assert.equal(g.cells.length, 3 + 4);
  assert.deepEqual(validateGrid(g, CTX_PAGES), []);
  assert.ok(Math.abs(covered(g) - 608 * 203) < 1e-6);
  const left = cellRects(g, area, 0).filter((r) => r.x < 304 - 1e-6);
  assert.equal(left.length, 3);
  assert.ok(left.every((r) => Math.abs(r.h - 203 / 3) < 1e-6));
});

test('разделить ячейку на 2×3, затем одну из частей на 1×2: любые подуровни', () => {
  let p = fresh('two-pages');
  const id = grid(p).cells[0].id;
  p = fillGrid(p, profile, 0, { cell: id }, 2, 3, NOW).project;
  assert.equal(grid(p).cells.length, 1 + 6);
  const sub = grid(p).cells.find((c) => c.r === 0 && c.c === 1);
  p = fillGrid(p, profile, 0, { cell: sub.id }, 1, 2, NOW).project;
  assert.equal(grid(p).cells.length, 1 + 6 - 1 + 2);
  assert.deepEqual(validateGrid(grid(p), CTX_PAGES), []);
  assert.ok(Math.abs(covered(grid(p)) - 608 * 203) < 1e-6);
});

test('фото сохраняются по порядку чтения, лишние возвращаются в ленту', () => {
  let p = fresh('four');
  const ids = grid(p).cells.map((c) => c.id);
  ['a', 'b', 'c', 'd'].forEach((ph, i) => { p = placePhoto(p, 0, ids[i], ph, NOW).project; });
  const r = fillGrid(p, profile, 0, 'all', 1, 1, NOW);
  assert.deepEqual([...r.freed].sort(), ['c', 'd']);
  assert.deepEqual(grid(r.project).cells.map((c) => c.content?.photo), ['a', 'b']);
});

test('слишком мелко: меньше 20 мм — отказ; нулевые числа — отказ', () => {
  const p = fresh();
  assert.equal(fillGrid(p, profile, 0, 'all', 11, 1, NOW).ok, false);   // 203/11 = 18,5
  assert.equal(fillGrid(p, profile, 0, 'all', 10, 1, NOW).ok, true);    // 20,3
  assert.equal(fillGrid(p, profile, 0, 'all', 1, 16, NOW).ok, false);   // 304/16 = 19
  assert.equal(fillGrid(p, profile, 0, 'all', 1, 15, NOW).ok, true);    // 20,3
  assert.equal(fillGrid(p, profile, 0, 'all', 0, 3, NOW).ok, false);
});

test('на весь разворот: панорама через сгиб при заливке страницы убирается вместе с фото', () => {
  let p = fresh('panorama', { gridMode: 'spread' });
  p = placePhoto(p, 0, grid(p).cells[0].id, 'pan', NOW).project;
  const r = fillGrid(p, profile, 0, 'left', 2, 2, NOW);
  assert.ok(r.ok);
  assert.deepEqual(r.freed, ['pan']);
  assert.deepEqual(validateGrid(grid(r.project), CTX_SPREAD), []);
});

test('объединить соседние ячейки; по диагонали — отказ', () => {
  const p = fresh('four');
  const [a, b, c, d] = grid(p).cells.map((x) => x.id);
  const m = mergeCellsAt(p, profile, 0, [a, c], NOW);
  assert.ok(m.ok);
  assert.equal(grid(m.project).cells.length, 3);
  assert.deepEqual(validateGrid(grid(m.project), CTX_PAGES), []);
  assert.equal(mergeCellsAt(p, profile, 0, [a, d], NOW).ok, false);
  assert.ok(b);
});

test('после объединения лишние границы убираются: снова одна строка', () => {
  let p = fresh('four');
  const [a, b, c, d] = grid(p).cells.map((x) => x.id);
  p = mergeCellsAt(p, profile, 0, [a, c], NOW).project;
  p = mergeCellsAt(p, profile, 0, [b, d], NOW).project;
  assert.deepEqual(grid(p).rows, [1]);
});

test('двигать границу: ячейка не меньше 20 мм, сгиб не двигается', () => {
  const p = fillGrid(fresh('two-pages'), profile, 0, 'left', 1, 3, NOW).project;
  assert.ok(moveBorderAt(p, profile, 0, 'v', 1, 0.2, { snap: false }, NOW).ok);
  const far = moveBorderAt(p, profile, 0, 'v', 1, 0.001, { snap: false }, NOW);
  assert.ok(Math.min(...cellRects(grid(far.project), area, 0).map((r) => r.w)) >= 20 - 1e-6);
  assert.equal(moveBorderAt(p, profile, 0, 'v', foldIndex(grid(p)), 0.4, {}, NOW).ok, false);
});

test('убрать ячейку: на её месте пустое место', () => {
  const p = fresh('four');
  const r = removeCellAt(p, profile, 0, grid(p).cells[0].id, NOW);
  assert.ok(r.ok);
  assert.equal(grid(r.project).cells.length, 3);
});

test('чистота: исходная сетка не меняется; сгиб переживает compact', () => {
  const g = emptyGrid();
  const before = JSON.stringify(g);
  const r = fillRegion(g, PAGE_REGIONS.left, 2, 2, CTX_PAGES);
  assert.equal(JSON.stringify(g), before);
  assert.ok(foldIndex(compact(r.grid)) > 0);
});
