// §37: правки на всех разворотах сразу — всё или ничего
import test from 'node:test';
import assert from 'node:assert/strict';
import { profile } from './helpers.js';
import { createProject } from '../src/core/project.js';
import { chooseLayout, chooseLayoutAll, setGridMode, setSpacing, setSpacingAll, fillGrid, fillGridAll, setGridModeAll, setBookBg } from '../src/core/edit.js';

const NOW = '2026-11-15T12:00:00Z';
// три разворота: на каждом раскладка «four», на втором и третьем стоят фото
const many = (n) => {
  const { project } = createProject(profile, { id: 'p1', now: '2026-11-15T00:00:00Z' });
  let p = chooseLayoutAll(project, profile, 'four', NOW).project;
  p = structuredClone(p);
  p.spreads = p.spreads.slice(0, n);
  p.spreads.forEach((sp, i) => { sp.grid.cells.forEach((c, k) => { if (i > 0) c.content = { photo: `f${i}${k}`, fit: 'cover', rot: 0 }; }); });
  return p;
};
const three = () => many(3);

test('поля на всех разворотах: у каждого и у книги, одна ревизия', () => {
  const p = three();
  const r = setSpacingAll(p, profile, 'marginMm', 7, NOW);
  assert.ok(r.ok);
  assert.deepEqual(r.project.spreads.map((s) => s.marginMm), [7, 7, 7]);
  assert.equal(r.project.book.marginMm, 7);
  assert.equal(r.project.revision, p.revision + 1);
  assert.equal(p.spreads[0].marginMm === 7, false, 'исходный проект не тронут');
});

test('зазор на всех: шаг 0,5, вне диапазона и не кратно — отказ как у одного разворота', () => {
  const p = three();
  assert.equal(setSpacingAll(p, profile, 'gapMm', 2.5, NOW).project.book.gapMm, 2.5);
  assert.equal(setSpacingAll(p, profile, 'gapMm', 2.3, NOW).code, 'step');
  assert.equal(setSpacingAll(p, profile, 'marginMm', 99, NOW).code, 'range');
  assert.equal(setSpacingAll(p, profile, 'цвет', 1, NOW).code, 'key');
});

test('отказ на одном развороте: не меняется ни один, в ответе номер', () => {
  const p = three();
  const tall = fillGrid(p, profile, 1, 'all', 10, 1, NOW).project; // у второго разворота 10 рядов: поля 2 мм делают их ниже 20 мм
  const one = setSpacing(tall, profile, 1, 'marginMm', 2, NOW);
  assert.equal(one.code, 'min', 'проверка: один разворот и правда отказывает');
  const r = setSpacingAll(tall, profile, 'marginMm', 2, NOW);
  assert.equal(r.ok, false);
  assert.deepEqual(r.bad, [2]);
  assert.match(r.message, /на развороте 2 ячейки станут меньше 20 мм\. Ничего не изменено/);
  assert.equal(tall.spreads[0].marginMm === 2, false);
});

test('номера отказавших: до пяти, дальше «и ещё N»', () => {
  const p = fillGridAll(many(8), profile, 10, 1, NOW).project;
  const r = setSpacingAll(p, profile, 'marginMm', 2, NOW);
  assert.equal(r.ok, false);
  assert.deepEqual(r.bad, [1, 2, 3, 4, 5, 6, 7, 8]);
  assert.match(r.message, /на разворотах 1, 2, 3, 4, 5 и ещё 3 ячейки/);
});

test('сетка на всех: фото освобождаются по всем разворотам', () => {
  const p = three();
  const r = fillGridAll(p, profile, 1, 1, NOW);
  assert.ok(r.ok);
  assert.equal(r.freed.length, 4, 'на каждой странице остаётся одна ячейка: со второго и третьего разворота уходят по два фото');
  assert.ok(r.project.spreads.every((s) => s.grid.cells.length === 2));
  assert.equal(r.project.revision, p.revision + 1);
  const same = fillGrid(p, profile, 1, 'all', 1, 1, NOW);
  assert.equal(same.freed.length, 2, 'у одного разворота — те же правила');
});

test('сетка на всех, слишком мелкая: отказ, ничего не изменено', () => {
  const p = setSpacingAll(three(), profile, 'marginMm', 10, NOW).project;
  const r = fillGridAll(p, profile, 10, 15, NOW);
  assert.equal(r.ok, false);
  assert.equal(r.code, 'min');
  assert.deepEqual(r.bad, [1, 2, 3]);
});

test('раскладка на всех: у каждого разворота та же', () => {
  const p = three();
  const r = chooseLayoutAll(p, profile, 'two-pages', NOW);
  assert.ok(r.ok);
  assert.ok(r.project.spreads.every((s) => s.grid.cells.length === 2));
  assert.equal(r.freed.length, 4, 'по две лишних ячейки на втором и третьем');
});

test('панорама на всех при «по страницам» (§52): режим у всех разворотов и у книги, одна ревизия', () => {
  const p = three();
  const r = chooseLayoutAll(p, profile, 'panorama', NOW);
  assert.ok(r.ok);
  assert.equal(r.switched, 3);
  assert.ok(r.project.spreads.every((s) => s.gridMode === 'spread' && s.grid.cells.length === 1));
  assert.equal(r.project.book.gridMode, 'spread');
  assert.equal(r.freed.length, 6, 'со второго и третьего разворота уходят по три фото');
  assert.equal(r.project.revision, p.revision + 1);
  assert.equal(p.book.gridMode === 'spread', false, 'исходный проект не тронут');
});

test('панорама на всех, часть разворотов уже «на весь разворот»: switched считает только переключённые', () => {
  const p = setGridMode(three(), profile, 0, 'spread', NOW).project;
  const r = chooseLayoutAll(p, profile, 'panorama', NOW);
  assert.ok(r.ok);
  assert.equal(r.switched, 2);
});

test('режим сетки на всех: меняется у всех и у книги; повтор — «ничего нового»', () => {
  const p = three();
  const r = setGridModeAll(p, profile, 'spread', NOW);
  assert.ok(r.ok);
  assert.ok(r.project.spreads.every((s) => s.gridMode === 'spread'));
  assert.equal(r.project.book.gridMode, 'spread');
  const again = setGridModeAll(r.project, profile, 'spread', NOW);
  assert.equal(again.same, true);
  assert.equal(again.project, r.project);
  assert.equal(setGridModeAll(p, profile, 'мусор', NOW).code, 'mode');
});

test('режим «по страницам» на всех делит ячейки через сгиб, divided — общее число', () => {
  const p = setGridModeAll(three(), profile, 'spread', NOW).project;
  const r0 = chooseLayoutAll(p, profile, 'panorama', NOW);
  assert.ok(r0.ok);
  const r = setGridModeAll(r0.project, profile, 'pages', NOW);
  assert.ok(r.ok);
  assert.equal(r.divided, 3, 'по одной панораме на каждом из трёх разворотов');
  assert.ok(r.project.spreads.every((s) => s.gridMode === 'pages'));
});

test('фон на всех: общий фон книги, собственные сбрасываются', () => {
  const p = three();
  p.spreads[1].bg = '#112233';
  const r = setBookBg(p, '#aabbcc', NOW);
  assert.equal(r.project.book.bg, '#AABBCC');
  assert.ok(r.project.spreads.every((s) => s.bg === null));
});
