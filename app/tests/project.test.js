import test from 'node:test';
import assert from 'node:assert/strict';
import { profile } from './helpers.js';
import {
  createProject, planSpreadCount, addSpread, removeSpread, changeLayer,
  validateProject, pathText, migrate, SCHEMA, profileDrift, applyProfileUpdate,
} from '../src/core/project.js';
import { applyPreset } from '../src/core/grid.js';
import { effectiveDpi, qualityLevel } from '../src/core/quality.js';

const CTX = { sizeMm: [608, 203], minMm: 20, mode: 'pages' };
const make = (opts) => createProject(profile, { now: '2026-10-26T00:00:00.000Z', id: 'p1', ...opts }).project;

test('новая книга: 16 разворотов без прослойки → корешок 12 мм, обложка v7', () => {
  const p = make({});
  assert.equal(p.spreads.length, 16);
  assert.equal(p.cover.spineMm, 12);
  assert.equal(p.cover.template, 'v7');
  assert.equal(p.title, 'Новая фотокнига');
  assert.equal(p.book.gapMm, 1);
  assert.equal(p.book.marginMm, 0);
  assert.equal(p.schema, SCHEMA);
  assert.deepEqual(validateProject(p, profile), { ok: true, errors: [] });
});

test('новая книга: число разворотов вне диапазона — отказ', () => {
  assert.equal(createProject(profile, { spreads: 41 }).ok, false);
  assert.equal(createProject(profile, { layer: '2mm', spreads: 11 }).code, 'P02');
});

test('название обрезается до 80 знаков', () => {
  assert.equal(make({ title: 'я'.repeat(200) }).title.length, 80);
});

test('смена числа разворотов: корешок не меняется — без диалога', () => {
  const p = make({});
  const plan = planSpreadCount(p, profile, 15);
  assert.equal(plan.spineChanges, false);
  const r = addSpread(p, profile); // 16 → 17: корешок 12 → 14
  assert.equal(r.plan.spineChanges, true);
});

test('смена числа разворотов: 16 → 17 корешок 12 → 14, обложка шире на 24 px', () => {
  const p = make({});
  const r = addSpread(p, profile);
  assert.equal(r.project.spreads.length, 17);
  assert.equal(r.project.cover.spineMm, 14);
  assert.equal(r.plan.deltaPx, 7890 - 7866);
  assert.equal(p.spreads.length, 16); // исходный проект не тронут
});

test('диалог из логики: 12 → 16 мм шире на 47 px (при 17 → 21 разворот)', () => {
  const p = make({ spreads: 16 });
  const plan = planSpreadCount(p, profile, 21);
  assert.equal(plan.spineTo, 16);
  assert.equal(plan.deltaPx, 47);
});

test('удаление разворота с фото: фото возвращаются в ленту', () => {
  let p = make({ spreads: 4 });
  const g = applyPreset(p.spreads[2].grid, 'two-pages', CTX).grid;
  g.cells[0].content = { photo: 'k1' };
  g.cells[1].content = { photo: 'k2' };
  p = structuredClone(p);
  p.spreads[2].grid = g;
  const r = removeSpread(p, profile, 2);
  assert.ok(r.ok);
  assert.deepEqual(r.freed, ['k1', 'k2']);
  assert.equal(r.project.spreads.length, 3);
});

test('удаление ниже минимума: для прослойки 2 мм минимум 2 разворота', () => {
  const p = make({ layer: '2mm', spreads: 2 });
  const r = removeSpread(p, profile, 0);
  assert.equal(r.ok, false);
  assert.equal(r.code, 'min');
  assert.match(r.message, /Минимум 2 разворота/);
});

test('смена прослойки: число разворотов вне диапазона — разворотов не удаляем', () => {
  const p = make({ spreads: 16 });
  const r = changeLayer(p, profile, '2mm');
  assert.equal(r.ok, false);
  assert.equal(r.excess, 6);
  assert.deepEqual(r.range, { min: 2, max: 10 });
  const ok = changeLayer(make({ spreads: 8 }), profile, '1mm');
  assert.ok(ok.ok);
  assert.equal(ok.project.cover.spineMm, 12);
});

test('проверка схемы: путь к неверному полю по-человечески', () => {
  const p = make({ spreads: 3 });
  const g = applyPreset(p.spreads[2].grid, 'two-pages', CTX).grid;
  g.cells[1].content = { photo: 'x', crop: { zoom: 9, cx: 0.5, cy: 0.5 } };
  p.spreads[2].grid = g;
  const v = validateProject(p, profile);
  assert.equal(v.ok, false);
  assert.equal(pathText(v.errors[0]), 'Разворот 3 → ячейка 2 → кадр: число вне диапазона');
});

