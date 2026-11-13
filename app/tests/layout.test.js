import test from 'node:test';
import assert from 'node:assert/strict';
import { profile, CTX_PAGES, CTX_SPREAD, near } from './helpers.js';
import { createProject } from '../src/core/project.js';
import { applyPreset, setContent } from '../src/core/grid.js';
import { spreadLayout, photoCommand, cellAt } from '../src/core/layout.js';

const R = (x, y, w, h) => ({ x, y, w, h });
const LAND = { w: 6000, h: 4000 };

function book(presetId, content = {}, opts = {}, ctx = CTX_PAGES) {
  const { project } = createProject(profile, { id: 'p1', now: '2026-10-26T00:00:00Z', ...opts });
  const sp = project.spreads[0];
  sp.grid = applyPreset(sp.grid, presetId, ctx).grid;
  for (const [i, c] of Object.entries(content)) sp.grid = setContent(sp.grid, sp.grid.cells[i].id, c).grid;
  return project;
}
const photos = (id) => ({ a: LAND, b: { w: 4000, h: 6000 } })[id];

test('пустая книга: две пустые страницы на весь файл, фон белый', () => {
  const l = spreadLayout(book('two-pages'), profile, 0, photos);
  assert.deepEqual(l.size, { w: 608, h: 203 });
  assert.equal(l.bg, '#FFFFFF');
  assert.deepEqual(l.cells.map((c) => c.state), ['empty', 'empty']);
  assert.ok(near(l.cells[0].rect.x, 0) && near(l.cells[1].rect.x + l.cells[1].rect.w, 608));
  assert.ok(near(l.cells[0].rect.h, 203));
  assert.ok(near(l.cells[1].rect.x - (l.cells[0].rect.x + l.cells[0].rect.w), 1), 'зазор 1 мм у сгиба');
});

test('поле 5 мм отсчитывается от линии реза (3 + 5 от края файла)', () => {
  const p = book('two-pages', {}, { marginMm: 5 });
  const l = spreadLayout(p, profile, 0, photos);
  assert.ok(near(l.cells[0].rect.x, 8) && near(l.cells[0].rect.y, 8));
  assert.ok(near(l.cells[1].rect.x + l.cells[1].rect.w, 600));
});

test('свой фон разворота главнее общего', () => {
  const p = book('two-pages');
  p.spreads[0].bg = '#112233';
  assert.equal(spreadLayout(p, profile, 0, photos).bg, '#112233');
});

test('фото не найдено — состояние missing, без команды рисования', () => {
  const l = spreadLayout(book('two-pages', { 0: { photo: 'нет' } }), profile, 0, photos);
  assert.equal(l.cells[0].state, 'missing');
  assert.equal(l.cells[0].draw, undefined);
});

test('«на всю ячейку»: окно кадра по центру, пропорция ячейки сохранена, без искажения', () => {
  const rect = R(0, 0, 303.5, 203);
  const d = photoCommand(LAND, rect, { photo: 'a' });
  assert.ok(near(d.src.w / d.src.h, rect.w / rect.h, 1e-9));
  assert.ok(near(d.src.h, 4000) && near(d.src.y, 0));
  assert.ok(near(d.src.x + d.src.w / 2, 3000, 1e-6));
  assert.deepEqual(d.dest, rect);
  assert.equal(d.rot, 0);
});

test('масштаб 2× уменьшает окно вдвое; кадр не выходит за края фото', () => {
  const rect = R(0, 0, 300, 200);
  const d = photoCommand(LAND, rect, { crop: { zoom: 2, cx: 0, cy: 1 } });
  assert.ok(near(d.src.h, 2000, 1e-6) && near(d.src.w, 3000, 1e-6));
  assert.ok(near(d.src.x, 0) && near(d.src.y, 2000));
  const e = photoCommand(LAND, rect, { crop: { zoom: 2, cx: 1, cy: 0 } });
  assert.ok(near(e.src.x + e.src.w, 6000, 1e-6) && near(e.src.y, 0));
});

