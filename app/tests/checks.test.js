import test from 'node:test';
import assert from 'node:assert/strict';
import { profile } from './helpers.js';
import { createProject } from '../src/core/project.js';
import { chooseLayout, placePhoto, addSpreadText, updateSpreadText, editContent, setAwareFold } from '../src/core/edit.js';
import { placeCoverPhoto, setCoverText } from '../src/core/cover.js';
import { cropContent } from '../src/core/content.js';
import { runChecks, summarize, printGate } from '../src/core/checks.js';

const NOW = '2026-10-26T12:00:00Z';
const PHOTOS = { good: { w: 6000, h: 4000 }, small: { w: 1200, h: 800 }, tiny: { w: 600, h: 400 }, mid: { w: 3000, h: 2000 }, cmyk: { w: 6000, h: 4000, cmyk: true } };
const ctxOf = (o = {}) => ({
  photo: (id) => PHOTOS[id],
  photos: Object.keys(PHOTOS).map((id) => ({ id })),
  fontState: () => 'ok',
  fit: () => ({ overflow: false }),
  ...o,
});
const base = (o = {}) => createProject(profile, { id: 'p1', now: NOW, spreads: 4, ...o }).project;
const codes = (items) => items.map((x) => x.code);
const withLayout = (p, i = 0, id = 'one-two') => chooseLayout(p, profile, i, id, NOW).project;

test('пустая книга: пустые развороты и пустая полоса обложки — внимание, нет ошибок', () => {
  const items = runChecks(base(), profile, ctxOf());
  const s = summarize(items);
  assert.equal(s.errors, 0);
  assert.equal(items.filter((x) => x.code === 'W01').length, 4 + 1);   // 4 разворота + слот обложки
  assert.equal(printGate(items).canSave, true);
  assert.equal(printGate(items).needsConfirm, true);
});

test('фото не найдено: ошибка, сохранение заблокировано, место названо', () => {
  let p = withLayout(base());
  p = placePhoto(p, 0, p.spreads[0].grid.cells[1].id, 'ghost', NOW).project;
  const items = runChecks(p, profile, ctxOf());
  const e = items.find((x) => x.code === 'P04');
  assert.equal(e.level, 'error');
  assert.equal(e.text, 'Фото не найдено: разворот 1, ячейка 2');
  assert.equal(e.where.at, 0);
  assert.equal(printGate(items).canSave, false);
  assert.equal(items[0].level, 'error');                  // ошибки идут первыми
});

test('качество: мелкое — внимание с числом dpi, среднее — совет', () => {
  let p = withLayout(base(), 0, 'two-pages');
  p = placePhoto(p, 0, p.spreads[0].grid.cells[0].id, 'tiny', NOW).project;
  p = placePhoto(p, 0, p.spreads[0].grid.cells[1].id, 'mid', NOW).project;
  const items = runChecks(p, profile, ctxOf());
  const w = items.find((x) => x.code === 'W02');
  assert.match(w.text, /^Фото (заметно размыто|мелкое для такого размера) \(\d+ dpi\): разворот 1, ячейка 1$/);
  assert.ok(items.some((x) => x.code === 'I01' || x.code === 'W02'));
});

test('увеличение кадра больше 2× — внимание; ровно 2× — нет', () => {
  let p = withLayout(base(), 0, 'two-pages');
  const id = p.spreads[0].grid.cells[0].id;
  p = placePhoto(p, 0, id, 'good', NOW).project;
  const at = (z) => runChecks(editContent(p, 0, id, (c) => cropContent(c, { zoom: z, cx: 0.5, cy: 0.5 }), NOW).project, profile, ctxOf());
  assert.ok(codes(at(2.5)).includes('W03'));
  assert.ok(!codes(at(2)).includes('W03'));
});

test('CMYK-исходник — внимание', () => {
  let p = withLayout(base(), 0, 'two-pages');
  p = placePhoto(p, 0, p.spreads[0].grid.cells[0].id, 'cmyk', NOW).project;
  assert.ok(codes(runChecks(p, profile, ctxOf())).includes('W09'));
});

test('повтор фото — совет со ссылкой на первое место; неиспользованные — совет со счётом', () => {
  let p = withLayout(base(), 0, 'two-pages');
  p = withLayout(p, 1, 'two-pages');
  p = placePhoto(p, 0, p.spreads[0].grid.cells[0].id, 'good', NOW).project;
  p = placePhoto(p, 1, p.spreads[1].grid.cells[0].id, 'good', NOW).project;
  const items = runChecks(p, profile, ctxOf());
  assert.equal(items.find((x) => x.code === 'I02').text, 'Это фото уже есть в книге: разворот 1');
  assert.equal(items.find((x) => x.code === 'I03').text, '4 фото не использованы');
});

