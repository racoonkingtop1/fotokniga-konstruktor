import test from 'node:test';
import assert from 'node:assert/strict';
import { CTX_PAGES, CTX_SPREAD, near } from './helpers.js';
import {
  emptyGrid, applyPreset, splitCell, mergeCells, deleteTrack, moveBorder, movePhoto, clearCell,
  removeCell, setContent, splitAtFold, validateGrid, cellRects, foldBorder, crossingCells, PRESETS,
} from '../src/core/grid.js';

const photo = (id) => ({ photo: id });

// сетка 2×2 по страницам с фото a, b, c, d
function four() {
  let g = applyPreset(emptyGrid(), 'four', CTX_PAGES).grid;
  g.cells.forEach((c, i) => { c.content = photo('abcd'[i]); });
  return g;
}
const ids = (g) => g.cells.map((c) => c.id);
const photos = (g) => g.cells.map((c) => c.content?.photo ?? null);
const valid = (g, ctx = CTX_PAGES) => assert.deepEqual(validateGrid(g, ctx), []);

test('все готовые раскладки целы в режиме «по страницам» (кроме панорамы)', () => {
  for (const p of PRESETS) {
    if (p.spreadOnly) continue;
    const r = applyPreset(emptyGrid(), p.id, CTX_PAGES);
    assert.ok(r.ok, p.id);
    valid(r.grid);
  }
  valid(applyPreset(emptyGrid(), 'panorama', CTX_SPREAD).grid, CTX_SPREAD);
  assert.equal(applyPreset(emptyGrid(), 'panorama', CTX_PAGES).reason, 'spread-only');
});

test('смена раскладки: фото по порядку чтения, лишние уходят в ленту', () => {
  const r = applyPreset(four(), 'two-pages', CTX_PAGES);
  assert.deepEqual(photos(r.grid), ['a', 'b']);
  assert.deepEqual(r.freed, ['c', 'd']);
  const more = applyPreset(r.grid, 'six', CTX_PAGES);
  assert.deepEqual(photos(more.grid), ['a', 'b', null, null, null, null]);
  assert.deepEqual(more.freed, []);
});

test('делить ячейку из одной дорожки: дорожка пополам, остальные ячейки растягиваются', () => {
  const g = applyPreset(emptyGrid(), 'one-two', CTX_PAGES).grid; // слева одна на две строки, справа две
  const right = g.cells[1];
  const r = splitCell(g, right.id, 'v', CTX_PAGES); // справа вертикально
  assert.ok(r.ok);
  assert.equal(r.grid.cols.length, 3);
  assert.ok(near(r.grid.cols[1], 0.25) && near(r.grid.cols[2], 0.25));
  assert.equal(r.grid.cells.length, 4);
  assert.equal(foldBorder(r.grid), 1);
  valid(r.grid);
  // нижняя ячейка справа теперь занимает обе новые дорожки
  const lower = r.grid.cells.find((c) => c.id === g.cells[2].id);
  assert.equal(lower.cs, 2);
});

test('делить ячейку с охватом больше 1: по границе ближе к середине, фото в первой', () => {
  const g = four();
  const m = mergeCells(g, [g.cells[0].id, g.cells[1].id], CTX_SPREAD);
  assert.ok(m.ok); // ширина 2, граница по сгибу
  const cell = m.grid.cells.find((c) => c.cs === 2);
  const r = splitCell(m.grid, cell.id, 'v', CTX_SPREAD);
  assert.ok(r.ok);
  assert.equal(r.grid.cols.length, 2);
  const a = r.grid.cells.find((c) => c.id === cell.id);
  assert.equal(a.cs, 1);
  assert.equal(a.content.photo, 'a');
});

test('делить: меньше 20 мм нельзя', () => {
  let g = applyPreset(emptyGrid(), 'two-pages', CTX_PAGES).grid;
  let id = g.cells[0].id;
  let r;
  let steps = 0;
  // каждое деление пополам сужает дорожку: 304 → 152 → 76 → 38 → 19
  while ((r = splitCell(g, id, 'v', CTX_PAGES)).ok) { g = r.grid; steps++; assert.ok(steps < 10); }
  assert.equal(r.reason, 'min');
  assert.equal(steps, 3);
});