test('масштаб вне 1…4 зажимается', () => {
  const rect = R(0, 0, 300, 200);
  assert.ok(near(photoCommand(LAND, rect, { crop: { zoom: 9 } }).src.h, 1000, 1e-6));
  assert.ok(near(photoCommand(LAND, rect, { crop: { zoom: 0.1 } }).src.h, 4000, 1e-6));
});

test('«целиком»: вписано с полями, по центру', () => {
  const rect = R(10, 10, 100, 100);
  const d = photoCommand(LAND, rect, { fit: 'contain' });
  assert.deepEqual(d.src, { x: 0, y: 0, w: 6000, h: 4000 });
  assert.ok(near(d.dest.w, 100) && near(d.dest.h, 100 * 4000 / 6000, 1e-9));
  assert.ok(near(d.dest.x, 10) && near(d.dest.y + d.dest.h / 2, 60, 1e-9));
});

test('поворот 90°: ячейка заполнена, dest повёрнут, окно переведено в исходное фото', () => {
  const rect = R(0, 0, 200, 100);   // ячейка 2:1
  const d = photoCommand(LAND, rect, { rot: 90 });
  // после поворота фото 4000×6000; окно 4000×2000, центр по середине
  assert.equal(d.rot, 90);
  assert.ok(near(d.dest.w, 100) && near(d.dest.h, 200), 'стороны dest поменяны');
  assert.ok(near(d.dest.x + d.dest.w / 2, 100) && near(d.dest.y + d.dest.h / 2, 50));
  assert.ok(near(d.src.w, 6000 * 0 + 2000, 1e-6) && near(d.src.h, 4000, 1e-6));
  assert.ok(near(d.src.w / d.src.h, d.dest.w / d.dest.h, 1e-9), 'пропорции источника и приёмника равны');
});

test('поворот: окно кадра переходит в исходные координаты для 90/180/270 (угол фото ↔ угол фото)', () => {
  const rect = R(0, 0, 400, 100);   // тонкая полоса
  // после поворота 90° верх повёрнутого кадра (cy=0) — это ЛЕВЫЙ край исходного фото
  const t90 = photoCommand(LAND, rect, { rot: 90, crop: { zoom: 1, cy: 0 } });
  assert.ok(near(t90.src.x, 0, 1e-6));
  // при 270° верх повёрнутого кадра — ПРАВЫЙ край исходного
  const t270 = photoCommand(LAND, rect, { rot: 270, crop: { zoom: 1, cy: 0 } });
  assert.ok(near(t270.src.x + t270.src.w, 6000, 1e-6));
  // при 180° верх — низ исходного
  const t180 = photoCommand(LAND, R(0, 0, 400, 100), { rot: 180, crop: { zoom: 1, cy: 0 } });
  assert.ok(near(t180.src.y + t180.src.h, 4000, 1e-6));
});

test('качество в раскладке считается по ячейке', () => {
  const l = spreadLayout(book('panorama', { 0: { photo: 'a' } }, { gridMode: 'spread' }, CTX_SPREAD), profile, 0, photos);
  assert.equal(l.cells.length, 1);
  assert.ok(near(l.cells[0].dpi, 6000 / 608 * 25.4, 1e-6));   // 6000 px на 608 мм
  assert.equal(l.cells[0].quality, 'good');
});

test('границы и сгиб: сгиб ровно посередине, безопасная зона 8,7 мм', () => {
  const l = spreadLayout(book('two-pages'), profile, 0, photos);
  assert.equal(l.guides.fold, 304);
  assert.deepEqual(l.guides.trim, R(3, 3, 602, 197));
  assert.ok(near(l.guides.safe.x, 8.7) && near(l.guides.safe.w, 608 - 17.4));
});

test('cellAt: точка внутри, в зазоре, за пределами', () => {
  const l = spreadLayout(book('two-pages'), profile, 0, photos);
  assert.equal(cellAt(l, 100, 100).id, l.cells[0].id);
  assert.equal(cellAt(l, 500, 100).id, l.cells[1].id);
  assert.equal(cellAt(l, 304, 100), null);
  assert.equal(cellAt(l, -5, 100), null);
});
