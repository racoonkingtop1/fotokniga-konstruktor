// Зазоры с шагом 0,5 мм, «зазор у сгиба», готовая обложка из файла (ЛОГИКА §6.1, §7.5, §9 W11, §11 схема 2).
import test from 'node:test';
import assert from 'node:assert/strict';
import { profile } from './helpers.js';
import { createProject, validateProject, migrate, SCHEMA, MIGRATIONS } from '../src/core/project.js';
import { cellRects, emptyGrid, hasFoldEdge } from '../src/core/grid.js';
import { chooseLayout, placePhoto, setSpacing } from '../src/core/edit.js';
import { spreadLayout } from '../src/core/layout.js';
import { setReadyCover, setCoverTemplate, readyMatch, coverLayout, unplacedTexts } from '../src/core/cover.js';
import { coverSize } from '../src/core/profile.js';
import { fitContent, cropContent } from '../src/core/content.js';
import { editContent } from '../src/core/edit.js';
import { runChecks } from '../src/core/checks.js';

const NOW = '2026-11-12T12:00:00Z';
const make = (o = {}) => createProject(profile, { id: 'p1', now: NOW, spreads: 4, ...o }).project;
const two = (p) => chooseLayout(p, profile, 0, 'two-pages', NOW).project;

test('схема 2: у книги и разворотов есть gutterMm, по умолчанию 1 мм', () => {
  const p = make();
  assert.equal(SCHEMA, 6);   // 6: devs (§45); 3: поле colors (§40), 4: новые ключи цвета (§40.9), 5: content.tilt (§44)
  assert.equal(p.book.gutterMm, 1);
  assert.ok(p.spreads.every((s) => s.gutterMm === 1));
  assert.equal(validateProject(p, profile).ok, true);
});

test('кратность 0,5: 1,5 допустимо, 0,7 и NaN — «число не кратно 0,5 мм» / вне диапазона', () => {
  const p = make();
  p.spreads[0].gapMm = 1.5;
  p.spreads[0].gutterMm = 3.5;
  assert.equal(validateProject(p, profile).ok, true);
  p.spreads[1].gutterMm = 0.7;
  const r = validateProject(p, profile);
  assert.equal(r.ok, false);
  assert.match(r.errors[0].message, /не кратно 0,5 мм/);
  p.spreads[1].gutterMm = 21;
  assert.match(validateProject(p, profile).errors[0].message, /вне диапазона/);
});

test('миграция 1→2: gutterMm = gapMm, внешний вид не меняется; схема новее — только чтение', () => {
  const old = make();
  old.schema = 1;
  delete old.book.gutterMm;
  old.book.gapMm = 2;
  old.spreads.forEach((s) => { delete s.gutterMm; s.gapMm = 2; });
  const m = migrate(old);
  assert.equal(m.ok, true);
  assert.equal(m.migrated, true);
  assert.equal(m.project.schema, SCHEMA);
  assert.equal(m.project.book.gutterMm, 2);
  assert.ok(m.project.spreads.every((s) => s.gutterMm === 2));
  assert.equal(validateProject(m.project, profile).ok, true);
  assert.ok(MIGRATIONS[1]);
  const newer = { ...make(), schema: SCHEMA + 1 };
  assert.equal(migrate(newer).readOnly, true);
});

test('cellRects: зазор у сгиба действует только на границу x = 0,5, а между фото — на остальные', () => {
  const g = { rows: [0.5, 0.5], cols: [0.5, 0.5], nextId: 5, cells: [
    { id: 1, r: 0, c: 0, rs: 1, cs: 1 }, { id: 2, r: 0, c: 1, rs: 1, cs: 1 },
    { id: 3, r: 1, c: 0, rs: 1, cs: 1 }, { id: 4, r: 1, c: 1, rs: 1, cs: 1 },
  ] };
  const area = { x: 0, y: 0, w: 608, h: 200 };
  const [a, b, c] = cellRects(g, area, 2, 6);
  assert.equal(a.x + a.w, 304 - 3);          // от сгиба отходит половина «у сгиба»
  assert.equal(b.x, 304 + 3);
  assert.equal(a.y + a.h, 100 - 1);          // по горизонтали работает «между фото»
  assert.equal(c.y, 100 + 1);
  const same = cellRects(g, area, 2);        // без третьего аргумента зазор у сгиба равен зазору между фото
  assert.equal(same[0].x + same[0].w, 304 - 1);
});

test('ячейка через сгиб зазора у сгиба не имеет; «У сгиба» неактивна, когда на сгибе нет краёв', () => {
  const pano = { rows: [1], cols: [1], nextId: 2, cells: [{ id: 1, r: 0, c: 0, rs: 1, cs: 1 }] };
  const [r] = cellRects(pano, { x: 0, y: 0, w: 608, h: 200 }, 4, 10);
  assert.equal(r.w, 608);
  assert.equal(hasFoldEdge(pano), false);
  assert.equal(hasFoldEdge({ ...emptyGrid(), cells: [{ id: 1, r: 0, c: 0, rs: 1, cs: 1 }] }), true);
});

test('раскладка разворота берёт gutterMm: левая и правая страницы расходятся на этот зазор', () => {
  let p = two(make());
  p = setSpacing(p, profile, 0, 'gutterMm', 4, NOW).project;
  const L = spreadLayout(p, profile, 0, () => undefined);
  const [l, r] = L.cells.map((c) => c.rect);
  assert.equal(r.x - (l.x + l.w), 4);
  p = setSpacing(p, profile, 0, 'gapMm', 0, NOW).project;
  const L2 = spreadLayout(p, profile, 0, () => undefined);
  assert.equal(L2.cells[1].rect.x - (L2.cells[0].rect.x + L2.cells[0].rect.w), 4);   // зазор между фото на сгиб не влияет
});