test('объединить: прямоугольник — фото из верхней левой, остальные в ленту', () => {
  const g = four();
  const r = mergeCells(g, [g.cells[0].id, g.cells[2].id], CTX_PAGES); // левый столбец
  assert.ok(r.ok);
  assert.equal(r.grid.cells.length, 3);
  assert.deepEqual(r.freed, ['c']);
  valid(r.grid);
});

test('объединить: не прямоугольник — отказ, ничего не меняется', () => {
  const g = four();
  const r = mergeCells(g, [g.cells[0].id, g.cells[1].id, g.cells[2].id], CTX_SPREAD);
  assert.equal(r.reason, 'not-rect');
  assert.match(r.message, /нельзя объединить/);
  assert.equal(g.cells.length, 4);
});

test('объединить через сгиб: в режиме «по страницам» отказ', () => {
  const g = four();
  assert.equal(mergeCells(g, [g.cells[0].id, g.cells[1].id], CTX_PAGES).reason, 'fold');
});

test('удалить дорожку: ячейка с нулевым охватом удаляется, фото в ленту', () => {
  const g = four();
  const r = deleteTrack(g, 'h', 1, CTX_PAGES); // нижняя строка
  assert.ok(r.ok);
  assert.deepEqual(r.freed, ['c', 'd']);
  assert.equal(r.grid.rows.length, 1);
  assert.ok(near(r.grid.rows[0], 1));
  valid(r.grid);
});

test('удалить дорожку: ячейки с охватом больше 1 сужаются', () => {
  const g = applyPreset(emptyGrid(), 'one-two', CTX_PAGES).grid; // левая рs=2
  const r = deleteTrack(g, 'h', 0, CTX_PAGES);
  assert.ok(r.ok);
  const left = r.grid.cells.find((c) => c.id === g.cells[0].id);
  assert.equal(left.rs, 1);
  valid(r.grid);
});

test('удалить дорожку: последнюю и единственный столбец страницы удалить нельзя', () => {
  const one = applyPreset(emptyGrid(), 'two-pages', CTX_PAGES).grid;
  assert.equal(deleteTrack(one, 'h', 0, CTX_PAGES).reason, 'last');
  assert.equal(deleteTrack(one, 'v', 0, CTX_PAGES).reason, 'fold');
  // в режиме «на весь разворот» столбец удалить можно
  assert.ok(deleteTrack(one, 'v', 0, CTX_SPREAD).ok);
});

test('удалить столбец на странице: сгиб остаётся на 0,5', () => {
  const g = applyPreset(emptyGrid(), 'big-small', CTX_PAGES).grid; // cols .5 .25 .25
  const r = deleteTrack(g, 'v', 1, CTX_PAGES);
  assert.ok(r.ok);
  assert.equal(foldBorder(r.grid), 1);
  assert.ok(near(r.grid.cols[1], 0.5));
  valid(r.grid);
});

test('граница: привязка к долям, Alt отключает привязку', () => {
  const g = applyPreset(emptyGrid(), 'big-small', CTX_PAGES).grid; // cols .5 .25 .25
  const snapped = moveBorder(g, 'v', 2, 0.755, CTX_PAGES);
  assert.ok(snapped.ok);
  assert.ok(near(snapped.grid.cols[1], 0.25) && near(snapped.snappedTo, 0.75));
  const free = moveBorder(g, 'v', 2, 0.755, CTX_PAGES, { snap: false });
  assert.equal(free.snappedTo, null);
  assert.ok(near(free.grid.cols[1], 0.255));
  valid(snapped.grid);
});

test('граница: минимум 20 мм, сумма долей остаётся 1', () => {
  const g = applyPreset(emptyGrid(), 'big-small', CTX_PAGES).grid;
  const r = moveBorder(g, 'v', 2, 0.999, CTX_PAGES);
  assert.ok(r.ok);
  assert.ok(near(r.grid.cols[2] * 608, 20, 1e-6));
  assert.ok(near(r.grid.cols.reduce((s, x) => s + x, 0), 1));
  valid(r.grid);
});

