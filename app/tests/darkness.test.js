import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { profile } from './helpers.js';
import { createProject } from '../src/core/project.js';
import { chooseLayout, placePhoto } from '../src/core/edit.js';
import { placeCoverPhoto } from '../src/core/cover.js';
import { runChecks, summarize, printGate } from '../src/core/checks.js';
import { darkShare, isDark, DARK_Y, DARK_SHARE } from '../src/core/darkness.js';

const NOW = '2026-10-26T12:00:00Z';
const px = (n, rgba) => Uint8ClampedArray.from(Array.from({ length: n }).flatMap(() => rgba));
const mix = (a, na, b, nb) => Uint8ClampedArray.from([...px(na, a), ...px(nb, b)]);

test('пороги по §33: яркость 20 и доля 50 %', () => {
  assert.equal(DARK_Y, 20);
  assert.equal(DARK_SHARE, 50);
});

test('darkShare: чёрное, светлое, граница яркости 20 и 21', () => {
  assert.equal(darkShare(px(10, [0, 0, 0, 255])), 100);
  assert.equal(darkShare(px(10, [200, 200, 200, 255])), 0);
  assert.equal(darkShare(px(10, [20, 20, 20, 255])), 100);
  assert.equal(darkShare(px(10, [21, 21, 21, 255])), 0);
});

test('darkShare: прозрачное считается белым, а не чёрным', () => {
  assert.equal(darkShare(px(10, [0, 0, 0, 0])), 0);
  assert.equal(darkShare(px(10, [0, 0, 0, 255])), 100);
});

test('darkShare: светлый кадр с чёрной рамкой не срабатывает, ночной с огнями срабатывает', () => {
  const frame = darkShare(mix([0, 0, 0, 255], 3, [220, 220, 220, 255], 7));
  assert.equal(frame, 30);
  assert.equal(isDark(frame), false);
  const night = darkShare(mix([0, 0, 0, 255], 9, [255, 220, 120, 255], 1));
  assert.equal(night, 90);
  assert.equal(isDark(night), true);
});

test('isDark: ровно 50 % — тёмное, 49 % — нет, пустое значение — нет', () => {
  assert.equal(isDark(50), true);
  assert.equal(isDark(49), false);
  assert.equal(isDark(undefined), false);
  assert.equal(isDark(null), false);
  assert.equal(isDark(NaN), false);
});

test('darkShare: нет пикселей — null', () => {
  assert.equal(darkShare(new Uint8ClampedArray(0)), null);
  assert.equal(darkShare(null), null);
});

const PHOTOS = { night: { w: 6000, h: 4000 }, day: { w: 6000, h: 4000 } };
const ctxOf = (dark = {}) => ({
  photo: (id) => PHOTOS[id],
  photos: Object.keys(PHOTOS).map((id) => ({ id })),
  fontState: () => 'ok',
  fit: () => ({ overflow: false }),
  dark: (id) => dark[id],
});
const book = () => {
  let p = createProject(profile, { id: 'p1', now: NOW, spreads: 2 }).project;
  p = chooseLayout(p, profile, 0, 'two-pages', NOW).project;
  p = placePhoto(p, 0, p.spreads[0].grid.cells[0].id, 'night', NOW).project;
  p = placePhoto(p, 0, p.spreads[0].grid.cells[1].id, 'day', NOW).project;
  return p;
};
const w12 = (items) => items.filter((x) => x.code === 'W12');

test('W12: тёмное фото в ячейке — внимание с местом, светлое — нет', () => {
  const items = runChecks(book(), profile, ctxOf({ night: 80, day: 10 }));
  const r = w12(items);
  assert.equal(r.length, 1);
  assert.equal(r[0].level, 'warn');
  assert.equal(r[0].text, 'Очень тёмное фото: на бумаге тени могут слиться: разворот 1, ячейка 1');
  assert.equal(r[0].where.at, 0);
});

test('W12: одно фото в двух ячейках — две строки', () => {
  let p = book();
  p = placePhoto(p, 0, p.spreads[0].grid.cells[1].id, 'night', NOW).project;
  assert.equal(w12(runChecks(p, profile, ctxOf({ night: 95 }))).length, 2);
});

test('W12: значения нет (миниатюра не готова) — предупреждения нет; без ctx.dark тоже', () => {
  assert.equal(w12(runChecks(book(), profile, ctxOf({}))).length, 0);
  const c = ctxOf({ night: 99 });
  delete c.dark;
  assert.equal(w12(runChecks(book(), profile, c)).length, 0);
});

test('W12: сохранение не блокируется, нужно подтверждение, считается в замечаниях', () => {
  const items = runChecks(book(), profile, ctxOf({ night: 100 }));
  assert.equal(printGate(items).canSave, true);
  assert.equal(printGate(items).needsConfirm, true);
  assert.ok(summarize(items).warns >= 1);
});

test('W12: тёмное фото на обложке — строка «обложка»', () => {
  const r = placeCoverPhoto(book(), 'strip', 'night');
  assert.equal(r.ok, true);
  const items = w12(runChecks(r.project, profile, ctxOf({ night: 90 })));
  assert.ok(items.some((x) => x.where.at === 'cover' && x.text.endsWith(': обложка')));
});

test('W12: пустая ячейка и ненайденное фото своей строки W12 не получают', () => {
  const p = chooseLayout(createProject(profile, { id: 'p2', now: NOW, spreads: 1 }).project, profile, 0, 'two-pages', NOW).project;
  assert.equal(w12(runChecks(p, profile, ctxOf({ night: 100 }))).length, 0);
});

test('приложение подключает подсчёт: photos.js считает по миниатюре, main.js отдаёт в проверки', () => {
  const ph = fs.readFileSync(new URL('../src/ui/photos.js', import.meta.url), 'utf8');
  const mn = fs.readFileSync(new URL('../src/ui/main.js', import.meta.url), 'utf8');
  assert.match(ph, /darkShare\(/);
  assert.match(ph, /dark,/);
  assert.match(mn, /dark: \(id\) => \{[^}]*lib\.dark\.get\(id\)/);   // для фото с правкой цвета — по миниатюре с правками (§40.8)
  assert.match(mn, /darkOf\(bm, v\)/);
  assert.match(mn, /lib\.dark\.size/);
});