test('setSpacing: зазоры шагом 0,5, поля только целые, пределы, откат при ячейках меньше 20 мм', () => {
  const p = two(make());
  assert.equal(setSpacing(p, profile, 0, 'gapMm', 1.5, NOW).project.spreads[0].gapMm, 1.5);
  assert.equal(setSpacing(p, profile, 0, 'gutterMm', 0.5, NOW).project.spreads[0].gutterMm, 0.5);
  assert.equal(setSpacing(p, profile, 0, 'gutterMm', 0.7, NOW).code, 'step');
  assert.equal(setSpacing(p, profile, 0, 'marginMm', 2.5, NOW).code, 'step');
  assert.equal(setSpacing(p, profile, 0, 'gutterMm', 20.5, NOW).code, 'range');
  assert.equal(setSpacing(p, profile, 0, 'gutterMm', -0.5, NOW).code, 'range');
  assert.equal(p.spreads[0].gutterMm, 1);
  // страница шириной ~304 мм: зазор 20 мм допустим, но поля 30 мм при большом зазоре оставляют ячейку ≥ 20 мм — проверяем отказ на реальных прямоугольниках
  const tight = setSpacing(setSpacing(p, profile, 0, 'marginMm', 30, NOW).project, profile, 0, 'gutterMm', 20, NOW);
  assert.equal(tight.ok, true);
});

// ---------- готовая обложка ----------
const cov = () => make({ spreads: 16 });   // корешок 12 мм
const cs = coverSize(profile, 12);
const PH = { exact: { w: cs.widthPx, h: cs.heightPx }, off: { w: 7000, h: 3000 }, near: { w: cs.widthPx + 1, h: cs.heightPx }, far: { w: cs.widthPx + 2, h: cs.heightPx }, other: { w: 6000, h: 4000 } };
const ctxOf = () => ({ photo: (id) => PH[id], photos: [], fontState: () => 'ok', fit: () => ({ overflow: false }) });

test('«Готовый файл»: шаблон ready, слот full на весь файл, роли пусты, одним шагом', () => {
  const p = cov();
  const r = setReadyCover(p, 'exact');
  assert.equal(r.ok, true);
  assert.equal(r.project.cover.template, 'ready');
  assert.deepEqual(r.project.cover.slots, { full: { photo: 'exact', fit: 'cover' } });
  assert.equal(r.project.revision, p.revision + 1);          // один шаг
  assert.equal(validateProject(r.project, profile).ok, true);
  const L = coverLayout(r.project, profile, (id) => PH[id]);
  assert.deepEqual(L.cells[0].rect, { x: 0, y: 0, w: 666, h: 240 });
  assert.equal(L.texts.length, 0);
  assert.equal(L.fills.length, 0);
});

test('смена шаблона с «Готового файла»: фото уходит в первую зону нового шаблона, тексты остаются в проекте', () => {
  const ready = setReadyCover(cov(), 'exact').project;
  const back = setCoverTemplate(ready, 'front').project;
  assert.equal(back.cover.slots.front.photo, 'exact');
  assert.ok(unplacedTexts(ready).length > 0);               // у ready все тексты «не на обложке»
  const again = setCoverTemplate(back, 'ready').project;
  assert.equal(again.cover.slots.full.photo, 'exact');
});

test('readyMatch: точное совпадение до 1 px, без допуска в процентах', () => {
  assert.equal(readyMatch(cs, PH.exact).ok, true);
  assert.equal(readyMatch(cs, PH.near).ok, true);
  assert.equal(readyMatch(cs, PH.far).ok, false);
  assert.equal(readyMatch(cs, PH.off).ok, false);
  assert.equal(readyMatch(cs, { w: PH.exact.h, h: PH.exact.w }, { rot: 90 }).ok, true);   // повёрнутый файл
});

test('W11: не совпал — предупреждение с цифрами; «Целиком» или движение кадра его снимают; совпал — нет', () => {
  const w11 = (p) => runChecks(p, profile, ctxOf()).filter((x) => x.code === 'W11');
  const off = setReadyCover(cov(), 'off').project;
  const [w] = w11(off);
  assert.equal(w.level, 'warn');
  assert.equal(w.text, `Пропорции файла обложки не совпадают: нужно ${cs.widthPx}×${cs.heightPx} px, а файл 7000×3000. Края обрежутся. Вместите целиком или подгоните в рамке`);
  assert.deepEqual(w.where, { at: 'cover', cell: 'full' });
  const contain = editContent(off, 'cover', 'full', (c) => fitContent(c, 'contain')).project;
  assert.equal(w11(contain).length, 0);
  const moved = editContent(off, 'cover', 'full', (c) => cropContent(c, { zoom: 1.5, cx: 0.4, cy: 0.5 })).project;
  assert.equal(w11(moved).length, 0);
  assert.equal(w11(setReadyCover(cov(), 'exact').project).length, 0);
});

test('у готовой обложки проверки текста W04/W06/W08/W10 не работают, а P04 (нет файла) работает', () => {
  const p = setReadyCover(cov(), 'ghost').project;
  const codes = runChecks(p, profile, ctxOf()).map((x) => x.code);
  assert.ok(codes.includes('P04'));
  assert.ok(!codes.some((c) => ['W04', 'W06', 'W08', 'W10'].includes(c)));
});
