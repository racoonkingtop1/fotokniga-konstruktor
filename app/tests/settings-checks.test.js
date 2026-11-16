import test from 'node:test';
import assert from 'node:assert/strict';
import { profile } from './helpers.js';
import { createProject } from '../src/core/project.js';
import { chooseLayout, placePhoto } from '../src/core/edit.js';
import { runChecks } from '../src/core/checks.js';
import { spreadLayout } from '../src/core/layout.js';
import { checkField, DEFAULTS } from '../src/core/settings.js';

const NOW = '2026-10-26T12:00:00Z';
const ctxOf = (photos, extra = {}) => ({ photo: (id) => photos[id], photos: Object.keys(photos).map((id) => ({ id })), fontState: () => 'ok', fit: () => ({ overflow: false }), ...extra });
const book = (ids) => {
  let p = createProject(profile, { id: 'p1', now: NOW, spreads: 2 }).project;
  p = chooseLayout(p, profile, 0, 'two-pages', NOW).project;
  ids.forEach((id, i) => { p = placePhoto(p, 0, p.spreads[0].grid.cells[i].id, id, NOW).project; });
  return p;
};
const codes = (items, c) => items.filter((x) => x.code === c);

test('W12: свой порог доли (§48.3) — 40 % тёмных при пороге 30 предупреждает, при 50 нет', () => {
  const p = book(['a']);
  const photos = { a: { w: 6000, h: 4000 } };
  const dark = (id) => ({ a: 40 })[id];
  assert.equal(codes(runChecks(p, profile, ctxOf(photos, { dark })), 'W12').length, 0);
  assert.equal(codes(runChecks(p, profile, ctxOf(photos, { dark, darkShare: 50 })), 'W12').length, 0);
  assert.equal(codes(runChecks(p, profile, ctxOf(photos, { dark, darkShare: 30 })), 'W12').length, 1);
  assert.equal(codes(runChecks(p, profile, ctxOf(photos, { dark, darkShare: 90 })), 'W12').length, 0);
});

test('W02/I01: свои границы dpi меняют предупреждения качества (§48.3)', () => {
  const p = book(['a']);
  const photos = { a: { w: 2400, h: 1600 } };
  const dpi = spreadLayout(p, profile, 0, (id) => photos[id]).cells[0].dpi;
  const dpiOf = (items) => items.find((x) => x.code === 'W02' || x.code === 'I01');
  const strict = runChecks(p, profile, ctxOf(photos, { dpi: { good: dpi + 30, medium: dpi + 20, blurry: dpi + 10 } }));
  assert.equal(dpiOf(strict).code, 'W02');          // все границы выше фактического dpi: «заметно размыто»
  const mid = runChecks(p, profile, ctxOf(photos, { dpi: { good: dpi + 20, medium: dpi - 10, blurry: dpi - 20 } }));
  assert.equal(dpiOf(mid).code, 'I01');             // между «Хорошо» и «Среднее»: совет
  const lax = runChecks(p, profile, ctxOf(photos, { dpi: { good: dpi - 10, medium: dpi - 20, blurry: dpi - 30 } }));
  assert.equal(dpiOf(lax), undefined);              // границы ниже фактического dpi: всё «хорошо»
});

test('сообщения порядка dpi различают, с чем конфликт', () => {
  const s = { ...DEFAULTS, dpiGood: 200, dpiMedium: 150, dpiBlurry: 100 };
  assert.match(checkField(s, 'dpiMedium', '195').message, /меньше «Хорошо»/);
  assert.match(checkField(s, 'dpiMedium', '105').message, /больше «Размыто»/);
  assert.match(checkField(s, 'dpiGood', '150').message, /больше «Среднее»/);
  assert.match(checkField(s, 'dpiBlurry', '145').message, /меньше «Среднее»/);
});