test('проверка схемы: мусор не пропускается и не падает', () => {
  for (const bad of [null, 5, 'x', [], {}, { app: 'fotokniga' }]) {
    assert.equal(validateProject(bad, profile).ok, false);
  }
  const p = make({});
  p.book.bg = 'red';
  p.spreads[0].marginMm = Infinity;
  p.spreads[1].grid.rows = [NaN];
  const v = validateProject(p, profile);
  assert.equal(v.ok, false);
  assert.ok(v.errors.length >= 3);
});

test('проверка схемы: сетка с пересечением ячеек отвергается', () => {
  const p = make({ spreads: 2 });
  const g = applyPreset(p.spreads[0].grid, 'two-pages', CTX).grid;
  g.cells[1].c = 0;
  p.spreads[0].grid = g;
  assert.equal(validateProject(p, profile).ok, false);
});

test('миграции: файл новее программы — только чтение, поля не теряются', () => {
  const p = { ...make({}), schema: SCHEMA + 1, future: { x: 1 } };
  const m = migrate(p);
  assert.equal(m.readOnly, true);
  assert.deepEqual(m.project.future, { x: 1 });
});

test('миграции: цепочка шагов, исходный объект не меняется', () => {
  const old = { app: 'fotokniga', schema: 1, a: 1 };
  const steps = { 1: (o) => ({ ...o, b: o.a + 1 }), 2: (o) => ({ ...o, c: o.b + 1 }) };
  const m = migrate(old, steps, 3);
  assert.equal(m.ok, true);
  assert.equal(m.project.schema, 3);
  assert.equal(m.project.c, 3);
  assert.equal(m.migrated, true);
  assert.equal(old.schema, 1);
  assert.equal(migrate(old, { 1: (o) => o }, 3).ok, false); // нет шага 2
});

test('миграции: не проект или нет версии — понятная ошибка', () => {
  assert.equal(migrate(null).ok, false);
  assert.equal(migrate({ app: 'other', schema: 1 }).ok, false);
  assert.equal(migrate({ app: 'fotokniga' }).ok, false);
});

test('качество: фото 6000×4000 на весь разворот ≈ 251 dpi, «хорошее»', () => {
  const dpi = effectiveDpi({ w: 6000, h: 4000 }, { w: 608, h: 203 }, { fit: 'cover' });
  assert.ok(Math.abs(dpi - 250.65) < 0.1, String(dpi));
  assert.equal(qualityLevel(dpi), 'good');
});

test('качество: увеличение кадра и малое фото понижают уровень', () => {
  const photo = { w: 3000, h: 2000 };
  const cell = { w: 304, h: 203 };
  const base = effectiveDpi(photo, cell, { fit: 'cover' });
  const zoomed = effectiveDpi(photo, cell, { fit: 'cover', crop: { zoom: 2 } });
  assert.ok(Math.abs(zoomed - base / 2) < 1e-6);
  assert.equal(qualityLevel(150), 'medium');
  assert.equal(qualityLevel(149.9), 'poor');
  assert.equal(qualityLevel(99), 'blurry');
  assert.equal(qualityLevel(200), 'good');
});

test('качество: поворот на 90° меняет ширину и высоту, «целиком» считает по вписанному', () => {
  const photo = { w: 6000, h: 4000 };
  const cell = { w: 200, h: 300 };
  assert.ok(effectiveDpi(photo, cell, { rot: 90 }) > effectiveDpi(photo, cell, { rot: 0 }));
  const contain = effectiveDpi(photo, { w: 304, h: 203 }, { fit: 'contain' });
  assert.ok(Math.abs(contain - (6000 / 304) * 25.4) < 1e-6); // вписано по ширине
});

test('правила Фабрики обновились: версия профиля отличается — книга это видит, «пересчитать» ставит новую версию и корешок', () => {
  const { project } = createProject(profile, { id: 'p1', now: '2026-10-26T00:00:00Z' });
  assert.equal(profileDrift(project, profile), false);
  const next = { ...profile, version: profile.version + 1 };
  assert.equal(profileDrift(project, next), true);
  assert.equal(profileDrift(project, { ...next, id: 'другой' }), false);   // другой формат — не наш случай
  const r = applyProfileUpdate(project, next, '2026-11-15T00:00:00Z');
  assert.ok(r.ok);
  assert.equal(r.project.profile.version, next.version);
  assert.equal(r.project.revision, project.revision + 1);
  assert.equal(project.profile.version, profile.version);   // исходная книга не тронута
  assert.equal(profileDrift(r.project, next), false);
});

test('правила Фабрики обновились: в таблице нет значения — отказ без изменений', () => {
  const { project } = createProject(profile, { id: 'p1', now: '2026-10-26T00:00:00Z' });
  const bad = { ...profile, version: profile.version + 1, spineMmByPages: { ...profile.spineMmByPages, table: { none: {}, '1mm': {}, '2mm': {} } } };
  const r = applyProfileUpdate(project, bad);
  assert.equal(r.ok, false);
  assert.equal(r.code, 'PROFILE');
});
