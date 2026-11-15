// §38.2: совет W13 «Фото на весь разворот» и название раскладки «Одна на разворот»
import test from 'node:test';
import assert from 'node:assert/strict';
import { profile } from './helpers.js';
import { createProject } from '../src/core/project.js';
import { chooseLayout, placePhoto, setAwareFold, setGridMode } from '../src/core/edit.js';
import { runChecks, summarize, crossesFold } from '../src/core/checks.js';
import { PRESETS } from '../src/core/grid.js';

const NOW = '2026-11-15T12:00:00Z';
const ctx = { photo: () => ({ w: 6000, h: 4000 }), photos: [{ id: 'a' }, { id: 'b' }], fontState: () => 'ok', fit: () => ({ overflow: false }) };
const w13 = (p) => runChecks(p, profile, ctx).filter((x) => x.code === 'W13');
// разворот 0: «Одна на разворот» (режим «на весь разворот») с фото; разворот 1 — две страницы
const book = () => {
  let p = createProject(profile, { id: 'p1', now: NOW, spreads: 2 }).project;
  p = setGridMode(p, profile, 0, 'spread', NOW).project;
  p = chooseLayout(p, profile, 0, 'panorama', NOW).project;
  p = placePhoto(p, 0, p.spreads[0].grid.cells[0].id, 'a', NOW).project;
  p = chooseLayout(p, profile, 1, 'two-pages', NOW).project;
  p = placePhoto(p, 1, p.spreads[1].grid.cells[0].id, 'a', NOW).project;
  p = placePhoto(p, 1, p.spreads[1].grid.cells[1].id, 'b', NOW).project;
  return p;
};

test('раскладка называется «Одна на разворот», id прежний', () => {
  const x = PRESETS.find((r) => r.id === 'panorama');
  assert.equal(x.title, 'Одна на разворот');
  assert.equal(x.spreadOnly, true);
});

test('W13: фото через сгиб — одна запись на разворот с местом; фото по страницам — нет', () => {
  const r = w13(book());
  assert.equal(r.length, 1);
  assert.equal(r[0].level, 'warn');
  assert.equal(r[0].where.at, 0);
  assert.match(r[0].text, /^Фото на весь разворот \(разворот 1\): лица и текст на самой линии сгиба могут уйти в сшив/);
});

test('W13: «осознанно» снимает совет, снятие вернёт; в «Отменить» это одна ревизия', () => {
  const p = book();
  const id = w13(p)[0].where.cell;
  const on = setAwareFold(p, 0, id, true, NOW);
  assert.equal(w13(on.project).length, 0);
  assert.equal(on.project.revision, p.revision + 1);
  assert.equal(w13(setAwareFold(on.project, 0, id, false, NOW).project).length, 1);
});

test('W13: пустая ячейка совета не получает (там W01); режим «по страницам» — нет', () => {
  let p = book();
  p = structuredClone(p);
  p.spreads[0].grid.cells[0].content = null;
  assert.equal(w13(p).length, 0);
  const pages = setGridMode(book(), profile, 0, 'pages', NOW);
  assert.ok(pages.ok);
  assert.equal(w13(pages.project).length, 0, 'при делении по сгибу ячейка стала двумя');
});

test('W13: считается в замечаниях, сохранение не блокируется', () => {
  const items = runChecks(book(), profile, ctx);
  const s = summarize(items);
  assert.equal(s.blocked, false);
  assert.ok(items.some((x) => x.code === 'W13'));
});

test('crossesFold: через линию — да, у самой линии — нет', () => {
  assert.equal(crossesFold({ x: 10, w: 100 }, 60), true);
  assert.equal(crossesFold({ x: 10, w: 50 }, 60), false);
  assert.equal(crossesFold({ x: 60, w: 50 }, 60), false);
});