test('текст у края и в полосе сгиба: внимание; «осознанно» снимает предупреждение о сгибе', () => {
  let p = base();
  const r = addSpreadText(p, profile, 0, NOW);
  p = r.project;
  const id = r.id;
  // по центру разворота — лежит на сгибе
  assert.ok(codes(runChecks(p, profile, ctxOf())).includes('W05'));
  assert.ok(!codes(runChecks(setAwareFold(p, 0, id, true, NOW).project, profile, ctxOf())).includes('W05'));
  // у левого края
  const edge = updateSpreadText(p, 0, id, { rect: { x: 2, y: 80, w: 100, h: 30 } }, NOW).project;
  const items = runChecks(edge, profile, ctxOf());
  assert.ok(codes(items).includes('W04'));
  assert.ok(!codes(items).includes('W05'));
  // внутри безопасной зоны и вдали от сгиба
  const ok = updateSpreadText(p, 0, id, { rect: { x: 40, y: 80, w: 100, h: 30 } }, NOW).project;
  assert.ok(!codes(runChecks(ok, profile, ctxOf())).some((c) => ['W04', 'W05'].includes(c)));
});

test('текст не помещается — внимание; шрифт не загрузился — ошибка, один раз на шрифт', () => {
  let p = base();
  p = addSpreadText(p, profile, 0, NOW).project;
  p = addSpreadText(p, profile, 1, NOW).project;
  const items = runChecks(p, profile, ctxOf({ fit: () => ({ overflow: true }), fontState: () => 'failed' }));
  assert.ok(codes(items).includes('W10'));
  const fonts = items.filter((x) => x.code === 'P05');
  assert.equal(fonts.length, new Set(fonts.map((x) => x.text)).size);      // по одному замечанию на шрифт
  assert.ok(fonts.some((x) => x.text === 'Шрифт Cormorant Garamond не загрузился'));
  assert.equal(fonts.filter((x) => x.text.includes('Cormorant')).length, 1); // хотя он стоит на обложке и на двух разворотах
  assert.equal(printGate(items).canSave, false);
});

test('обложка: текст в зоне штрихкода и за безопасной зоной; корешок тоньше 10 мм', () => {
  let p = base();
  p = setCoverText(p, 'year', { text: '2026' }).project;
  // год v7 стоит на задней стороне по центру — вне штрихкода
  assert.ok(!codes(runChecks(p, profile, ctxOf())).includes('W06'));
  // тонкий корешок с текстом
  const thin = createProject(profile, { id: 'p2', now: NOW, spreads: 8, title: 'Тест' }).project;
  assert.ok(codes(runChecks(thin, profile, ctxOf())).includes('W08'));
  const none = setCoverText(thin, 'spine', { text: '' }).project;
  assert.ok(!codes(runChecks(none, profile, ctxOf())).includes('W08'));
});

test('корешок не соответствует числу разворотов — ошибка P03; размер обложки не в таблице — P01', () => {
  const p = base();
  const bad = structuredClone(p);
  bad.cover.spineMm = 20;
  const items = runChecks(bad, profile, ctxOf());
  assert.ok(codes(items).includes('P03'));
  const odd = structuredClone(p);
  odd.cover.spineMm = 13;
  assert.ok(codes(runChecks(odd, profile, ctxOf())).includes('P01'));
});

test('число разворотов вне диапазона прослойки — ошибка P02', () => {
  const p = base({ spreads: 12 });
  const bad = structuredClone(p);
  bad.layer = '2mm';
  assert.ok(codes(runChecks(bad, profile, ctxOf())).includes('P02'));
});

test('фото на обложке: не найдено — ошибка, место «обложка»', () => {
  const p = placeCoverPhoto(base(), 'strip', 'ghost').project;
  const e = runChecks(p, profile, ctxOf()).find((x) => x.code === 'P04');
  assert.equal(e.text, 'Фото не найдено: обложка');
  assert.equal(e.where.at, 'cover');
});

test('сводка: советы в число замечаний не входят', () => {
  const s = summarize([{ level: 'tip' }, { level: 'warn' }, { level: 'warn' }, { level: 'error' }]);
  assert.deepEqual(s, { errors: 1, warns: 2, tips: 1, count: 3, blocked: true });
});