test('граница на сгибе в режиме «по страницам» не двигается', () => {
  const g = four();
  assert.equal(moveBorder(g, 'v', 1, 0.4, CTX_PAGES).reason, 'fold');
  assert.ok(moveBorder(g, 'v', 1, 0.4, CTX_SPREAD).ok);
  assert.ok(moveBorder(g, 'h', 1, 0.4, CTX_PAGES).ok);
  assert.equal(moveBorder(g, 'h', 5, 0.4, CTX_PAGES).reason, 'no-border');
});

test('перенос фото: обмен, переезд, отказ на пустое место', () => {
  const g = four();
  const swapped = movePhoto(g, g.cells[0].id, g.cells[3].id);
  assert.deepEqual(photos(swapped.grid), ['d', 'b', 'c', 'a']);
  const emptied = clearCell(g, g.cells[3].id).grid;
  const moved = movePhoto(emptied, g.cells[0].id, g.cells[3].id);
  assert.deepEqual(photos(moved.grid), [null, 'b', 'c', 'a']);
  assert.equal(movePhoto(g, g.cells[0].id, null).reason, 'no-cell');
  assert.equal(movePhoto(emptied, g.cells[3].id, g.cells[0].id).reason, 'no-source');
});

test('очистить и удалить ячейку: фото в ленту, сетка валидна', () => {
  const g = four();
  const c = clearCell(g, g.cells[1].id);
  assert.deepEqual(c.freed, ['b']);
  assert.equal(c.grid.cells.length, 4);
  const d = removeCell(g, g.cells[1].id);
  assert.deepEqual(d.freed, ['b']);
  assert.equal(d.grid.cells.length, 3);
  valid(d.grid);
  // замена фото в ячейке освобождает прежнее
  const s = setContent(g, g.cells[0].id, photo('z'));
  assert.deepEqual(s.freed, ['a']);
});

test('«на весь разворот» → «по страницам»: ячейки через сгиб делятся, фото слева', () => {
  const pano = applyPreset(emptyGrid(), 'panorama', CTX_SPREAD).grid;
  pano.cells[0].content = photo('p');
  assert.equal(crossingCells(pano).length, 1);
  const r = splitAtFold(pano, CTX_PAGES);
  assert.ok(r.ok);
  assert.equal(r.divided, 1);
  assert.deepEqual(photos(r.grid), ['p', null]);
  valid(r.grid);
});

test('«по страницам»: сгиб посреди дорожки становится границей', () => {
  const g = applyPreset(emptyGrid(), 'big-small', CTX_PAGES).grid;
  const moved = moveBorder(g, 'v', 1, 0.4, CTX_SPREAD).grid; // сгиб теперь внутри дорожки
  assert.equal(foldBorder(moved), -1);
  const r = splitAtFold(moved, CTX_PAGES);
  assert.ok(r.ok);
  assert.notEqual(foldBorder(r.grid), -1);
  valid(r.grid);
});

test('прямоугольники ячеек: зазор 1 мм, у внешних краёв без зазора, поле 0 — до края файла', () => {
  const g = applyPreset(emptyGrid(), 'two-pages', CTX_PAGES).grid;
  const [l, r] = cellRects(g, { x: 0, y: 0, w: 608, h: 203 }, 1);
  assert.deepEqual([l.x, l.y, l.w, l.h], [0, 0, 303.5, 203]);
  assert.deepEqual([r.x, r.y, r.w, r.h], [304.5, 0, 303.5, 203]);
  // половина зазора отходит от каждой из двух соседних ячеек, зазор по сгибу = 1 мм
  assert.ok(near(r.x - (l.x + l.w), 1));
});

test('исходная сетка операциями не меняется', () => {
  const g = four();
  const snapshot = JSON.stringify(g);
  splitCell(g, ids(g)[0], 'v', CTX_PAGES);
  deleteTrack(g, 'h', 0, CTX_PAGES);
  moveBorder(g, 'h', 1, 0.3, CTX_PAGES);
  mergeCells(g, [ids(g)[0], ids(g)[2]], CTX_PAGES);
  assert.equal(JSON.stringify(g), snapshot);
});
